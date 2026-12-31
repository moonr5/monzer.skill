import http from 'node:http';
import { randomUUID } from 'node:crypto';

const MAX_BODY_BYTES = 100 * 1024;

/** An error that is safe to show to the client. */
class ApiError extends Error {
  constructor(status, code, message, { details, headers } = {}) {
    super(message);
    Object.assign(this, { status, code, details, headers });
  }
}

const invalid = (details) =>
  new ApiError(400, 'invalid_request', Object.values(details).join(' '), { details });

// ---------------------------------------------------------------- time

const ISO_INSTANT =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?(?:Z|([+-])(\d{2})(?::?(\d{2}))?)$/i;

/**
 * Milliseconds since the epoch, or null. The UTC offset is required: without one
 * the same text means different times to different people. Impossible dates such
 * as 30 February are refused, where `Date` would roll them into March.
 */
function parseInstant(text) {
  const match = typeof text === 'string' && ISO_INSTANT.exec(text);
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map((n) => Number(n ?? 0));
  const ms = Number((match[7] ?? '').slice(0, 3).padEnd(3, '0'));
  const offsetHours = Number(match[9] ?? 0);
  const offsetMinutes = Number(match[10] ?? 0);
  if (hour > 23 || minute > 59 || second > 59 || offsetHours > 23 || offsetMinutes > 59) return null;

  const local = new Date(0);
  local.setUTCFullYear(year, month - 1, day);
  if (local.getUTCMonth() !== month - 1 || local.getUTCDate() !== day) return null;
  local.setUTCHours(hour, minute, second, ms);

  const offset = (offsetHours * 60 + offsetMinutes) * 60_000;
  return local.getTime() - (match[8] === '-' ? -offset : offset);
}

const timeMessage = (name) =>
  `"${name}" must be an ISO 8601 time with a UTC offset, such as 2030-01-31T09:00:00Z.`;

// ---------------------------------------------------------------- booking rules

/** Bookings in memory. Every method is synchronous, so a check and its write cannot be interleaved. */
function createBookingStore(rooms) {
  const roomsById = new Map(rooms.map((room) => [String(room.id), room]));
  const bookings = new Map(); // id -> { id, roomId, userId, title, start, end }, times in ms

  // Ranges include their start and exclude their end, so back-to-back bookings do not overlap.
  const overlaps = (booking, from, to) => booking.start < to && booking.end > from;

  const present = (booking) => ({
    ...booking,
    start: new Date(booking.start).toISOString(),
    end: new Date(booking.end).toISOString(),
  });

  function findRoom(id) {
    const room = roomsById.get(String(id));
    if (!room) throw new ApiError(404, 'room_not_found', 'There is no room with this id.');
    return room;
  }

  return {
    create(user, { roomId, start, end, title }) {
      const room = findRoom(roomId);
      for (const other of bookings.values()) {
        if (other.roomId === room.id && overlaps(other, start, end)) {
          const { id, start: from, end: to } = present(other);
          throw new ApiError(409, 'room_taken', `${room.name ?? 'The room'} is already booked from ${from} to ${to}.`, {
            details: { conflict: { id, start: from, end: to } },
          });
        }
      }
      const booking = { id: randomUUID(), roomId: room.id, userId: user.id, title, start, end };
      bookings.set(booking.id, booking);
      return present(booking);
    },

    list({ roomId, from = -Infinity, to = Infinity }) {
      const room = roomId === undefined ? undefined : findRoom(roomId);
      return [...bookings.values()]
        .filter((booking) => (!room || booking.roomId === room.id) && overlaps(booking, from, to))
        .sort((a, b) => a.start - b.start)
        .map(present);
    },

    cancel(user, id) {
      const booking = bookings.get(id);
      if (!booking) throw new ApiError(404, 'booking_not_found', 'There is no booking with this id.');
      if (booking.userId !== user.id && user.role !== 'admin') {
        throw new ApiError(403, 'forbidden', 'You can only cancel your own bookings.');
      }
      bookings.delete(id);
    },
  };
}

// ---------------------------------------------------------------- input

function parseNewBooking(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'invalid_request', 'The request body must be a JSON object.');
  }
  const details = {};
  const { roomId } = body;
  if (!(typeof roomId === 'string' && roomId) && typeof roomId !== 'number') {
    details.roomId = '"roomId" is required.';
  }
  const start = parseInstant(body.start);
  const end = parseInstant(body.end);
  if (start === null) details.start = timeMessage('start');
  if (end === null) details.end = timeMessage('end');
  if (start !== null && end !== null && end <= start) details.end = '"end" must be after "start".';
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) details.title = '"title" must be a non-empty string.';

  if (Object.keys(details).length) throw invalid(details);
  return { roomId, start, end, title };
}

function parseListQuery(params) {
  const details = {};
  const query = {};
  for (const name of ['roomId', 'from', 'to']) {
    const values = params.getAll(name);
    if (values.length === 0) continue;
    if (values.length > 1) {
      details[name] = `"${name}" may be given only once.`;
    } else if (name === 'roomId') {
      if (values[0]) query.roomId = values[0];
      else details.roomId = '"roomId" must not be empty.';
    } else {
      // An unescaped "+02:00" arrives as " 02:00", because "+" means a space in a query string.
      const time = parseInstant(values[0].replace(' ', '+'));
      if (time === null) details[name] = timeMessage(name);
      else query[name] = time;
    }
  }
  if (query.from > query.to) details.to = '"to" must not be before "from".';
  if (Object.keys(details).length) throw invalid(details);
  return query;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) {
        chunks.push(chunk);
        return;
      }
      chunks.length = 0;
      reject(
        new ApiError(413, 'body_too_large', `The request body may be at most ${MAX_BODY_BYTES} bytes.`, {
          headers: { Connection: 'close' },
        }),
      );
    });
    req.on('error', reject);
    req.on('end', () => {
      try {
        resolve(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))));
      } catch {
        reject(new ApiError(400, 'invalid_json', 'The request body is not valid JSON.'));
      }
    });
  });
}

// ---------------------------------------------------------------- HTTP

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

function sendError(req, res, error) {
  if (res.headersSent || res.destroyed) return; // the client has gone
  if (!(error instanceof ApiError)) {
    console.error(`${req.method} request failed:`, error);
    error = new ApiError(500, 'internal_error', 'Something went wrong on the server.');
  }
  const { status, code, message, details, headers } = error;
  send(res, status, { error: { code, message, details } }, headers);
}

/**
 * Creates the booking API. The server is returned unstarted; call `listen()` on it.
 *
 * @param {object} options
 * @param {{ id: string, name: string, capacity: number }[]} options.rooms
 * @param {{ id: string, token: string, role: 'member' | 'admin' }[]} options.users
 * @returns {http.Server}
 */
export function createServer({ rooms, users }) {
  const store = createBookingStore(rooms);
  const usersByToken = new Map(users.map((user) => [user.token, user]));

  function authenticate(req) {
    const token = /^Bearer +(\S+) *$/i.exec(req.headers.authorization ?? '')?.[1];
    const user = token && usersByToken.get(token);
    if (!user) {
      throw new ApiError(401, 'unauthenticated', 'A valid bearer token is required.', {
        headers: { 'WWW-Authenticate': 'Bearer' },
      });
    }
    return user;
  }

  function requireMethod(req, ...allowed) {
    if (!allowed.includes(req.method)) {
      const allow = allowed.join(', ');
      throw new ApiError(405, 'method_not_allowed', `This address supports: ${allow}.`, {
        headers: { Allow: allow },
      });
    }
  }

  async function handle(req, res) {
    const user = authenticate(req);
    const [path, ...query] = req.url.split('?');

    if (/^\/bookings\/?$/.test(path)) {
      requireMethod(req, 'GET', 'POST');
      if (req.method === 'GET') {
        send(res, 200, store.list(parseListQuery(new URLSearchParams(query.join('?')))));
      } else {
        send(res, 201, store.create(user, parseNewBooking(await readJson(req))));
      }
      return;
    }

    const id = /^\/bookings\/([^/]+)\/?$/.exec(path)?.[1];
    if (id) {
      requireMethod(req, 'DELETE');
      store.cancel(user, id);
      send(res, 204);
      return;
    }

    throw new ApiError(404, 'not_found', 'There is nothing at this address.');
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((error) => sendError(req, res, error));
  });
}
