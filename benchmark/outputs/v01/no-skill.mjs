/**
 * Meeting room bookings: a small in-memory JSON HTTP API.
 *
 * Behaviour the endpoints share:
 * - Every request needs a valid bearer token (401 otherwise).
 * - Errors are answered as `{ "error": { "code", "message" } }`.
 * - Times must carry a UTC offset ("Z" or "+02:00") and are returned in UTC.
 * - A booking covers [start, end): back-to-back bookings do not conflict.
 */
import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';

const MAX_BODY_BYTES = 64 * 1024;
// Oversized bodies are discarded up to here so the client can read the 413;
// beyond it the connection is closed without waiting for the rest.
const MAX_DISCARDED_BYTES = 8 * 1024 * 1024;
const MAX_TITLE_LENGTH = 200;

class HttpError extends Error {
  constructor(status, code, message, headers = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

const badRequest = (message) => new HttpError(400, 'invalid_request', message);

export function createServer({ rooms, users }) {
  const roomsById = new Map(rooms.map((room) => [String(room.id), room]));
  const usersByTokenHash = indexUsers(users);
  /** id -> { id, roomId, userId, title, startMs, endMs } */
  const bookings = new Map();

  function authenticate(req) {
    const token = /^Bearer +(\S+) *$/i.exec(req.headers.authorization ?? '')?.[1];
    const user = token && usersByTokenHash.get(hashToken(token));
    if (!user) {
      throw new HttpError(401, 'unauthorized', 'A valid bearer token is required', {
        'WWW-Authenticate': 'Bearer',
      });
    }
    return user;
  }

  function findRoom(roomId) {
    const room = roomsById.get(String(roomId));
    if (!room) throw new HttpError(404, 'room_not_found', 'No such room');
    return room;
  }

  async function createBooking(req, user) {
    const body = await readJson(req);
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw badRequest('The body must be a JSON object');
    }
    if (typeof body.roomId !== 'string' && typeof body.roomId !== 'number') {
      throw badRequest('"roomId" is required');
    }
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > MAX_TITLE_LENGTH) {
      throw badRequest(`"title" must be a string of 1 to ${MAX_TITLE_LENGTH} characters`);
    }
    const startMs = parseTime(body.start, 'start');
    const endMs = parseTime(body.end, 'end');
    if (startMs >= endMs) throw badRequest('"end" must be after "start"');
    const room = findRoom(body.roomId);

    // No await between this check and the insert, so two concurrent requests
    // cannot both take the same slot.
    for (const other of bookings.values()) {
      if (other.roomId === room.id && overlaps(other, startMs, endMs)) {
        throw new HttpError(409, 'booking_conflict', 'The room is already booked in that period');
      }
    }
    const booking = { id: randomUUID(), roomId: room.id, userId: user.id, title, startMs, endMs };
    bookings.set(booking.id, booking);
    return { status: 201, body: present(booking) };
  }

  /** All filters are optional; from/to select bookings that overlap the window. */
  function listBookings(query) {
    const roomId = singleParam(query, 'roomId');
    const from = singleParam(query, 'from');
    const to = singleParam(query, 'to');
    const fromMs = from === undefined ? -Infinity : parseTime(restorePlus(from), 'from');
    const toMs = to === undefined ? Infinity : parseTime(restorePlus(to), 'to');
    if (fromMs >= toMs) throw badRequest('"to" must be after "from"');
    const room = roomId === undefined ? undefined : findRoom(roomId);

    const found = [...bookings.values()]
      .filter((b) => (!room || b.roomId === room.id) && overlaps(b, fromMs, toMs))
      .sort((a, b) => a.startMs - b.startMs);
    return { status: 200, body: found.map(present) };
  }

  function cancelBooking(id, user) {
    const booking = bookings.get(id);
    if (!booking) throw new HttpError(404, 'booking_not_found', 'No such booking');
    if (user.role !== 'admin' && booking.userId !== user.id) {
      throw new HttpError(403, 'forbidden', 'You can only cancel your own bookings');
    }
    bookings.delete(id);
    return { status: 204 };
  }

  async function route(req) {
    const user = authenticate(req);
    const [path, ...rest] = req.url.split('?');

    if (path === '/bookings') {
      if (req.method === 'POST') return createBooking(req, user);
      if (req.method === 'GET') return listBookings(new URLSearchParams(rest.join('?')));
      throw methodNotAllowed('GET, POST');
    }
    const id = /^\/bookings\/([^/]+)$/.exec(path)?.[1];
    if (id) {
      if (req.method === 'DELETE') return cancelBooking(id, user);
      throw methodNotAllowed('DELETE');
    }
    throw new HttpError(404, 'not_found', 'No such resource');
  }

  return http.createServer(async (req, res) => {
    try {
      const { status, body } = await route(req);
      send(res, status, body);
    } catch (error) {
      if (req.destroyed && !req.complete) return; // the client went away
      if (error instanceof HttpError) {
        const { status, code, message, headers } = error;
        send(res, status, { error: { code, message } }, headers);
      } else {
        console.error(error);
        send(res, 500, { error: { code: 'internal_error', message: 'Internal server error' } });
      }
    }
  });
}

function indexUsers(users) {
  const index = new Map();
  for (const user of users) {
    if (typeof user.token !== 'string' || !user.token) {
      throw new TypeError(`User ${user.id} has no token`);
    }
    const key = hashToken(user.token);
    if (index.has(key)) throw new TypeError(`User ${user.id} shares a token with another user`);
    index.set(key, user);
  }
  return index;
}

/** Looking tokens up by hash keeps lookup timing independent of the token's text. */
function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function methodNotAllowed(allow) {
  return new HttpError(405, 'method_not_allowed', `Allowed: ${allow}`, { Allow: allow });
}

function overlaps(booking, startMs, endMs) {
  return booking.startMs < endMs && booking.endMs > startMs;
}

function present({ id, roomId, userId, title, startMs, endMs }) {
  return {
    id,
    roomId,
    userId,
    title,
    start: new Date(startMs).toISOString(),
    end: new Date(endMs).toISOString(),
  };
}

const ISO_TIME =
  /^(\d{4})-(\d\d)-(\d\d)T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;

function parseTime(value, field) {
  const match = typeof value === 'string' ? ISO_TIME.exec(value) : null;
  const ms = match ? Date.parse(value) : NaN;
  // Date.parse rolls impossible dates over (30 February becomes 2 March).
  if (Number.isNaN(ms) || Number(match[3]) > daysInMonth(Number(match[1]), Number(match[2]))) {
    throw badRequest(
      `"${field}" must be an ISO 8601 time with a UTC offset, such as 2030-01-31T09:00:00Z`,
    );
  }
  return ms;
}

function daysInMonth(year, month) {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function singleParam(query, name) {
  const values = query.getAll(name);
  if (values.length > 1) throw badRequest(`"${name}" may be given only once`);
  return values[0];
}

/** An unescaped "+02:00" in a query string is decoded as " 02:00". */
function restorePlus(value) {
  return value.replace(' ', '+');
}

async function readJson(req) {
  const bytes = await readBody(req);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw badRequest('The body must be valid JSON');
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const tooLarge = (headers) =>
      new HttpError(413, 'body_too_large', `The body may not exceed ${MAX_BODY_BYTES} bytes`, headers);
    let chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
      else chunks = [];
      if (size > MAX_DISCARDED_BYTES) reject(tooLarge({ Connection: 'close' }));
    });
    req.on('end', () => (size > MAX_BODY_BYTES ? reject(tooLarge()) : resolve(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}

function send(res, status, body, headers = {}) {
  if (body === undefined) {
    res.writeHead(status, headers).end();
    return;
  }
  const payload = Buffer.from(JSON.stringify(body));
  res
    .writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': payload.length,
      'Cache-Control': 'no-store',
      ...headers,
    })
    .end(payload);
}
