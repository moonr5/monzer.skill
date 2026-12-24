import http from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const MAX_BODY_BYTES = 16 * 1024;
const MAX_KEY_LENGTH = 255;

class ApiError extends Error {
  constructor(status, code, message, headers = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

const errorBody = (code, message) => ({ error: { code, message } });

// Tokens are looked up by digest, so lookup timing says nothing useful about a real token.
const digest = (token) => createHash('sha256').update(token).digest('hex');

/**
 * In-memory money transfer API. Returns an unstarted http.Server.
 * The given accounts are copied; the caller's objects are never modified.
 *
 * Errors are `{ error: { code, message } }`.
 */
export function createServer({ accounts }) {
  const accountsById = new Map();
  const accountsByToken = new Map();

  for (const { id, token, currency, balance } of accounts) {
    for (const [name, value] of Object.entries({ id, token, currency })) {
      if (typeof value !== 'string' || value === '') {
        throw new TypeError(`Account ${name} must be a non-empty string`);
      }
    }
    if (!Number.isSafeInteger(balance)) {
      throw new TypeError(`Account ${id}: balance must be an integer in minor units`);
    }
    if (accountsById.has(id)) throw new Error(`Duplicate account id: ${id}`);
    if (accountsByToken.has(digest(token))) throw new Error(`Account ${id}: token is already in use`);

    const account = {
      id,
      currency,
      balance,
      transfers: [], // sent and received, oldest first
      outcomes: new Map(), // Idempotency-Key -> { toAccount, amount, status, body }
    };
    accountsById.set(id, account);
    accountsByToken.set(digest(token), account);
  }

  function authenticate(req) {
    const match = /^Bearer +(\S+)$/i.exec(req.headers.authorization ?? '');
    const account = match && accountsByToken.get(digest(match[1]));
    if (!account) {
      throw new ApiError(401, 'unauthorized', 'A valid bearer token is required', {
        'WWW-Authenticate': 'Bearer',
      });
    }
    return account;
  }

  // Must stay synchronous: with no await between the checks and the writes,
  // concurrent requests cannot overdraw an account or run the same key twice.
  function executeTransfer(from, { toAccount, amount }) {
    const to = accountsById.get(toAccount);
    if (!to) throw new ApiError(404, 'recipient_not_found', 'toAccount does not exist');
    if (to === from) throw new ApiError(422, 'same_account', 'Cannot transfer to the same account');
    if (to.currency !== from.currency) {
      throw new ApiError(422, 'currency_mismatch', 'Both accounts must use the same currency');
    }
    if (from.balance < amount) throw new ApiError(422, 'insufficient_funds', 'Insufficient funds');
    if (!Number.isSafeInteger(to.balance + amount)) {
      throw new ApiError(422, 'balance_limit_exceeded', 'The recipient cannot receive this amount');
    }

    const transfer = {
      id: randomUUID(),
      fromAccount: from.id,
      toAccount: to.id,
      amount,
      currency: from.currency,
      createdAt: new Date().toISOString(),
    };
    from.balance -= amount;
    to.balance += amount;
    from.transfers.push(transfer);
    to.transfers.push(transfer);
    return transfer;
  }

  async function postTransfer(req, caller) {
    const key = readIdempotencyKey(req);
    const input = parseTransfer(await readJson(req));

    const previous = key !== undefined && caller.outcomes.get(key);
    if (previous) {
      if (previous.toAccount !== input.toAccount || previous.amount !== input.amount) {
        throw new ApiError(422, 'idempotency_key_reused',
          'This Idempotency-Key was already used for a different transfer');
      }
      return { status: previous.status, body: previous.body, headers: { 'Idempotency-Replayed': 'true' } };
    }

    let result;
    try {
      result = { status: 201, body: executeTransfer(caller, input) };
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      result = { status: err.status, body: errorBody(err.code, err.message) };
    }
    // Refusals are remembered too: otherwise a late duplicate of a transfer the
    // client was told had failed could go through once the balance is topped up.
    if (key !== undefined) caller.outcomes.set(key, { ...input, ...result });
    return result;
  }

  function getAccount(caller, id) {
    // Same answer for someone else's account and one that does not exist.
    if (id !== caller.id) throw new ApiError(404, 'account_not_found', 'Account not found');
    return { status: 200, body: { id: caller.id, currency: caller.currency, balance: caller.balance } };
  }

  async function handle(req) {
    const path = req.url.split('?', 1)[0];
    const accountMatch = /^\/accounts\/([^/]+)$/.exec(path);

    if (path === '/transfers') {
      allowMethods(req, 'GET', 'POST');
      const caller = authenticate(req);
      return req.method === 'POST'
        ? postTransfer(req, caller)
        : { status: 200, body: caller.transfers.toReversed() }; // newest first
    }
    if (accountMatch) {
      allowMethods(req, 'GET');
      return getAccount(authenticate(req), decodeSegment(accountMatch[1]));
    }
    throw new ApiError(404, 'not_found', 'Not found');
  }

  return http.createServer(async (req, res) => {
    try {
      const { status, body, headers } = await handle(req);
      send(res, status, body, headers);
    } catch (err) {
      if (err instanceof ApiError) {
        send(res, err.status, errorBody(err.code, err.message), err.headers);
      } else if (!req.destroyed || req.complete) {
        console.error(err);
        send(res, 500, errorBody('internal_error', 'Internal server error'));
      } // else: the client disconnected mid-request; nothing ran and nobody is listening
    }
  });
}

function send(res, status, body, headers = {}) {
  const payload = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(payload);
}

function allowMethods(req, ...methods) {
  if (!methods.includes(req.method)) {
    throw new ApiError(405, 'method_not_allowed', 'Method not allowed', { Allow: methods.join(', ') });
  }
}

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new ApiError(400, 'invalid_path', 'The URL is not correctly encoded');
  }
}

/** Returns undefined when the header is absent; the header is optional. */
function readIdempotencyKey(req) {
  const key = req.headers['idempotency-key'];
  if (key !== undefined && (key === '' || key.length > MAX_KEY_LENGTH)) {
    throw new ApiError(400, 'invalid_idempotency_key',
      `Idempotency-Key must be 1 to ${MAX_KEY_LENGTH} characters`);
  }
  return key;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) {
        chunks.push(chunk);
      } else {
        chunks.length = 0; // keep discarding, so the client can read the response
        reject(new ApiError(413, 'body_too_large', `The body is limited to ${MAX_BODY_BYTES} bytes`, {
          Connection: 'close',
        }));
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const bytes = await readBody(req);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new ApiError(400, 'invalid_json', 'The body must be valid JSON');
  }
}

function parseTransfer(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'invalid_body', 'The body must be a JSON object');
  }
  const { toAccount, amount } = body;
  if (typeof toAccount !== 'string' || toAccount === '') {
    throw new ApiError(400, 'invalid_to_account', 'toAccount must be a non-empty string');
  }
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new ApiError(400, 'invalid_amount', 'amount must be a positive integer in minor units');
  }
  return { toAccount, amount };
}
