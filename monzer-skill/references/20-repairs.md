# 20 · Safe ways to do the risky repairs

The name in front of each repair is the rule in the audit report. The report has a short fix for every finding; this file covers those where the obvious fix causes new damage. For each: keep what works, make the smallest true repair, then prove it.

## Contents
- [Secrets](#secrets) · [Who may see what](#who-may-see-what) · [Input that becomes code](#input-that-becomes-code)
- [Pretend features](#pretend-features) · [Stored data](#stored-data) · [Failures and repeats](#failures-and-repeats)
- [Design without breaking](#design-without-breaking) · [Tests for code that has none](#tests-for-code-that-has-none) · [Release and way back](#release-and-way-back)

## Secrets

**`secret-in-code`**, **`secret-file-tracked`**, **`secret-admin-in-browser`**, **`ai-key-in-browser`**
1. Treat the key as stolen from the day it was committed or shipped. **Removing it from the code does not make it safe.**
2. Order: move the code to read a setting → the owner makes a new key at the provider → put it on the host → check the app works → the owner cancels the old key. Cancelling first takes the app down.
3. A key in the browser needs a server route that calls the service. That route needs a signed-in user, a limit per person and an input size limit, or it is an open tap.
4. Stop tracking with `git rm --cached .env`. Rewriting history affects everyone: the owner decides, and a new key matters more.
5. **Prove:** search the built files, not only the source.

## Who may see what

**`route-no-auth`**, **`private-read-open`**, **`owner-check`**
- Decide in one place on the server who the person is, then ask in the query itself: `WHERE id = ? AND owner_id = ?`. A record that is not theirs answers 404, the same as one that does not exist.
- List every route and mark it public, signed-in, owner or staff. The forgotten ones are exports, files, search, webhooks and old versions.
- Some routes are public on purpose: booking, contact, sign-in. Those need validation and limits, not a login.
- **Prove:** a test that calls every private route signed out, and as another user.

**`supabase-no-rls`**, **`supabase-open-policy`**, **`firebase-open-rules`**
- Turning protection on without policies empties the app for everyone. Write the policies for each kind of user first, try them on a branch or local copy with two accounts, then apply both together.
- Before changing it, note which screens read each table without signing in.

**`login-fake`**, **`admin-client-only`**
- Use the project's sign-in library or its provider's. Hiding a page is decoration; the data behind it must refuse.
- Agree how the first administrator gets in before switching the old way off.

**`password-weak-hash`**
- Old hashes cannot be converted. At the next successful sign-in, check the old one, store a new one (argon2id, scrypt or bcrypt), and remove the old. Set a date after which the rest must reset.

**`token-in-storage`**
- Move to an `HttpOnly`, `Secure`, `SameSite` cookie, and add cross-site request protection at the same time. Everyone signs in once more: say so.

## Input that becomes code

**`sql-injection`** — parameters for values. Table and column names cannot be parameters: choose them from a fixed list. Search for `%` and `_` in `LIKE` too.

**`html-injection`** — show text as text. If formatting is needed, clean it with a maintained library **on output**, with a short list of allowed tags. Markdown can carry scripts too.

**`ssrf`** — allow named hosts. If any address must work, resolve it, refuse private and local ranges, connect to the address you checked, and check again on each redirect.

**`upload-unchecked`** — limit size, detect the type from the content, choose the name yourself, store outside the web folder, and serve as a download from another origin.

**`ai-prompt-mixed`**, **`ai-output-run`** — a sentence in the prompt is not protection. Give the model only the tools and records this user may use; a person confirms anything that sends, pays or deletes; its output is input to be validated.

## Pretend features

**`fake-endpoint`**, **`fake-submit`**, **`fake-payment`**, **`memory-store`**, **`browser-database`**, **`mock-imported`**, **`random-data`**
1. Make it true, or make it honest. If the real thing needs an account, a price or a decision, remove the control or say it is not available. **Never leave a message saying it worked.**
2. Making it true, in order: table with constraints → endpoint with validation and access → the screen with loading, error and success → remove the sample data.
3. Data already in people's browsers is theirs. Offer to import it once after sign-in; do not wipe it.
4. Payments: the amount comes from the server's own records, and the order is paid only when the provider's **signed** message arrives, not when the browser returns.
5. **Prove:** create, restart the server, look again from another browser.

**`money-from-client`** — the browser sends which items and how many. The server looks up the price, works out the total and stores the price that was used.

## Stored data

Before any change to live data: backup → restore it somewhere else → count the records → rehearse on that copy → ask → run → count again.

**`no-migrations`**, **`schema-autosync`** — record today's live shape as the first migration and mark it as already applied. Do not let the tool create it again.

**`money-float`**, **`table-no-key`**, **`migration-destructive`** — for a busy system, change in steps: add the new column → write both → copy the old rows in batches → compare → read the new one → remove the old one in a later release. For a small app with a short pause, copying into a new table inside one transaction is simpler. Keep the old table for a while either way.
- When copying prices, round once and compare the totals before and after.
- Duplicate IDs must be decided by the owner before a key can be added. Do not pick a winner silently.

**`query-unbounded`** — adding a limit can hide records from people who saw them all. Add paging or search with it.

**`serverless-sqlite`** — the data may already be vanishing. Tell the owner today, and copy what exists before the next deployment.

## Failures and repeats

**`error-swallowed`** — a caught error is handled, passed on or shown. An empty list on failure tells the user "you have nothing", which is worse than an error.

**`webhook-unsigned`**, **`webhook-repeat`** — check the signature on the raw body, store the event ID with a unique rule, then act. The same event will come twice, and out of order.

**`login-unlimited`** — limit by account and by address, with a delay rather than a lock, so that nobody can lock someone else out. In-memory limits work only on a single server.

**`no-timeout`** — retry only what is safe to repeat. Wait longer each time, and stop.

- Twice at the same moment: let the database refuse, with a unique rule or a condition in the update (`WHERE stock >= ?`), and check how many rows changed.

## Design without breaking

- Collect before inventing: list the colours, sizes, radii and buttons in use, and keep the best of each. Set them as tokens, then replace one component at a time.
- Keep the brand's colour and name unless told otherwise. Fix contrast by changing the shade.
- Keep the words people already know for menus and statuses, or say what you renamed.
- Compare the same screens at the same widths, before and after, with long names, no records and many records.
- **`ui-libraries`** — do not remove one in passing. New work uses one; the rest moves screen by screen.

## Tests for code that has none

Start where a mistake costs most:
1. One browser test of the journey that earns the money.
2. Access: signed out, and the wrong user.
3. Money and dates, with examples worked by hand.
4. Two at once.
5. Each bug you fix: see the test fail first.

Use the project's test tool, or the one built into its language. Tests use their own empty database, never the live one.

## Release and way back

- Say how to undo before releasing, and try it on a copy. Code goes back easily; data does not. That is why new columns come first and old ones leave last.
- A backup counts after it has been restored once.
- Health check, error alerts to a person who will read them, and one written page: how to deploy, go back, restore, and who to call.
- The owner starts the release, or says yes to it.
