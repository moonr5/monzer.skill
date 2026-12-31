import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const MAX_BODY_BYTES = 1024 * 1024;
const ROLES = ['customer', 'agent'];
const STATUSES = ['open', 'closed'];

class ApiError extends Error {
  constructor(status, code, message, { fields, headers } = {}) {
    super(message);
    Object.assign(this, { status, code, fields, headers });
  }
}

/**
 * Support desk API, kept in memory. Returns an unstarted http.Server.
 * Errors look like { error: { code, message, fields? } }.
 */
export function createServer({ users }) {
  const findUser = createAuthenticator(users);
  const desk = createDesk();

  return http.createServer(async (req, res) => {
    try {
      const { status, body } = await handle(req, findUser, desk);
      send(res, status, body);
    } catch (err) {
      if (req.destroyed && !req.complete) return; // the client went away
      if (err instanceof ApiError) {
        const { code, message, fields } = err;
        send(res, err.status, { error: { code, message, fields } }, err.headers);
      } else {
        console.error(err);
        send(res, 500, { error: { code: 'internal_error', message: 'Something went wrong.' } });
      }
    }
  });
}

// --- Routing ---------------------------------------------------------------

async function handle(req, findUser, desk) {
  const user = findUser(req.headers.authorization);

  const [path, ...rest] = req.url.split('?');
  const query = new URLSearchParams(rest.join('?'));
  const route = /^\/tickets(?:\/([^/]+)(?:\/(messages|close))?)?$/.exec(path);
  if (!route) throw new ApiError(404, 'not_found', 'No such address.');
  const [, id, action] = route;

  if (id === undefined) {
    if (allow(req, 'GET', 'POST') === 'GET') {
      return { status: 200, body: desk.list(user, readStatusFilter(query)) };
    }
    desk.assertCanOpen(user);
    const input = readFields(await readJson(req), { subject: 'text', message: 'text' });
    return { status: 201, body: desk.open(user, input) };
  }

  if (action === undefined) {
    allow(req, 'GET');
    return { status: 200, body: desk.get(user, id) };
  }

  allow(req, 'POST');
  if (action === 'close') return { status: 200, body: desk.close(user, id) };

  desk.get(user, id); // answer 404 before judging the body
  const input = readFields(await readJson(req), { text: 'text', internal: 'flag' });
  return { status: 201, body: desk.addMessage(user, id, input) };
}

function allow(req, ...methods) {
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  if (methods.includes(method)) return method;
  throw new ApiError(405, 'method_not_allowed', `Use ${methods.join(' or ')} here.`, {
    headers: { Allow: methods.join(', ') },
  });
}

// --- Rules -----------------------------------------------------------------

function createDesk() {
  const tickets = new Map();

  const isAgent = (user) => user.role === 'agent';

  // Someone else's ticket answers exactly like one that does not exist.
  function find(user, id) {
    const ticket = tickets.get(id);
    if (!ticket || !(isAgent(user) || ticket.customerId === user.id)) {
      throw new ApiError(404, 'ticket_not_found', 'Ticket not found.');
    }
    return ticket;
  }

  // Everything returned to a user goes through these two views, so nothing about
  // an internal note reaches a customer, not even through `updatedAt`.
  function summary(user, ticket) {
    const { id, subject, status, customerId, createdAt, updatedAt, publicUpdatedAt } = ticket;
    return {
      id, subject, status, customerId, createdAt,
      updatedAt: isAgent(user) ? updatedAt : publicUpdatedAt,
    };
  }

  function full(user, ticket) {
    const messages = ticket.messages.filter((m) => isAgent(user) || !m.internal);
    return { ...summary(user, ticket), messages };
  }

  function touch(ticket, now, { internal = false } = {}) {
    ticket.updatedAt = now;
    if (!internal) ticket.publicUpdatedAt = now;
  }

  function append(ticket, user, text, internal, now) {
    const message = {
      id: randomUUID(),
      ticketId: ticket.id,
      authorId: user.id,
      authorName: user.name,
      authorRole: user.role,
      text,
      internal,
      createdAt: now,
    };
    ticket.messages.push(message);
    touch(ticket, now, { internal });
    return message;
  }

  function assertCanOpen(user) {
    if (isAgent(user)) throw new ApiError(403, 'forbidden', 'Only customers can open tickets.');
  }

  return {
    assertCanOpen,

    open(user, { subject, message }) {
      assertCanOpen(user);
      const now = new Date().toISOString();
      const ticket = {
        id: randomUUID(), subject, status: 'open', customerId: user.id, createdAt: now, messages: [],
      };
      append(ticket, user, message, false, now);
      tickets.set(ticket.id, ticket);
      return full(user, ticket);
    },

    list(user, status) {
      return [...tickets.values()]
        .filter((t) => isAgent(user) || t.customerId === user.id)
        .filter((t) => status === undefined || t.status === status)
        .map((t) => summary(user, t));
    },

    get: (user, id) => full(user, find(user, id)),

    addMessage(user, id, { text, internal = false }) {
      const ticket = find(user, id);
      // Refuse rather than ignore: the text would otherwise be posted as a normal message.
      if (internal && !isAgent(user)) {
        throw new ApiError(403, 'forbidden', 'Only agents can write internal notes.');
      }
      if (!isAgent(user)) ticket.status = 'open';
      return append(ticket, user, text, internal, new Date().toISOString());
    },

    // Closing a closed ticket changes nothing, so a repeated request is safe.
    close(user, id) {
      const ticket = find(user, id);
      if (ticket.status !== 'closed') {
        ticket.status = 'closed';
        touch(ticket, new Date().toISOString());
      }
      return full(user, ticket);
    },
  };
}

// --- Users -----------------------------------------------------------------

function createAuthenticator(users) {
  // Looked up by hash, so response time says nothing about how close a guess was.
  const hash = (token) => createHash('sha256').update(token).digest('hex');
  const byToken = new Map();
  for (const user of users) {
    if (!ROLES.includes(user.role)) throw new TypeError(`User ${user.id} has an unknown role: ${user.role}`);
    if (typeof user.token !== 'string' || user.token === '') throw new TypeError(`User ${user.id} has no token`);
    const key = hash(user.token);
    if (byToken.has(key)) throw new TypeError(`User ${user.id} has the same token as another user`);
    byToken.set(key, user);
  }

  return (header = '') => {
    const token = /^Bearer +(.+)$/i.exec(header)?.[1];
    const user = token && byToken.get(hash(token));
    if (user) return user;
    throw new ApiError(401, 'unauthorized', 'Send a valid token as "Authorization: Bearer <token>".', {
      headers: { 'WWW-Authenticate': 'Bearer' },
    });
  };
}

// --- Input and output ------------------------------------------------------

function invalid(fields) {
  return new ApiError(400, 'invalid_input', Object.values(fields).join(' '), { fields });
}

function readStatusFilter(query) {
  const values = query.getAll('status');
  if (values.length === 0) return undefined;
  if (values.length > 1 || !STATUSES.includes(values[0])) {
    throw invalid({ status: 'status must be "open" or "closed".' });
  }
  return values[0];
}

// Picks only the listed fields and reports every invalid one at once.
// 'text' is required and not blank; 'flag' is an optional boolean.
function readFields(body, spec) {
  const values = {};
  const problems = {};
  for (const [name, kind] of Object.entries(spec)) {
    const value = Object.hasOwn(body, name) ? body[name] : undefined;
    if (kind === 'text' && (typeof value !== 'string' || value.trim() === '')) {
      problems[name] = `${name} is required and must be text.`;
    } else if (kind === 'flag' && value !== undefined && typeof value !== 'boolean') {
      problems[name] = `${name} must be true or false.`;
    }
    values[name] = value;
  }
  if (Object.keys(problems).length > 0) throw invalid(problems);
  return values;
}

async function readJson(req) {
  const bytes = await readBody(req);
  let body;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'invalid_json', 'The request body must be a JSON object.');
  }
  return body;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) {
        chunks.push(chunk);
        return;
      }
      // Keep reading without storing, so the client can receive the answer.
      chunks.length = 0;
      reject(new ApiError(413, 'body_too_large', 'The request body can be at most 1 MB.', {
        headers: { Connection: 'close' },
      }));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, status, body, headers = {}) {
  const payload = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(payload);
}
