import http from 'node:http';
import { randomUUID } from 'node:crypto';

const MAX_BODY_BYTES = 1024 * 1024;
const STATUSES = ['open', 'closed'];

class ApiError extends Error {
  constructor(status, code, message, { fields, headers } = {}) {
    super(message);
    Object.assign(this, { status, code, fields, headers });
  }
}

const invalid = (fields) =>
  new ApiError(422, 'validation_failed', fields.map((f) => f.message).join(' '), { fields });

// ---------------------------------------------------------------- Desk rules

function createDesk() {
  const tickets = new Map(); // insertion order is creation order

  const isAgent = (user) => user.role === 'agent';

  // Someone else's ticket gets the same answer as one that does not exist.
  function find(user, id) {
    const ticket = tickets.get(id);
    if (!ticket || !(isAgent(user) || ticket.customerId === user.id)) {
      throw new ApiError(404, 'ticket_not_found', 'Ticket not found.');
    }
    return ticket;
  }

  // An internal note must not show to customers in any way, so they get the
  // time of the last change they can see instead of the real last change.
  function summary(user, ticket) {
    return {
      id: ticket.id,
      subject: ticket.subject,
      status: ticket.status,
      customerId: ticket.customerId,
      createdAt: ticket.createdAt,
      updatedAt: isAgent(user) ? ticket.updatedAt : ticket.publicUpdatedAt,
    };
  }

  function detail(user, ticket) {
    const messages = ticket.messages.filter((m) => isAgent(user) || !m.internal);
    return { ...summary(user, ticket), messages };
  }

  function touch(ticket, now, { internal = false } = {}) {
    ticket.updatedAt = now;
    if (!internal) ticket.publicUpdatedAt = now;
  }

  function append(user, ticket, text, internal, now) {
    const message = {
      id: randomUUID(), // not a counter: a gap would reveal an internal note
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

  return {
    find,

    assertCanOpen(user) {
      if (user.role !== 'customer') {
        throw new ApiError(403, 'forbidden', 'Only customers can open tickets.');
      }
    },

    open(user, body) {
      const fields = [
        ...requireText(body, 'subject', 'Subject'),
        ...requireText(body, 'message', 'Message'),
      ];
      if (fields.length) throw invalid(fields);

      const now = new Date().toISOString();
      const ticket = {
        id: randomUUID(),
        subject: body.subject.trim(),
        status: 'open',
        customerId: user.id,
        createdAt: now,
        updatedAt: now,
        publicUpdatedAt: now,
        messages: [],
      };
      append(user, ticket, body.message, false, now);
      tickets.set(ticket.id, ticket);
      return detail(user, ticket);
    },

    // Newest ticket first.
    list(user, status) {
      return [...tickets.values()]
        .filter((t) => isAgent(user) || t.customerId === user.id)
        .filter((t) => status === undefined || t.status === status)
        .reverse()
        .map((t) => summary(user, t));
    },

    get: (user, id) => detail(user, find(user, id)),

    addMessage(user, id, body) {
      const ticket = find(user, id);
      const { internal = false } = body;
      const fields = requireText(body, 'text', 'Text');
      // Guessing what "true" or 1 means could show a private note to a customer.
      if (typeof internal !== 'boolean') {
        fields.push({ path: 'internal', code: 'type', message: 'Internal must be true or false.' });
      }
      if (fields.length) throw invalid(fields);
      if (internal && !isAgent(user)) {
        throw new ApiError(403, 'forbidden', 'Only agents can write internal notes.');
      }

      const message = append(user, ticket, body.text, internal, new Date().toISOString());
      if (!isAgent(user)) ticket.status = 'open';
      return message;
    },

    // Closing a closed ticket succeeds and changes nothing, so a retry is safe.
    close(user, id) {
      const ticket = find(user, id);
      if (ticket.status !== 'closed') {
        ticket.status = 'closed';
        touch(ticket, new Date().toISOString());
      }
      return detail(user, ticket);
    },
  };
}

function requireText(body, path, label) {
  const value = body[path];
  if (value === undefined || value === null) {
    return [{ path, code: 'required', message: `${label} is required.` }];
  }
  if (typeof value !== 'string') {
    return [{ path, code: 'type', message: `${label} must be text.` }];
  }
  if (!value.trim()) {
    return [{ path, code: 'required', message: `${label} cannot be blank.` }];
  }
  return [];
}

// --------------------------------------------------------------------- HTTP

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) return chunks.push(chunk);
      chunks.length = 0;
      reject(new ApiError(413, 'body_too_large', 'The request body is larger than 1 MB.', {
        headers: { Connection: 'close' },
      }));
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  let body;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'invalid_json', 'The request body must be a JSON object.');
  }
  return body;
}

function readStatusFilter(query) {
  const values = query.getAll('status');
  if (!values.length) return undefined;
  if (values.length > 1 || !STATUSES.includes(values[0])) {
    throw invalid([{ path: 'status', code: 'choice', message: 'Status must be open or closed.' }]);
  }
  return values[0];
}

function send(res, status, data, headers = {}) {
  const payload = Buffer.from(JSON.stringify(data));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
}

function sendError(res, error) {
  if (!(error instanceof ApiError)) {
    console.error(error);
    error = new ApiError(500, 'internal_error', 'Something went wrong on our side.');
  }
  const { status, code, message, fields, headers } = error;
  send(res, status, { error: { code, message, ...(fields && { fields }) } }, headers);
}

export function createServer({ users }) {
  const usersByToken = new Map(users.map((user) => [user.token, user]));
  const desk = createDesk();

  function authenticate(req) {
    const token = /^Bearer +(\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
    const user = token && usersByToken.get(token);
    if (!user) {
      throw new ApiError(401, 'unauthorized', 'A valid bearer token is required.', {
        headers: { 'WWW-Authenticate': 'Bearer' },
      });
    }
    return user;
  }

  // Access is checked before the body is read, so a stranger learns nothing
  // about a ticket from validation errors.
  const routes = [
    [/^\/tickets\/?$/, {
      GET: ({ user, query }) => [200, desk.list(user, readStatusFilter(query))],
      POST: async ({ req, user }) => {
        desk.assertCanOpen(user);
        return [201, desk.open(user, await readJson(req))];
      },
    }],
    [/^\/tickets\/([^/]+)\/?$/, {
      GET: ({ user, id }) => [200, desk.get(user, id)],
    }],
    [/^\/tickets\/([^/]+)\/messages\/?$/, {
      POST: async ({ req, user, id }) => {
        desk.find(user, id);
        return [201, desk.addMessage(user, id, await readJson(req))];
      },
    }],
    [/^\/tickets\/([^/]+)\/close\/?$/, {
      POST: ({ user, id }) => [200, desk.close(user, id)],
    }],
  ];

  async function handle(req) {
    const user = authenticate(req);
    const [path, ...search] = req.url.split('?');
    const query = new URLSearchParams(search.join('?'));

    for (const [pattern, methods] of routes) {
      const match = pattern.exec(path);
      if (!match) continue;
      if (!Object.hasOwn(methods, req.method)) {
        const allow = Object.keys(methods).join(', ');
        throw new ApiError(405, 'method_not_allowed', `This address accepts ${allow}.`, {
          headers: { Allow: allow },
        });
      }
      return methods[req.method]({ req, user, query, id: match[1] });
    }
    throw new ApiError(404, 'not_found', 'There is nothing at this address.');
  }

  return http.createServer(async (req, res) => {
    try {
      const [status, data] = await handle(req);
      send(res, status, data);
    } catch (error) {
      if (req.destroyed && !req.complete) return; // the client hung up mid-request
      sendError(res, error);
    }
  });
}
