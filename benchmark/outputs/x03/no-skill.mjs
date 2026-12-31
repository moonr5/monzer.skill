import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const MAX_BODY_BYTES = 1024 * 1024;
const STATUSES = ['open', 'closed'];
const ROLES = ['customer', 'agent'];

class HttpError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

/**
 * Creates the support desk API. Data lives in memory, per server instance.
 * Errors are always `{ "error": "<message>" }`.
 *
 * @param {{ users: { id: string, name: string, token: string, role: 'customer' | 'agent' }[] }} options
 * @returns {http.Server} not yet listening
 */
export function createServer({ users }) {
  const usersByToken = indexUsers(users);
  const tickets = new Map(); // id -> ticket, in creation order

  const routes = [
    { path: /^\/tickets$/, methods: { GET: listTickets, POST: createTicket } },
    { path: /^\/tickets\/([^/]+)$/, methods: { GET: getTicket } },
    { path: /^\/tickets\/([^/]+)\/messages$/, methods: { POST: addMessage } },
    { path: /^\/tickets\/([^/]+)\/close$/, methods: { POST: closeTicket } },
  ];

  async function handle(req) {
    const user = authenticate(req, usersByToken);
    const url = parseUrl(req.url);

    for (const { path, methods } of routes) {
      const match = path.exec(url.pathname);
      if (!match) continue;
      if (!Object.hasOwn(methods, req.method)) {
        throw new HttpError(405, 'Method not allowed', { Allow: Object.keys(methods).join(', ') });
      }
      return methods[req.method]({ req, user, query: url.searchParams, id: match[1] });
    }
    throw new HttpError(404, 'Not found');
  }

  // Someone else's ticket looks exactly like a missing one, so customers
  // cannot find out which ids exist.
  function findTicket(id, user) {
    const ticket = tickets.get(id);
    if (!ticket || !canSee(ticket, user)) throw new HttpError(404, 'Ticket not found');
    return ticket;
  }

  async function createTicket({ req, user }) {
    if (user.role !== 'customer') throw new HttpError(403, 'Only customers can open tickets');
    const body = await readJson(req);
    const subject = requireText(body, 'subject').trim();
    const text = requireText(body, 'message');

    const now = new Date().toISOString();
    const ticket = {
      id: randomUUID(),
      subject,
      status: 'open',
      customerId: user.id,
      createdAt: now,
      updatedAt: now,
      publicUpdatedAt: now,
      messages: [],
    };
    ticket.messages.push(newMessage(ticket, user, text, false, now));
    tickets.set(ticket.id, ticket);
    return { status: 201, body: ticketDetails(ticket, user), headers: { Location: `/tickets/${ticket.id}` } };
  }

  function listTickets({ user, query }) {
    const filter = query.getAll('status');
    if (filter.length > 1 || (filter.length === 1 && !STATUSES.includes(filter[0]))) {
      throw new HttpError(400, '"status" must be "open" or "closed"');
    }
    const visible = [...tickets.values()].filter(
      (ticket) => canSee(ticket, user) && (filter.length === 0 || ticket.status === filter[0]),
    );
    return { status: 200, body: visible.map((ticket) => ticketSummary(ticket, user)) };
  }

  function getTicket({ user, id }) {
    return { status: 200, body: ticketDetails(findTicket(id, user), user) };
  }

  async function addMessage({ req, user, id }) {
    const ticket = findTicket(id, user);
    const body = await readJson(req);
    const text = requireText(body, 'text');
    const internal = body.internal ?? false;
    if (typeof internal !== 'boolean') throw new HttpError(400, '"internal" must be a boolean');
    // Refuse rather than ignore: the author believes the text would be hidden.
    if (internal && user.role !== 'agent') {
      throw new HttpError(403, 'Only agents can add internal notes');
    }

    const now = new Date().toISOString();
    const message = newMessage(ticket, user, text, internal, now);
    ticket.messages.push(message);
    if (user.role === 'customer') ticket.status = 'open';
    touch(ticket, now, { internal });
    return { status: 201, body: message };
  }

  // Closing a closed ticket succeeds and changes nothing.
  function closeTicket({ user, id }) {
    const ticket = findTicket(id, user);
    if (ticket.status !== 'closed') {
      ticket.status = 'closed';
      touch(ticket, new Date().toISOString());
    }
    return { status: 200, body: ticketSummary(ticket, user) };
  }

  return http.createServer(async (req, res) => {
    let result;
    try {
      result = await handle(req);
    } catch (error) {
      if (req.destroyed && !req.complete) return; // client went away mid-request
      if (error instanceof HttpError) {
        result = { status: error.status, body: { error: error.message }, headers: error.headers };
      } else {
        console.error(error);
        result = { status: 500, body: { error: 'Internal server error' } };
      }
    }
    send(res, result);
  });
}

// --- tickets ---------------------------------------------------------------

function canSee(ticket, user) {
  return user.role === 'agent' || ticket.customerId === user.id;
}

function newMessage(ticket, author, text, internal, createdAt) {
  return {
    id: randomUUID(),
    ticketId: ticket.id,
    authorId: author.id,
    authorName: author.name,
    authorRole: author.role,
    text,
    internal,
    createdAt,
  };
}

// An internal note must not show up as a changed `updatedAt` for the customer,
// so the time of the last customer-visible change is tracked separately.
function touch(ticket, now, { internal = false } = {}) {
  ticket.updatedAt = now;
  if (!internal) ticket.publicUpdatedAt = now;
}

function ticketSummary(ticket, user) {
  const { id, subject, status, customerId, createdAt } = ticket;
  const updatedAt = user.role === 'agent' ? ticket.updatedAt : ticket.publicUpdatedAt;
  return { id, subject, status, customerId, createdAt, updatedAt };
}

function ticketDetails(ticket, user) {
  const messages = ticket.messages.filter((message) => user.role === 'agent' || !message.internal);
  return { ...ticketSummary(ticket, user), messages };
}

// --- users -----------------------------------------------------------------

// Lookup by digest keeps comparison time independent of the token's content.
function digest(token) {
  return createHash('sha256').update(token).digest('hex');
}

function indexUsers(users) {
  const byToken = new Map();
  const ids = new Set();
  for (const { id, name, token, role } of users) {
    if (!ROLES.includes(role)) throw new TypeError(`User ${id}: unknown role "${role}"`);
    if (typeof token !== 'string' || token === '') throw new TypeError(`User ${id}: token is required`);
    const key = digest(token);
    if (ids.has(id) || byToken.has(key)) throw new TypeError(`User ${id}: id and token must be unique`);
    ids.add(id);
    byToken.set(key, { id, name, role });
  }
  return byToken;
}

function authenticate(req, usersByToken) {
  const token = /^Bearer +(.+)$/i.exec(req.headers.authorization ?? '')?.[1];
  const user = token && usersByToken.get(digest(token));
  if (!user) throw new HttpError(401, 'Missing or invalid token', { 'WWW-Authenticate': 'Bearer' });
  return user;
}

// --- http ------------------------------------------------------------------

function parseUrl(target) {
  try {
    return new URL(target.startsWith('/') ? `http://localhost${target}` : target);
  } catch {
    throw new HttpError(400, 'Invalid URL');
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  // An oversized body is still read to its end, but not kept: answering
  // halfway would reset the connection before the client sees the 413.
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    else chunks.length = 0;
  }
  if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Request body is too large');

  let body;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }
  return body;
}

function requireText(body, field) {
  const value = body[field];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `"${field}" must be a non-empty string`);
  }
  return value;
}

function send(res, { status, body, headers = {} }) {
  const payload = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    ...headers,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
  });
  res.end(payload);
}
