/**
 * Wallet transfer API, in memory, Node built-ins only.
 *
 * Rules worth knowing before changing this file:
 *
 * - `Ledger.transfer` is synchronous on purpose. Node cannot run another request in the
 *   middle of it, so "check key, check balance, move money, remember key" is atomic.
 *   Adding an `await` inside it would allow double spending. With a real database, use a
 *   transaction and a unique constraint on (account, idempotency key).
 * - Idempotency keys belong to the sending account. Same key + same transfer replays the
 *   first outcome, including a refusal: a late duplicate must not move money after the
 *   client was told "insufficient funds". Same key + different transfer is refused (422).
 *   Malformed requests are not remembered, so they can be fixed and resent with their key.
 * - Without the header a transfer still works, but has no protection against duplicates.
 * - Errors are always `{ error: { code, message, requestId } }`, plus `field` when one
 *   input is at fault.
 */
import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_KEY_LENGTH = 255;
const MAX_PAGE_SIZE = 100;

class ApiError extends Error {
  constructor(status, code, message, { field, headers } = {}) {
    super(message);
    Object.assign(this, { status, code, field, headers });
  }
}

// ---------------------------------------------------------------- business rules

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

class Ledger {
  #accounts = new Map(); // id -> { id, currency, balance, transfers, outcomes }
  #byToken = new Map(); // sha256(token) -> account

  constructor(accounts) {
    if (!Array.isArray(accounts)) throw new TypeError('accounts must be an array');
    for (const { id, token, currency, balance } of accounts) {
      for (const [name, value] of Object.entries({ id, token, currency })) {
        if (typeof value !== 'string' || value === '') {
          throw new TypeError(`account ${name} must be a non-empty string`);
        }
      }
      if (!Number.isSafeInteger(balance)) {
        throw new TypeError(`account ${id}: balance must be an integer in minor units`);
      }
      if (this.#accounts.has(id)) throw new TypeError(`duplicate account id ${id}`);
      const tokenHash = hashToken(token);
      if (this.#byToken.has(tokenHash)) throw new TypeError(`account ${id}: token is already in use`);

      // Copied, so the caller's objects and this ledger cannot change each other.
      const account = { id, currency, balance, transfers: [], outcomes: new Map() };
      this.#accounts.set(id, account);
      this.#byToken.set(tokenHash, account);
    }
  }

  accountForToken(token) {
    return this.#byToken.get(hashToken(token));
  }

  /** Returns `{ transfer, replayed }` or throws ApiError. Must stay synchronous. */
  transfer(from, { toAccount, amount }, key) {
    const previous = key === undefined ? undefined : from.outcomes.get(key);
    if (previous) {
      if (previous.toAccount !== toAccount || previous.amount !== amount) {
        throw new ApiError(422, 'idempotency_key_reused',
          'This Idempotency-Key was already used for a different transfer. Use a new key.');
      }
      if (previous.refusal) throw previous.refusal;
      return { transfer: previous.transfer, replayed: true };
    }

    const remember = (outcome) => {
      if (key !== undefined) from.outcomes.set(key, { toAccount, amount, ...outcome });
    };

    const to = this.#accounts.get(toAccount);
    const refusal = this.#refusalFor(from, to, amount);
    if (refusal) {
      remember({ refusal });
      throw refusal;
    }

    const transfer = Object.freeze({
      id: randomUUID(),
      fromAccount: from.id,
      toAccount: to.id,
      amount,
      currency: from.currency,
      createdAt: new Date().toISOString(),
    });
    from.balance -= amount;
    to.balance += amount;
    from.transfers.push(transfer);
    to.transfers.push(transfer);
    remember({ transfer });
    return { transfer, replayed: false };
  }

  #refusalFor(from, to, amount) {
    if (!to) {
      return new ApiError(422, 'recipient_not_found', 'The receiving account does not exist.',
        { field: 'toAccount' });
    }
    if (to === from) {
      return new ApiError(422, 'same_account', 'You cannot transfer to your own account.',
        { field: 'toAccount' });
    }
    if (to.currency !== from.currency) {
      return new ApiError(422, 'currency_mismatch',
        `The receiving account does not use ${from.currency}. Transfers do not convert currency.`,
        { field: 'toAccount' });
    }
    if (from.balance < amount) {
      return new ApiError(422, 'insufficient_funds', 'Your balance is too low for this transfer.',
        { field: 'amount' });
    }
    if (!Number.isSafeInteger(to.balance + amount)) {
      return new ApiError(422, 'recipient_limit', 'The receiving account cannot hold this amount.',
        { field: 'amount' });
    }
    return undefined;
  }

  /**
   * Transfers sent or received, newest first. `before` is a position in an append-only
   * list, so pages stay correct while new transfers arrive.
   */
  list(account, { limit, before = account.transfers.length }) {
    const end = Math.min(before, account.transfers.length);
    const start = Math.max(0, end - limit);
    return {
      transfers: account.transfers.slice(start, end).reverse(),
      next: start > 0 ? start : undefined,
    };
  }
}

// ---------------------------------------------------------------- reading requests

function authenticate(req, ledger) {
  const [, token] = /^Bearer +(\S+)$/i.exec(req.headers.authorization ?? '') ?? [];
  const account = token && ledger.accountForToken(token);
  if (!account) {
    throw new ApiError(401, 'unauthorized', 'A valid bearer token is required.',
      { headers: { 'WWW-Authenticate': 'Bearer' } });
  }
  return account;
}

async function readJson(req) {
  const tooLarge = () => new ApiError(413, 'body_too_large',
    `The request body may be at most ${MAX_BODY_BYTES} bytes.`, { headers: { Connection: 'close' } });
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) throw tooLarge();

  const body = await new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) reject(tooLarge());
      else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    // The connection dropped before the whole body arrived: nothing has been done.
    req.on('error', () => reject(new ApiError(400, 'incomplete_body', 'The request body was cut off.')));
  });

  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch {
    throw new ApiError(400, 'invalid_json', 'The request body must be valid JSON.');
  }
}

function parseTransfer(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'invalid_body', 'The request body must be a JSON object.');
  }
  // Refused, not ignored: a client sending "currency" or "fromAccount" expects it to matter.
  const unknown = Object.keys(body).find((name) => name !== 'toAccount' && name !== 'amount');
  if (unknown !== undefined) {
    throw new ApiError(422, 'unknown_field', 'Only toAccount and amount are accepted.',
      { field: unknown });
  }
  const { toAccount, amount } = body;
  if (typeof toAccount !== 'string' || toAccount === '') {
    throw new ApiError(422, 'invalid_to_account', 'toAccount must be an account id.',
      { field: 'toAccount' });
  }
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new ApiError(422, 'invalid_amount',
      'amount must be a positive whole number of minor units.', { field: 'amount' });
  }
  return { toAccount, amount };
}

function parseIdempotencyKey(req) {
  const values = req.headersDistinct['idempotency-key'];
  if (values === undefined) return undefined;
  if (values.length !== 1 || values[0] === '' || values[0].length > MAX_KEY_LENGTH) {
    throw new ApiError(400, 'invalid_idempotency_key',
      `Send one Idempotency-Key of 1 to ${MAX_KEY_LENGTH} characters.`);
  }
  return values[0];
}

function parsePage(query) {
  const integer = (name, min, max) => {
    const raw = query.get(name);
    if (raw === null) return undefined;
    const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (!(value >= min && value <= max)) {
      throw new ApiError(400, 'invalid_query', `${name} must be a whole number from ${min} to ${max}.`,
        { field: name });
    }
    return value;
  };
  return {
    limit: integer('limit', 1, MAX_PAGE_SIZE) ?? MAX_PAGE_SIZE,
    before: integer('before', 0, Number.MAX_SAFE_INTEGER),
  };
}

// ---------------------------------------------------------------- routes

const accountNotFound = () => new ApiError(404, 'account_not_found', 'Account not found.');

/** Each handler returns `{ status, body, headers? }` or throws ApiError. */
const routes = [
  {
    path: /^\/transfers$/,
    async POST({ req, account, ledger }) {
      const key = parseIdempotencyKey(req);
      const input = parseTransfer(await readJson(req));
      const { transfer, replayed } = ledger.transfer(account, input, key);
      return {
        status: 201,
        body: transfer,
        headers: replayed ? { 'Idempotency-Replayed': 'true' } : {},
      };
    },
    /** `?limit=` (1-100, default 100). When there is more, a `Link: <...>; rel="next"` header. */
    GET({ account, ledger, query }) {
      const page = parsePage(query);
      const { transfers, next } = ledger.list(account, page);
      return {
        status: 200,
        body: transfers,
        headers: next === undefined
          ? {}
          : { Link: `</transfers?limit=${page.limit}&before=${next}>; rel="next"` },
      };
    },
  },
  {
    path: /^\/accounts\/([^/]+)$/,
    GET({ account, params }) {
      let id;
      try {
        id = decodeURIComponent(params[0]);
      } catch {
        throw accountNotFound();
      }
      // Someone else's account looks exactly like one that does not exist.
      if (id !== account.id) throw accountNotFound();
      return {
        status: 200,
        body: { id: account.id, currency: account.currency, balance: account.balance },
      };
    },
  },
];

async function handle(req, ledger) {
  const account = authenticate(req, ledger);
  const [path, search = ''] = req.url.split(/\?(.*)/s);
  for (const route of routes) {
    const match = route.path.exec(path);
    if (!match) continue;
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    if (!['GET', 'POST'].includes(method) || !route[method]) {
      const allow = route.POST ? 'GET, HEAD, POST' : 'GET, HEAD';
      throw new ApiError(405, 'method_not_allowed', `Use ${allow} here.`, { headers: { Allow: allow } });
    }
    return route[method]({
      req, account, ledger, params: match.slice(1), query: new URLSearchParams(search),
    });
  }
  throw new ApiError(404, 'route_not_found', 'There is nothing at this address.');
}

function errorResponse(error, requestId) {
  if (!(error instanceof ApiError)) {
    console.error(`request ${requestId} failed:`, error);
    error = new ApiError(500, 'internal_error', 'Something went wrong on our side.');
  }
  const { status, code, message, field, headers } = error;
  return { status, headers, body: { error: { code, message, field, requestId } } };
}

/**
 * @param {{ accounts: { id: string, token: string, currency: string, balance: number }[] }} options
 * @returns {http.Server} not listening yet
 */
export function createServer({ accounts }) {
  const ledger = new Ledger(accounts);
  const options = { headersTimeout: 10_000, requestTimeout: 30_000 };
  return http.createServer(options, async (req, res) => {
    const requestId = randomUUID();
    let response;
    try {
      response = await handle(req, ledger);
    } catch (error) {
      response = errorResponse(error, requestId);
    }
    if (res.destroyed) return; // The client has gone; a retry with its key gets the result.
    const payload = Buffer.from(JSON.stringify(response.body));
    res.writeHead(response.status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': payload.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Request-Id': requestId,
      ...response.headers,
    });
    res.end(payload);
  });
}
