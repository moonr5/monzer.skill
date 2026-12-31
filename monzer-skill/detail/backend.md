# Detail: API, data and security

SQL is PostgreSQL.

### API-03
**Right:**
```json
{ "error": { "code": "validation_failed", "message": "Two fields need attention.", "requestId": "req_8f2k",
  "fields": [ { "path": "lines[1].quantity", "code": "min", "message": "Quantity must be above 0" },
              { "path": "customer.email", "code": "format", "message": "Enter an email such as name@company.com" } ] } }
```
**Do:** all wrong fields in one answer. The code is stable and the screen may depend on it; the message is for people and may change.
**Check:** send three wrong fields, bad JSON, an unknown route and a forced crash. Same shape each time, and no stack trace.

### API-05
**Right:** `{ "items": [...], "nextCursor": "…", "hasMore": true }`. Order by something unique: `ORDER BY created_at DESC, id DESC`, and continue with `WHERE (created_at, id) < ($1, $2)`.
**Wrong:** `LIMIT 100` with nothing in the answer to say so. `OFFSET 50000`, which reads and throws away 50,000 rows, and repeats or skips rows when new ones arrive.
**Check:** 250 records with the same `created_at`. Page through: 250 different IDs.

### API-08
**Do, incoming:** verify the signature over the raw bytes before parsing, with a constant-time comparison; refuse timestamps older than about 5 minutes; store the event ID under a unique constraint; answer 2xx within a few seconds and work afterwards. Events arrive twice and out of order, so read the current state from the provider or compare its version.
**Wrong:** parse the JSON, write it out again and sign that. The bytes differ and valid events fail.
**Check:** send the same event twice, "refunded" before "paid", a changed body and an old timestamp.

### API-09
**Do:** a timeout on each call (often 5–10 s for a person waiting), at most 2–3 tries, waits that double and are randomised, `Retry-After` respected. Try again on timeouts, 429, 502, 503 and 504, and only when repeating is safe (GET, or an idempotency key). Never on 400, 401, 403 or 422.
**Check:** point the client at a server that never answers. The screen says something useful within the timeout.

### DAT-03
**Do:** `WHERE tenant_id = ? AND status = ? AND due_date < ? ORDER BY due_date` wants `(tenant_id, status, due_date)`. An index starting with `due_date` reads other tenants' rows first.
**Check:** `EXPLAIN (ANALYZE, BUFFERS)` on realistic volume, at least 100,000 rows. With 50 rows every plan looks fast. Look for many rows removed by a filter.

### DAT-05
**Do, to rename a column safely:** 1 add the new column, empty allowed; 2 write to both; 3 copy old rows in batches of about 1,000–10,000; 4 read from the new one; 5 stop writing the old one; 6 drop it in a later release. Each step is its own release, and each can be undone.
**Wrong:** `ALTER TABLE … RENAME COLUMN` in the same release as the code. Servers still running the old code fail until the last one is replaced.
**Check:** run the old version of the code against the new database.

### DAT-06
**Right:** `CREATE INDEX CONCURRENTLY` (not inside a transaction), and `SET lock_timeout = '3s'` before other changes, so that a blocked change gives up instead of stopping every query behind it. For a new rule on a big table: `ADD CONSTRAINT … NOT VALID`, then `VALIDATE CONSTRAINT`.
**Check:** a failed concurrent build leaves an invalid index. Look for it with `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid` and drop it.

### SEC-02
**Wrong:** `findInvoice(req.params.id)`, trusting that the list only showed the person their own.
**Right:** `findInvoice({ id, tenantId: session.tenantId })`, then the permission for this action on this record. Not found and not allowed answer the same when existence is a secret.
**Check:** two accounts. Copy each URL and API call from one and replay it as the other, for read, change, delete, file and export.

### SEC-07
**Right:** `Set-Cookie: __Host-session=…; Path=/; Secure; HttpOnly; SameSite=Lax`. New ID at login, removed on the server at logout, all others ended when the password changes.
**Wrong:** a token in `localStorage`, which any injected script can read. A signed token that stays valid for days after logout.
**Check:** copy the cookie, sign out, use the copy. It must fail.

### SEC-10
**Do:** limit by account and by address separately. By address alone blocks a whole office; by account alone lets one attacker try one password on every account. A sensible start is 5 failures per account in 15 minutes, then growing waits rather than a lock, since a lock lets anyone shut a colleague out. One-time codes: 5 tries, 10 minutes, one use.
**Check:** from two servers at once. The count is shared.

### SEC-12
**Do:** at least 128 random bits, only the hash stored, valid 15–60 minutes, one use, older links cancelled by a newer one, all sessions ended after the change. The page behind the link asks for a click before using it up, since mail scanners open links by themselves.
**Check:** use a link twice, use an older one after asking again, and use one after its time.

### SEC-13
**Do:** limit size while receiving, not after. Read the type from the file's first bytes, not from its name or header. Make up the stored name, keep the original as text only. Serve with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, through a link valid for minutes. Treat SVG and HTML as programs. Re-encode images, which also removes the location (SEC-27).
**Check:** an `.html` renamed to `.jpg`, a 2 GB file, a name containing `../`, an SVG with a script, and another tenant's link.

### SEC-14
**Do:** `https` only, look up the name, refuse private, loopback, link-local (`169.254.0.0/16`, where clouds keep credentials) and their IPv6 forms, connect to the address that was checked, and check each redirect again. Limit size and time.
**Wrong:** checking whether the text contains "localhost".
**Check:** `http://127.0.0.1`, `http://[::1]`, `http://169.254.169.254`, `http://2130706433`, and a public address that redirects to one of them.

### SEC-19
**Do:** the paid state comes from the provider's signed event or from asking the provider, with amount, currency and order compared. The return page shows "confirming payment" until then, and keeps checking.
**Check:** open the success address by hand without paying. Close the browser right after paying: the order is still marked paid.
