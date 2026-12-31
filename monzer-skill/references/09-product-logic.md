# 09 Product and business logic

This is what separates a demo from a system a company runs on. Screens can be copied in a week; correct logic cannot.

## Before coding a feature, write down

1. **Objects** and who owns them. 2. **States** each can be in, and allowed moves. 3. **Who** may do each move. 4. **What else changes** as a result. 5. **What if** it happens twice, late, out of order, or halfway.

State table format:

| From | Action | To | Who | Condition | Side effects |
|---|---|---|---|---|---|
| Draft | Send | Sent | Sales, Admin | Has 1+ line, customer has email | Number assigned, email queued, audit entry |
| Sent | Record payment | Paid / Part paid | Finance | Amount ≤ balance, or credit allowed | Ledger entry, receipt |
| Sent | Void | Void | Finance | No payments | Reason required, number kept |

## State and consistency

- **LOG-01** Every status field has a written state table. Moves not in it are refused by the server. [detail]
- **LOG-02** One explicit status, not several booleans that can contradict each other.
- **LOG-03** Buttons follow the state: show what is possible now, and explain what blocks the rest.
- **LOG-04** Related changes commit together in one transaction, or have a defined repair.
- **LOG-05** Emails, webhooks and jobs are queued with the transaction (outbox), so none fires for a change that rolled back.
- **LOG-06** Two people editing: detect with a version number, answer 409, and show what changed. Never silently overwrite. [detail]
- **LOG-07** Counters, stock and balances change by atomic update or lock, never read-then-write. [detail]
- **LOG-08** Constraints live in the database: unique, foreign key, not null, check. Application checks alone lose races.
- **LOG-09** Creating and paying are idempotent: the client sends one key per intent and the server claims it with a unique constraint. [detail]
- **LOG-10** A timeout means unknown, not failed. Look up the result before retrying.
- **LOG-11** Derived values have one source. Store or calculate, and say which.

## Money, quantity and time

- **LOG-12** Money is integer minor units or decimal, always with its currency. Never floating point. Not every currency has two decimals: JPY has 0, KWD has 3. [detail]
- **LOG-13** Fix the rounding rule and where it applies (line or total). Lines, tax and total must add up on paper. [detail]
- **LOG-14** Copy price, tax rate, name and address onto the document when issued. Later edits do not change history.
- **LOG-15** Issued financial records are never edited or deleted. Reverse with a credit or void.
- **LOG-16** Document numbers are assigned on issue. Check whether local law needs them gapless.
- **LOG-17** Store instants in UTC with the zone name when it matters. Store birthdays and due dates as plain dates. [detail]
- **LOG-18** "Today" and "this month" use the business's time zone, not the server's. [detail]
- **LOG-19** Date ranges include the start and exclude the next start, avoiding lost final seconds. [detail]
- **LOG-20** Handle 31st + 1 month, leap days, clock changes, and weekends that are Friday–Saturday in some countries. [detail]
- **LOG-21** Units are stored with quantities, and conversions live in one place.

## People and permissions

- **LOG-22** Define permissions as action + object + scope: "edit invoices in own branch". Roles are bundles of them.
- **LOG-23** Check on the server for every read and write, including lists, search, exports, files and counts.
- **LOG-24** Every query is limited to its tenant by default, not by remembering to add it. [detail]
- **LOG-25** The last owner cannot be removed or demoted.
- **LOG-26** People leaving: end sessions, reassign open work, keep their name in history.
- **LOG-27** Invitations expire, can be resent and revoked, and survive the person already having an account.
- **LOG-28** Approvals: nobody approves their own request, limits are configurable, and there is cover for absence. [detail]
- **LOG-29** Support access to a customer's account is time-limited, visible and logged.

## History, deletion and recovery

- **LOG-30** Audit log for important changes: who, what, before and after, when, from where. Append-only.
- **LOG-31** Show history on the record in plain sentences.
- **LOG-32** Decide per object: archive, soft delete with restore, or permanent. State the retention period.
- **LOG-33** Before deletion, show what depends on it. Block, cascade or reassign on purpose.
- **LOG-34** Unique rules must cope with soft-deleted rows: can the email be used again?
- **LOG-35** Personal data can be exported and erased, including copies, within the legal limits on keeping financial records.

## Work at scale

- **LOG-36** Imports: preview, validate every row, choose create/update/skip, report results, and allow undo or re-run safely.
- **LOG-37** Bulk work runs in the background with progress, cancel, and per-item results.
- **LOG-38** Duplicates: warn on likely matches while typing and offer a merge that keeps history.
- **LOG-39** Search handles case, accents, spaces, phone formats and Arabic variants (أ إ آ ا, ة ه, ى ي) sensibly.
- **LOG-40** Notifications: per-type and per-channel choice, grouping, no message to the person who acted, quiet hours.
- **LOG-41** Plan limits warn at 80%, explain at 100%, and never destroy or hide existing data.
- **LOG-42** Billing covers trial end, upgrade proration, failed payment with retries and grace, cancellation at period end, refunds and tax.
- **LOG-43** Settings are layered (system, organisation, team, user) with a clear winner and a visible source.
- **LOG-44** Changing a setting or rule does not silently rewrite past records.
- **LOG-45** Scheduled jobs are safe to run twice, catch up after downtime, and alert when they do not run.

## Reservations, balances and shared rules

- **LOG-46** Anything set aside (stock, seats, leave days, credit) needs an exit for every ending: approved, rejected, cancelled, expired, failed. Test the visible balance after each one. The forgotten exit is usually rejection. [detail]
- **LOG-47** Confirming a reservation compares against available *plus its own reserved amount*. Otherwise it counts itself twice, and requests above half the balance fail or are silently not deducted. [detail]
- **LOG-48** Never ignore an `ok: false`. A rule function's result is checked, or the function throws.
- **LOG-49** One rule, one function. List every entrance to the action (web, mobile, inbox, API, import, automation, AI assistant) and make them all call it. Copies drift, and the fix lands in only one.
- **LOG-50** The client never recalculates what the server charges. Offer a read-only preview from the same function, and show that number before submitting.
- **LOG-51** A full period gives the full entitlement exactly. Prorate only partial periods: average-length months turn 12 days into 11.96, and a 3-day right into one that can never be used.
- **LOG-52** The same person, room or item cannot be booked twice for overlapping time. Name the clash in the message. [detail]
- **LOG-53** Zero can mean "none" or "no limit". Store which one, and never block an unlimited thing with a zero balance.
- **LOG-54** What has already happened cannot be undone by the person who gained from it; a privileged correction can, and is logged.
- **LOG-55** After fixing a calculation, ask what it already wrote. Existing wrong records need a reviewed one-time repair, dry run first.
- **LOG-56** Never fill a missing value with an example. `value ?? "Rp 17.000.000"` puts invented facts in front of staff who act on them. Show "Nothing recorded yet". Search every `??`, `||` and default prop for sample names, amounts and dates, then open the screen with a real sparse record. [detail]
- **LOG-57** A control that looks real must do what it says. Trace every button, toggle, filter and label to a stored change or a changed result. If nothing is behind it, connect it, or remove it and say so. "Coming soon" buttons and settings that only change local state count as broken.
- **LOG-58** Saved is not sent. When a message is stored but delivery failed or has no route, say it was not delivered, and keep the text. The same goes for a demo: if sending is only simulated, the page says so, or opens the real WhatsApp or mail app.
- **LOG-59** An optional step never fails finished work. If decoration, analytics or enrichment breaks after the main result is ready, keep the result, undo only the optional part, and say what was skipped.
- **LOG-60** After an action succeeds, clear or re-read what led to it. A page that checks a booked slot against its own booking tells the customer their valid booking failed.
- **LOG-61** Messages written for the user (reminders, emails) are checked against the record's real state. Never "was due" about a date still to come.
- **LOG-62** A manager, approver or owner may be outside the list you were given. Nothing may get stuck waiting for someone who cannot act.
- **LOG-63** Appointments, cut-offs and "today" use the business's time zone, not the visitor's phone. Closed days come from a dated list that includes substitute and one-off holidays.

## Edge-case sweep

For every feature, test: none · exactly one · very many · duplicate · longest allowed · other scripts · zero · negative · past · far future · midnight · twice at once · halfway failure · permission removed midway · deleted while open · two tabs · slow network · back button.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0553 architecture-decision-records · 0560 permissions-policy · 0583 building-role-mining-for-rbac-optimization · 0569 backend-architect · 0699 database-designer · 0481 import-survey · 0946 onboarding-and-offboarding
