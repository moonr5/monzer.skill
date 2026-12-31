// Meeting-room bookings: a small in-memory JSON HTTP API.
//
// Rules the endpoints share:
// - A booking covers [start, end): one may start at the moment another ends.
// - Times need a zone ("Z" or "+03:00") and are returned in UTC.
// - Errors are always { error: { code, message, requestId, details? } }.
// - Any signed-in user can see all bookings; only the owner or an admin can cancel.

import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const MAX_BODY_BYTES = 64 * 1024;
const MAX_TITLE_LENGTH = 200;
const ROLES = ['member', 'admin'];

class HttpError extends Error {
  constructor(status, code, message, { details, headers } = {}) {
    super(message);
    Object.assign(this, { status, code, details, headers });
  }
}

const invalid = (details) =>
  new HttpError(422, 'validation_failed', details.map((d) => d.message).join(' '), { details });

// ---------------------------------------------------------------- times

const ISO_TIME =
  /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

/** Milliseconds since the epoch, or null if `value` is not a real, zoned ISO 8601 time. */
function parseTime(value) {
  const match = typeof value === 'string' && value.length <= 40 ? ISO_TIME.exec(value) : null;
  if (!match) return null;
  // Date.parse turns 30 February into 2 March, so check that the day exists.
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const midnight = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== date) return null;
  const ms = Date.parse(value);
  // An offset can push the first or last supported year outside 0000-9999.
  return Number.isNaN(ms) || !/^\d{4}-/.test(new Date(ms).toISOString()) ? null : ms;
}

const timeMessage = (field) =>
  `"${field}" must be an ISO 8601 time with a time zone, such as 2030-01-15T09:00:00Z.`;

// ------------------------------------------------------- booking rules

function createBookingStore(rooms) {
  const roomsById = new Map();
  for (const room of rooms) {
    if (typeof room?.id !== 'string' || !room.id) throw new TypeError('Every room needs a non-empty string id');
    if (roomsById.has(room.id)) throw new TypeError(`Duplicate room id: ${room.id}`);
    roomsById.set(room.id, { id: room.id, name: room.name });
  }
  const bookings = new Map(); // id -> { id, roomId, userId, title, start, end, createdAt }, times in ms

  const requireRoom = (roomId) => {
    const room = roomsById.get(roomId);
    if (!room) throw new HttpError(404, 'room_not_found', 'There is no room with this id.');
    return room;
  };

  const present = (b) => ({
    ...b,
    start: new Date(b.start).toISOString(),
    end: new Date(b.end).toISOString(),
    createdAt: new Date(b.createdAt).toISOString(),
  });

  return {
    // Must stay synchronous: with no await between the clash check and the insert,
    // two simultaneous requests cannot both get the room.
    create(user, input) {
      const details = [];
      const problem = (field, message) => details.push({ field, message });

      const { roomId } = input;
      if (typeof roomId !== 'string' || !roomId) problem('roomId', '"roomId" must be a non-empty string.');

      const title = typeof input.title === 'string' ? input.title.trim() : '';
      if (!title) problem('title', '"title" must be a non-empty string.');
      else if (title.length > MAX_TITLE_LENGTH) {
        problem('title', `"title" must be at most ${MAX_TITLE_LENGTH} characters.`);
      }

      const start = parseTime(input.start);
      const end = parseTime(input.end);
      if (start === null) problem('start', timeMessage('start'));
      if (end === null) problem('end', timeMessage('end'));
      if (start !== null && end !== null && end <= start) problem('end', '"end" must be after "start".');

      if (details.length) throw invalid(details);
      const room = requireRoom(roomId);

      for (const other of bookings.values()) {
        if (other.roomId === roomId && other.start < end && start < other.end) {
          const clash = present(other);
          throw new HttpError(
            409,
            'room_unavailable',
            `${room.name ?? room.id} is already booked from ${clash.start} to ${clash.end}.`,
            { details: [{ field: 'start', message: 'Overlaps an existing booking.', booking: clash }] },
          );
        }
      }

      const booking = { id: randomUUID(), roomId, userId: user.id, title, start, end, createdAt: Date.now() };
      bookings.set(booking.id, booking);
      return present(booking);
    },

    /** Bookings that overlap [from, to), earliest first. Every filter is optional. */
    list({ roomId, from, to }) {
      const details = [];
      const fromMs = from === undefined ? -Infinity : parseTime(from);
      const toMs = to === undefined ? Infinity : parseTime(to);
      if (fromMs === null) details.push({ field: 'from', message: timeMessage('from') });
      if (toMs === null) details.push({ field: 'to', message: timeMessage('to') });
      if (fromMs !== null && toMs !== null && toMs <= fromMs) {
        details.push({ field: 'to', message: '"to" must be after "from".' });
      }
      if (details.length) throw invalid(details);
      if (roomId !== undefined) requireRoom(roomId);

      return [...bookings.values()]
        .filter((b) => (roomId === undefined || b.roomId === roomId) && b.start < toMs && b.end > fromMs)
        .sort((a, b) => a.start - b.start || a.createdAt - b.createdAt)
        .map(present);
    },

    cancel(user, id) {
      const booking = bookings.get(id);
      if (!booking) throw new HttpError(404, 'booking_not_found', 'There is no booking with this id.');
      if (booking.userId !== user.id && user.role !== 'admin') {
        throw new HttpError(403, 'forbidden', 'You can only cancel your own bookings.');
      }
      bookings.delete(id);
    },
  };
}

// ------------------------------------------------------ authentication

const digest = (token) => createHash('sha256').update(token).digest('hex');

function createAuthenticator(users) {
  // Looked up by digest, so lookup time says nothing about the token itself.
  const usersByToken = new Map();
  const ids = new Set();
  for (const user of users) {
    if (typeof user?.id !== 'string' || !user.id) throw new TypeError('Every user needs a non-empty string id');
    if (typeof user.token !== 'string' || !user.token) throw new TypeError(`User ${user.id} needs a token`);
    if (!ROLES.includes(user.role)) throw new TypeError(`User ${user.id} needs a role: ${ROLES.join(' or ')}`);
    const key = digest(user.token);
    if (ids.has(user.id)) throw new TypeError(`Duplicate user id: ${user.id}`);
    if (usersByToken.has(key)) throw new TypeError(`User ${user.id} has the same token as another user`);
    ids.add(user.id);
    usersByToken.set(key, { id: user.id, role: user.role });
  }

  return (req) => {
    const token = /^Bearer +(\S+) *$/i.exec(req.headers.authorization ?? '')?.[1];
    const user = token && usersByToken.get(digest(token));
    if (!user) {
      throw new HttpError(401, 'unauthorized', 'Send a valid token as "Authorization: Bearer <token>".', {
        headers: { 'WWW-Authenticate': 'Bearer' },
      });
    }
    return user;
  };
}

// ---------------------------------------------------------------- HTTP

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) return chunks.push(chunk);
      chunks.length = 0; // the rest is discarded; the connection closes after the reply
      reject(
        new HttpError(413, 'body_too_large', `The request body must be at most ${MAX_BODY_BYTES} bytes.`, {
          headers: { Connection: 'close' },
        }),
      );
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    const aborted = () => reject(new HttpError(400, 'request_aborted', 'The request ended early.'));
    req.on('error', aborted);
    req.on('close', aborted); // no effect once "end" has resolved
  });
}

async function readJsonObject(req) {
  const bytes = await readBody(req);
  let value;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new HttpError(400, 'invalid_json', 'The request body must be valid JSON.');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'invalid_json', 'The request body must be a JSON object.');
  }
  return value;
}

function readFilters(query) {
  const params = new URLSearchParams(query);
  const filters = {};
  for (const name of ['roomId', 'from', 'to']) {
    const values = params.getAll(name);
    if (values.length > 1) throw invalid([{ field: name, message: `"${name}" can be given only once.` }]);
    filters[name] = values[0];
  }
  // An unescaped "+" in a query means a space, which breaks offsets such as "+03:00".
  filters.from = filters.from?.replace(/ (?=\d\d:\d\d$)/, '+');
  filters.to = filters.to?.replace(/ (?=\d\d:\d\d$)/, '+');
  return filters;
}

const methodNotAllowed = (allow) =>
  new HttpError(405, 'method_not_allowed', `This address supports: ${allow}.`, { headers: { Allow: allow } });

function send(res, status, body, headers = {}) {
  if (res.destroyed || res.headersSent) return;
  const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(payload && { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': payload.length }),
    ...headers,
  });
  res.end(payload);
}

/**
 * @param {{ rooms: { id: string, name: string, capacity: number }[],
 *           users: { id: string, token: string, role: 'member' | 'admin' }[] }} options
 * @returns {http.Server} not yet listening
 * @throws {TypeError} if rooms or users are missing required values or repeat an id or token
 */
export function createServer({ rooms, users }) {
  const store = createBookingStore(rooms);
  const authenticate = createAuthenticator(users);

  async function handle(req, res) {
    const user = authenticate(req);
    const queryAt = req.url.indexOf('?');
    const path = queryAt === -1 ? req.url : req.url.slice(0, queryAt);
    const query = queryAt === -1 ? '' : req.url.slice(queryAt + 1);

    if (path === '/bookings') {
      if (req.method === 'GET') return send(res, 200, store.list(readFilters(query)));
      if (req.method === 'POST') return send(res, 201, store.create(user, await readJsonObject(req)));
      throw methodNotAllowed('GET, POST');
    }

    const id = /^\/bookings\/([^/]+)$/.exec(path)?.[1];
    if (id) {
      if (req.method !== 'DELETE') throw methodNotAllowed('DELETE');
      store.cancel(user, id);
      return send(res, 204);
    }

    throw new HttpError(404, 'not_found', 'There is nothing at this address.');
  }

  return http.createServer((req, res) => {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id', requestId);
    handle(req, res).catch((error) => {
      let known = error;
      if (!(error instanceof HttpError)) {
        console.error(`Request ${requestId} failed:`, error);
        known = new HttpError(500, 'internal_error', 'Something went wrong on the server.');
      }
      const { status, code, message, details, headers } = known;
      send(res, status, { error: { code, message, requestId, details } }, headers);
    });
  });
}
