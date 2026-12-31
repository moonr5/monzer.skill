# Quality report: SmileCare test project

2026-12-31 06:21 UTC · full-stack application, single application · code version `32ea819016a0` · commit `95f7c64`

## Release: READY

Every release condition was proven on this version of the code.

**Score 83/100.**

Open: 0 critical, 0 serious, 0 moderate, 0 minor, 3 to look at.

## Before and after

Score 29 → **83**. Release: NOT READY → **READY**.

Fixed 59, remaining 0, new 0, set aside without a repair 0.

| Category | Before | After |
|---|---|---|
| Visual design | 28 | 76 |
| User experience | 22 | 96 |
| Accessibility | 0 | 89 |
| Front-end quality | 34 | 77 |
| Back-end quality | 37 | 94 |
| Database integrity | 28 | 80 |
| Security | 12 | 87 |
| Performance | 56 | 91 |
| Testing coverage | 24 | 76 |
| Infrastructure | 29 | 68 |
| Reliability | 54 | 85 |
| Maintainability | 49 | 60 |

## Release conditions

| Condition | Result | Detail |
|---|---|---|
| No critical problem is open | pass |  |
| No serious problem in security, data or delivery | pass |  |
| The main journeys work in a real browser | pass | Chromium at 390 px: booked a visit, signed in as staff, saw it, cancelled it (tests/browser.test.js) |
| Pages open without errors | pass | Browser opened 2 pages at http://localhost:3111: no console error or failed request |
| The automated tests pass | pass | npm run test: exit code 0; # pass 12 |
| One person cannot reach another person's records (tried, not assumed) | pass | Six private addresses called without a session and with an invented one: all 401 (tests/api.test.js). There is one staff role, so no second kind of user to try |
| No known serious hole in packages | pass | npm audit: critical 0, high 0, moderate 1, low 0 |
| No serious automated accessibility failure | pass | axe 4.14.1 on 2 pages: no serious failure |
| Backups exist and a restore was tried | pass | Daily copy made by the running server; a copy was opened and a record read back (tests/api.test.js). Copies stay on the same machine |
| A bad release can be undone | pass | Started the first version on the copy made before the update; patients and services answered as before |
| Someone is told when it breaks | pass | Caused an error: the alert address received it with its reference |

## Scores

Points come only from evidence. *Proven* is how much of the category was tried or shown to have a problem; the rest was only read, or not checked.

| Category | Score | Proven | Held down by |
|---|---|---|---|
| Visual design | 76 | 75% |  |
| User experience | 96 | 90% |  |
| Accessibility | 89 | 73% |  |
| Front-end quality | 77 | 43% |  |
| Back-end quality | 94 | 85% |  |
| Database integrity | 80 | 50% |  |
| Security | 87 | 68% |  |
| Performance | 91 | 78% |  |
| Testing coverage | 76 | 40% |  |
| Infrastructure | 68 | 20% |  |
| Reliability | 85 | 62% |  |
| Maintainability | 60 | 0% |  |

## What to do, in order

### 1. Make it true and safe

- **An endpoint changes data with no sign of a sign-in check** (serious, needs a look, 2 places). Check the session on the server, then check that this person may do this.

### 2. Make it dependable

- **A record is fetched by the ID in the address; no owner check seen** (moderate, needs a look, 1 place). Add the owner or tenant to the query.

## Every problem

### Serious (2)

**An endpoint changes data with no sign of a sign-in check** · `route-no-auth` · needs a look · API5:2023

Anyone who knows the address can call it. Repair: Check the session on the server, then check that this person may do this.

- `lib/app.js:66` (POST /api/bookings; rate limited, so perhaps meant to be public) `app.post("/api/bookings", limit(10, 60_000), (req, res) => {` [8c48338c1c]
- `lib/app.js:91` (POST /api/messages; rate limited, so perhaps meant to be public) `app.post("/api/messages", limit(5, 60_000), (req, res) => {` [41cb404621]

### Moderate (1)

**A record is fetched by the ID in the address; no owner check seen** · `owner-check` · needs a look · API1:2023

Changing the number may show somebody else's record. Repair: Add the owner or tenant to the query.

- `lib/app.js:144` (GET /api/patients/*) `app.get("/api/patients/:id", requireStaff, (req, res) => {` [e037d93ac9]

## Evidence for each check

| Check | Status | What must be true | Evidence, or how to get it |
|---|---|---|---|
| VIS-HIERARCHY | proven | Each screen has one clear focus, and type, spacing and colour follow a system | Looked at screenshots at 390 and 1440 px: clear order and one main action; plain, no photography or brand character |
| VIS-CONSISTENT | proven | The same thing looks the same everywhere | Compared both pages at 390 and 1440 px: one set of colours, controls and spacing |
| VIS-ORIGINAL | read only | It looks made for this product, not left over from a template | Look at the first screen beside a stock template |
| UX-JOURNEY | proven | The main journeys can be finished by a new user | Chromium at 390 px: booked a visit, signed in as staff, saw it, cancelled it (tests/browser.test.js) |
| UX-WORKS | proven | Every button, link and form does what it says | Browser check pressed the buttons on both pages; none was without effect |
| UX-STATES | proven | Loading, empty, error and no-permission states exist and help | Seen in Chromium: field errors, server unreachable with typed text kept, no visits yet, wrong password. A taken time was tried only through the API |
| UX-COPY | read only | No placeholder text; wording is clear | Read every screen |
| A11Y-AUTO | proven | No serious automated accessibility failures | axe 4.14.1 on 2 pages: no serious failure · automatic checks see only part of accessibility |
| A11Y-MARKUP | read only | Controls have names, labels and visible focus | Read the markup |
| A11Y-KEYBOARD | proven | Everything works by keyboard alone | Booked in Chromium with Tab, Space and Enter only; order follows the page and focus moves to the confirmation |
| A11Y-REFLOW | proven | No sideways scrolling at 320 px | Browser at widths 320, 390, 768, 1440: no sideways scrolling |
| FE-IMPORTS | read only | Every import points at something that exists | Build or type-check |
| FE-RUNTIME | proven | No console errors or failed requests in use | Browser opened 2 pages at http://localhost:3111: no console error or failed request |
| FE-CORRECT | read only | State, effects and rendering are handled safely | Read the components |
| BE-REAL | proven | Features are backed by real storage and real services | Stopped the server and started a new process on the same file: earlier bookings were returned |
| BE-CONTRACT | read only | The front end and the API agree | Call each endpoint the front end uses |
| BE-VALIDATION | proven | The server checks everything it is sent | Missing, wrong-typed and broken input answered 400 or 422, and a 30 kB body 413 |
| BE-ERRORS | proven | Failures are caught, logged and reported without leaking detail | Closed the database under a running server: visitor got a plain sentence with a reference, log got the detail |
| BE-REPEAT | proven | Repeats and simultaneous requests do no harm | Ten simultaneous bookings of one time: one 201 and nine 409, one row (tests/api.test.js) |
| DB-SCHEMA | read only | Keys, constraints and types protect the data | Read the schema; try to insert bad rows |
| DB-QUERIES | read only | Queries are indexed, bounded and not repeated in loops | Run the query plan on realistic data |
| DB-MIGRATIONS | proven | Schema changes are recorded and safe on live data | Migrated a database made by the first version; records kept, price converted exactly (tests/api.test.js) |
| DB-BACKUP | proven | Backups exist and a restore has been tried | Daily copy made by the running server; a copy was opened and a record read back (tests/api.test.js). Copies stay on the same machine |
| SEC-SECRETS | read only | No secret is in the code, the browser or the history | Search the code, the built files and the history |
| SEC-ACCESS | proven | The server decides who may see and change each record | Six private addresses called without a session and with an invented one: all 401 (tests/api.test.js). There is one staff role, so no second kind of user to try |
| SEC-INJECTION | proven | Input never becomes code, SQL, markup, a path or an address | Sent quote and percent patterns to search, an object as email, and markup as a name: all treated as text (tests) |
| SEC-ABUSE | proven | Expensive and guessable actions are rate limited | Sixth wrong password within a minute answered 429 (tests/api.test.js) |
| SEC-CONFIG | read only | Origins, headers and debug settings are safe | Read the live response headers |
| SEC-DEPS | proven | No known serious vulnerability in dependencies | npm audit: critical 0, high 0, moderate 1, low 0 |
| PERF-VITALS | proven | Pages load fast and do not jump | Lab measurement on this machine, slowest page: LCP 1004 ms, CLS 0.005 · real visitors on phones will be slower |
| PERF-LOADING | read only | Images, fonts and scripts are the right size | Read the build output and network log |
| PERF-API | proven | The API answers quickly with realistic data | 100 calls each with 20,001 bookings: p95 1.6 ms or less for bookings, slots and stats |
| TEST-EXIST | read only | Tests cover the logic that matters | Read the tests beside the risky code |
| TEST-PASS | proven | The whole test suite passes | npm run test: exit code 0; # pass 12 |
| TEST-E2E | read only | The main journey is tested in a browser | Run the browser tests |
| OPS-REPRODUCIBLE | read only | A clean checkout can be installed, configured and started | Do it in an empty folder |
| OPS-PIPELINE | read only | Checks run by themselves before a release | Read the last pipeline run |
| OPS-PORTABLE | read only | Nothing depends on the developer's own machine | Run the production build with production-like settings |
| OPS-ROLLBACK | proven | A bad release can be undone | Started the first version on the copy made before the update; patients and services answered as before |
| REL-MONITOR | proven | Someone finds out when it breaks | Caused an error: the alert address received it with its reference |
| REL-HEALTH | proven | A health check proves the parts are reachable | Health answered 500 after the database was closed, and 200 in normal use |
| REL-FAILURE | read only | Slow or broken outside services do not take the app down | Block a service and use the app |
| MNT-STRUCTURE | read only | Files are a readable size, without copied logic | Read the largest files |
| MNT-TYPES | read only | Type checks and linting are on and clean | Run them |
| MNT-DOCS | read only | A new developer can start from the README | Follow it |

## Limits of this report

- The scanner reads text. It finds known patterns, misses others, and can be wrong; every finding needs a person or Claude to open the place it names.
- It does not see settings kept in hosting dashboards, live data, or anything outside this folder.
- It is not a penetration test, a legal review or a certificate.
