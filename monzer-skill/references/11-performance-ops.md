# 11 Performance, reliability and operations

## Performance

- **PRF-01** Measure, find the bottleneck, fix that one, measure again.
- **PRF-02** Targets at the 75th percentile of real users: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1.
- **PRF-03** Typical API reads under 200–300ms at p95. Slower work goes to a job.
- **PRF-04** Main image: preloaded, not lazy, right size, AVIF or WebP. Others lazy with set dimensions.
- **PRF-05** Split code by route. Load charts, editors and maps only where used.
- **PRF-06** Request in parallel, not one after another. Avoid waterfalls.
- **PRF-07** Cache by everything that changes the answer: tenant, user permission, language.
- **PRF-08** Hashed assets cached for a year as immutable; HTML revalidated.
- **PRF-09** Tasks over 50ms leave the main thread or are split.
- **PRF-10** Test on a mid-range phone and a slow connection.
- **PRF-11** Third-party scripts each need an owner and a reason.
- **PRF-12** Set a bundle budget in CI so it cannot creep.
- **PRF-13** Cancel or ignore out-of-date requests. A slow answer to an old search must never overwrite the newer one. [detail]
- **PRF-14** Keep the browser's instant Back working: no `unload` listeners, and refresh time-sensitive data when a page is restored.
- **PRF-15** Clean up listeners, timers and subscriptions when a view closes.
- **PRF-16** Batch layout reads before writes, and mark scroll and touch listeners passive.

## Reliability

- **REL-01** Decide what still works when each dependency is down, and build that.
- **REL-02** Retries only for safe or idempotent calls, with backoff and a limit.
- **REL-03** Failed jobs go to a queue someone sees and can replay.
- **REL-04** Health checks separate "alive" from "ready".
- **REL-05** Shut down gracefully: finish requests and return jobs.
- **REL-06** An error in one panel does not blank the page. Use error boundaries by section.
- **REL-07** After a release, old open tabs may ask for files that are gone. Detect it and offer a refresh.
- **REL-08** Only a refused session (401 after a failed refresh) signs the user out. A rate limit, a server error or no network keeps them signed in and offers a retry.
- **REL-09** Count the requests one page makes, then compare with the rate limit for a whole office behind one IP address. Limit signed-in users by account, not by address.
- **REL-10** Queues have a limit and an answer for when they are full (refuse, slow down or drop the oldest). An endless queue only hides the failure.
- **REL-11** Cached copies of expensive processing are keyed by a hash of the content plus the version of the code. A damaged entry counts as a miss, never as a crash.

## Seeing what happens

- **OBS-01** Structured logs with an event name, request ID, tenant and user ID.
- **OBS-02** Track rate, errors and duration per endpoint and per dependency. Percentiles, not averages.
- **OBS-03** Front-end errors are captured with release version and source maps, without personal data.
- **OBS-04** Alert on what users feel, each alert with an action and a runbook.
- **OBS-05** Product events are few, named consistently (`invoice_sent`), and tied to a question.
- **OBS-06** Watch business signals as well: a day with no orders is an outage even when servers are green.
- **OBS-07** Event names stay in one style and describe what happened (`invoice_sent`), with details as properties. No personal data in event names, links or campaign tags.
- **OBS-08** Fix the sample size and stopping rule before an experiment. With little traffic, talk to users instead: a 5% rate needs thousands of visitors per version to show a small change.

## Shipping

- **OPS-01** CI runs types, lint, tests and build on every change.
- **OPS-02** The README takes a newcomer to a running system, with seed data, in a few commands.
- **OPS-03** Risky features go behind a flag, with a date to remove it.
- **OPS-04** Every release has a known way back, including its database change.
- **OPS-05** Staging resembles production and never contains raw customer data.
- **OPS-06** Internal admin tools exist for common support work, so nobody edits the database by hand.
- **OPS-07** Status page, support contact and changelog written for users.
- **OPS-08** Incident notes without blame: what happened, impact, cause, actions with owners.
- **OPS-09** Public pages: unique title and description, canonical, social image, sitemap, structured data where it fits. App pages are not indexed.
- **OPS-10** Transactional email passes SPF, DKIM and DMARC.
- **OPS-11** Paginated public pages point their canonical at themselves, not at page 1, and pages marked `noindex` stay out of the sitemap.
- **OPS-12** Build and run from a fresh clone. Ignore rules such as `dist/` silently drop vendored files, so the product works only on the author's machine.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0808 performance-optimization · 0841 core-web-vitals · 0814 browser-caching · 0817 memory-leaks · 0803 content-hash-cache-pattern · 0804 latency-critical-systems · 0659 observability-and-instrumentation · 0832 incident-postmortem · 0951 deployment-patterns · 0952 docker-patterns · 0992 github-actions-creator · 0955 terraform-patterns · 0998 runbook-generator · 0184 sitemap-audit · 0897 ab-test-setup
