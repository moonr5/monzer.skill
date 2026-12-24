# 10 Backend, data and security

## API

- **API-01** Contract first: typed request, response and errors, shared with the front end.
- **API-02** Plural nouns, HTTP verbs for actions, one casing style.
- **API-03** One error shape everywhere: machine code, human message, field details, request ID. [detail]
- **API-04** Correct status: 400 malformed, 401 not signed in, 403 not allowed, 404, 409 conflict, 422 invalid, 429 slow down, 5xx ours.
- **API-05** A list that can grow without limit is paginated, and the response body itself says there is more. If the given contract has no paging, return everything and mention the limit in the report: a list that silently stops at 100 is a wrong answer. [detail]
- **API-06** Filter and sort fields come from an allow-list.
- **API-07** Changes are additive. Removing or retyping a field needs a version or a deprecation period.
- **API-08** Webhooks out: signed, timestamped, retried with backoff, replayable, with a delivery log. Webhooks in: verify the signature, dedupe by event ID, reply fast, process later. [detail]
- **API-09** Every outside call has a timeout, limited retries with backoff and jitter, and a plan for failure. [detail]
- **API-10** Third-party responses are untrusted input. Validate them.
- **API-11** Reserve 401 for a missing or expired session. A wrong current password is 400: clients answer 401 by signing the person out.
- **API-12** Every handler that changes data commits, and never returns ok from inside a swallowed exception. Test by ending the session after the write and reading again. A test that shares one database session hides a missing commit.
- **API-13** Accept harmless extra fields and common spellings of valid input; refuse only what is unsafe or ambiguous, and say which. Tolerance never invents: when two readings are possible, refuse instead of guessing.
- **API-14** An exact name always beats an alias. When a file has both `phone` and `mobile`, `phone` is the phone.
- **API-15** A status or refusal carries what the caller needs to act: how much more to spend, which period is taken, every invalid field at once. A bare word such as "expired" leaves the screen nothing to say.
- **API-16** Values computed by ordinary code are valid input: `0.1 + 0.2` as a price, `+0200` as an offset. Round to the currency's decimals first, then judge, and return the cleaned value.

## Data

- **DAT-01** Every table: primary key, created/updated time, tenant where relevant, proper types and constraints.
- **DAT-02** Public IDs do not reveal volume or allow guessing. Even so, access checks are what protect the record.
- **DAT-03** Index for real queries: equality columns first, then range or sort. Confirm with the query plan. [detail]
- **DAT-04** No query per row. Fetch relations together.
- **DAT-05** Migrations are expand, backfill, switch, contract, so old and new code both work during release. [detail]
- **DAT-06** Create indexes without blocking writes on live tables. Backfill in batches. [detail]
- **DAT-07** Never edit a migration that has shipped.
- **DAT-08** Backups are automatic, stored apart, and restored on a schedule to prove they work.
- **DAT-09** Pool connections and size for all instances together.

## Structure

- **ARC-01** Keep business rules out of route handlers and components, in functions that can be tested alone.
- **ARC-02** Organise by feature, not by file type, once past a small size.
- **ARC-03** Start with one deployable application and clear internal boundaries. Split only for a proven need.
- **ARC-04** Record big decisions in half a page: context, choice, consequences.
- **ARC-05** Config from the environment, validated at startup, with a complete example file.
- **ARC-06** Keep server data in a query cache, filters in the URL, and only true UI state in local state.
- **ARC-07** Strict types. No `any` crossing a boundary, and make impossible states unrepresentable.
- **ARC-08** Follow the project's patterns before adding a library.
- **ARC-09** Interface state holds only what cannot be worked out. Copies of server data and derived values drift; compute them while rendering.
- **ARC-10** Every feature flag has a type (release, experiment, permission, kill switch), an owner and an end date. A flag that stays forever is a permission or a setting: build it as one.

## Security

- **SEC-01** Ask what is worth stealing, who might, and through which input, before building.
- **SEC-02** Check on every request that this user may touch this record. Changing an ID in a URL is the most common break-in. [detail]
- **SEC-03** Validate all input at the boundary with a schema, and accept only listed fields. No mass assignment of `role` or `tenant_id`.
- **SEC-04** Parameterised queries only.
- **SEC-05** Let the framework escape output. Sanitise any user HTML against an allow-list.
- **SEC-06** Hash passwords with Argon2id, scrypt or bcrypt. Never design your own.
- **SEC-07** Sessions in `HttpOnly`, `Secure`, `SameSite` cookies. New session ID on login; real invalidation on logout and password change. [detail]
- **SEC-08** CSRF protection for cookie-based changes.
- **SEC-09** Offer passkeys or two-factor with recovery codes, required for admins.
- **SEC-10** Rate-limit login, reset, codes, sign-up and expensive endpoints, in a shared store. [detail]
- **SEC-11** Login and reset replies do not reveal whether an account exists.
- **SEC-12** Reset links are single-use, short-lived and stored hashed. [detail]
- **SEC-13** Uploads: check real content, limit size, generate the name, store privately, serve from another origin or as attachment with short signed links. [detail]
- **SEC-14** Fetching user-supplied URLs: allow-list or block private addresses, and re-check redirects. [detail]
- **SEC-15** Headers: HTTPS with HSTS, CSP, `nosniff`, frame limits, referrer policy. CORS lists exact origins.
- **SEC-16** Secrets never enter the repository, the browser bundle, logs or error pages. If leaked, rotate first.
- **SEC-17** Logs never hold passwords, tokens, card numbers or full personal data.
- **SEC-18** Lock dependencies, audit them, and look at who maintains a package before adding it.
- **SEC-19** Leave card data to the payment provider's hosted fields. Trust their signed webhook, not the browser's return page. [detail]
- **SEC-20** Collect the least personal data, with a purpose and an end date.
- **SEC-21** Admin pages are protected on the server, not merely hidden from the menu.
- **SEC-22** Sensitive actions (email change, payout details, key creation) ask for sign-in again and notify the owner.
- **SEC-23** API keys: show once, store hashed, name, scope, last-used date, expiry, revoke.
- **SEC-24** Redirect targets such as `next` or `callbackUrl` are checked against own paths, or attackers borrow your domain.
- **SEC-25** Verify `event.origin` on every `postMessage`.
- **SEC-26** `Permissions-Policy` switches off camera, microphone and location where unused.
- **SEC-27** Strip location and device metadata from uploaded photos before others can see them.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0652 api-design · 0670 api-design-principles · 0653 backend-patterns · 0654 database-migrations · 0676 postgresql-table-design · 0579 frontend-large-feature-architecture · 0597 feature-flags-architect · 0556 hexagonal-architecture · 0758 security-and-hardening · 0775 api-security · 0778 auth-implementation-patterns · 0780 threat-model · 0771 content-security-policy · 0783 gdpr-compliant · 0752 laravel-security · 0656 django-patterns · 0787 spring-security
