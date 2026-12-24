# Detail: product logic

SQL is PostgreSQL.

### LOG-01
**Do:** write the table first: status, action, who, conditions, next status, what it triggers. The server moves the record in one statement that repeats the old status, so two people cannot both move it.
**Wrong:** `UPDATE invoice SET status = 'paid' WHERE id = $1`
**Right:**
```sql
UPDATE invoice SET status = 'paid', paid_at = now()
WHERE id = $1 AND tenant_id = $2 AND status = 'sent' RETURNING id;
-- no row: read the current status, answer 409 and name it
```
**Check:** try every action from every status, not only the allowed ones. Count: statuses × actions tests. `kit/flow.mjs` `states` does the refusing.

### LOG-06
**Do:** send the version with the form and compare it in the update. On a clash keep what the person typed, show the other value beside it, name who changed it and when.
**Right:** `UPDATE customer SET phone = $1, version = version + 1 WHERE id = $2 AND version = $3;` No row changed means 409.
**Check:** open the record in two tabs, save both. The second must not win silently and must not lose its text.

### LOG-07
**Wrong:** read stock 5, subtract 3 in code, write 2. Two buyers at once both write 2.
**Right:**
```sql
UPDATE stock SET available = available - $1
WHERE item_id = $2 AND available >= $1 RETURNING available;
-- no row: not enough; say how many are left
```
**Check:** with 5 in stock, fire 10 orders of 1 in parallel. Exactly 5 succeed and stock is 0.

### LOG-09
**Do:** the client makes one key when the person starts the action, and keeps it for every retry of that action. The server stores caller, key and a fingerprint of the request under a unique constraint, in the same transaction as the work. Same key and same request: return the first result. Same key and a different request: refuse.
```sql
INSERT INTO idempotency (tenant_id, key, fingerprint) VALUES ($1, $2, $3)
ON CONFLICT DO NOTHING RETURNING key;
-- no row: someone has it; return the stored result, or 409 if the fingerprint differs
```
**Wrong:** a new key per click, which protects nothing. Checking whether the key exists and then inserting, which two requests pass together.
**Check:** send the same request twice at the same moment, then again after a forced timeout. One record. `kit/flow.mjs` `Idempotency` holds the rules in one process only.

### LOG-12
**Wrong:** `Math.round(1.005 * 100)` gives 100, not 101. `0.1 + 0.2 === 0.3` is false. Two decimals for everything: 1.234 KWD loses its last fils.
**Right:** whole minor units inside, `numeric` in the database, currency beside every amount. `toMinor(1.005, 'SAR')` from `kit/money.mjs` gives 101.
**Check:** test 1.005, 0.1 + 0.2, a refund (negative), a zero, JPY (no decimals) and KWD (three).

### LOG-13
**Do:** round once per line, after quantity and discount, then tax from the rounded line, then add up the lines. Splitting an amount must return the same total: 100.00 in three parts is 33.34, 33.33, 33.33.
**Wrong:** rounding the unit price after discount and then multiplying: 3 × 0.335 becomes 3 × 0.34 = 1.02 instead of 1.01. Tax on the total beside tax per line, 0.01 apart on the same page.
**Check:** add up the printed lines by hand. They equal the printed total, and net + tax = gross in every row. `invoice` and `allocate` in `kit/money.mjs` do this. Ask the accountant which rounding rule applies.

### LOG-17
**Do:** an instant (paid at, logged in at) is `timestamptz` in UTC. A calendar date (birthday, due date, leave day) is `date`, passed as the text `2026-12-24`.
**Wrong:** `new Date('2026-12-24')` shown in New York prints 23 December. `date.toISOString().slice(0, 10)` just after midnight in Riyadh gives yesterday.
**Check:** run with `TZ=America/New_York` and again with `TZ=Asia/Riyadh`. Due dates do not move.

### LOG-18
**Right:** `dateIn('Asia/Riyadh')` from `kit/dates.mjs`, or `(now() AT TIME ZONE 'Asia/Riyadh')::date`.
**Check:** at 21:30 UTC, "today" in Riyadh is already tomorrow. An invoice due today is not overdue until the business's day ends.

### LOG-19
**Wrong:** `created_at BETWEEN '2026-12-01' AND '2026-12-31'` loses almost all of 31 December.
**Right:** `created_at >= start AND created_at < next_start`, both worked out in the business's time zone.
**Check:** a record at 23:59:59.9 on the last day is in this month, one at 00:00 is in the next, and no record is in both.

### LOG-20
**Do:** count from the original date every time. 31 January + 1 month is 28 February, and + 2 months is 31 March, not 28 March.
**Wrong:** `date.setMonth(date.getMonth() + 1)` turns 31 January into 3 March.
**Check:** a monthly subscription started on 31 January, printed for 12 months. `addMonths` in `kit/dates.mjs`.

### LOG-24
**Do:** let the database refuse as well as the code, so that one forgotten filter is not a leak.
```sql
ALTER TABLE invoice ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant ON invoice USING (tenant_id = current_setting('app.tenant')::bigint);
-- per transaction, so that a pooled connection cannot carry it over:
SELECT set_config('app.tenant', '42', true);
```
The application connects as a role that is neither superuser nor `BYPASSRLS`; those skip the policy. A request that forgets to set the tenant fails instead of showing everything.
**Check:** sign in as tenant A and ask for B's record by ID through the list, detail, search, export, file and count routes. All behave as if it does not exist.

### LOG-28
**Do:** the server compares the approver with the requester and the person the request is about. Name a substitute with dates, and a last resort when nobody else is above them.
**Check:** the managing director asks for leave. Who approves? The approver is away for two weeks. Does anything move?

### LOG-46
**Do:** list the endings before coding, one line each: approved, rejected, withdrawn, expired, failed, cancelled after approval. Beside each write what happens to the held amount.
**Check:** balance 10, ask for 4, then run each ending. Rejected, withdrawn, expired, failed: 10 again. Approved: 6. Cancelled after approval: 10. Run each ending twice; the second changes nothing. `Balance` in `kit/flow.mjs`.

### LOG-47
**Wrong:** total 10, this request holds 10, available 0. Approval checks `10 <= 0` and refuses a valid request.
**Right:** compare with available + its own hold, or turn the hold into used without comparing.
**Check:** ask for the whole balance and approve it.

### LOG-52
**Do:** ranges include the start and exclude the end, so 10:00–10:30 and 10:30–11:00 fit. Two bookings clash when `a.start < b.end AND b.start < a.end`. Let the database hold the line:
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE booking ADD CONSTRAINT no_overlap
  EXCLUDE USING gist (room_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status <> 'cancelled');
```
**Check:** touching, one inside the other, identical, and two requests at the same moment. The message names the clash: "Room 3 is taken 10:00–10:30 by Dr Noura".

### LOG-56
**Check:** `grep -rnE "(\?\?|\|\|) *['\"\`]" src` and read each hit. Then open the screen with a record that has only its required fields.
