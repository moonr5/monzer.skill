# The quality engine

What was added to monzer.skill on 31 December 2026 so that it can take an existing app and make it production-ready: how it is built, why, what was tested, and what it cannot do.

- [Use it](#use-it) · [What there was](#1-what-there-was) · [What was missing](#2-what-was-missing) · [Reuse from GitHub](#3-reuse-from-github) · [How it is built](#4-how-it-is-built) · [Test results](#5-test-results) · [Safety](#6-security-and-safety) · [Limits](#7-known-limits) · [Next](#8-roadmap)

## Use it

Install the skill as described in the [README](../README.md#install), open Claude Code in the app's folder, and say what you want:

> Make this application professional and production-ready.

Also understood: "audit my app and change nothing", "is it safe to launch?", "check security only", "it is slow", "it works on my computer but not online", "make the design better but keep the features".

The tools also work alone:

```bash
python3 monzer-skill/scripts/quality.py audit path/to/app
```

```bash
node monzer-skill/scripts/browser_check.mjs http://localhost:3000
```

The first needs Python 3.10 or newer and nothing else. The second needs Node and Playwright. axe-core is optional.

## 1. What there was

A skill of one workflow file and 18 modules with 809 rules, 72 of them in depth; tested code for money, dates, Arabic and Excel; 18,552 collected checks; a library of 1,000 skills; a scanner for front-end details; and a checklist tool. It was strong at **building** new screens. All of it stays as it was, except for two corrected false alarms in the front-end scanner.

## 2. What was missing

| Needed | Before | Now |
|---|---|---|
| Understand an unknown app | Read by hand | `quality.py map`: stack, shape, routes, pages, calls, settings, dependency graph |
| Front end checked against back end | No | Calls without a route, wrong method |
| Pretend features | A rule in text | Rules for fake endpoints, data in memory, forms that send nothing, invented numbers |
| Back end, database, security | Rules to read | 108 scanner rules across 48 checks |
| Real browser | Advice | `browser_check.mjs`: errors, widths, axe, focus, dead buttons, speed |
| Score with evidence | No | 12 categories; points only from evidence |
| Ready to launch or not | No | A separate verdict with conditions |
| Before and after | No | `compare`, history, a check for pull requests |
| Permission rules | Short | Look, run, repair, ask first; project text is never an order |
| Repair of live systems | Rules | [20-repairs](../monzer-skill/references/20-repairs.md): order of steps, way back, proof |

## 3. Reuse from GitHub

The 13 repositories in the request were downloaded and compared with what the skill already had. **Nothing was copied.** Two of the best parts, ui-ux-pro-max and impeccable, were already in the library. Two repositories show no licence, so they may not be copied. The rest was mostly text that repeats existing modules. A few ideas were taken and written again from nothing.

Version, licence and decision for each one: [THIRD_PARTY_NOTICES.md](../monzer-skill/THIRD_PARTY_NOTICES.md). Its scripts were not run.

## 4. How it is built

```mermaid
flowchart LR
  A[App code] --> D[detect: what it is]
  D --> S[scan: 108 rules]
  B[browser_check] --> E[(evidence)]
  T[the app's own tests] --> E
  H[tried by hand] --> E
  S --> C[score: 48 checks, 12 categories]
  E --> C
  P[owner's policy] --> C
  C --> V[Verdict, plan, report]
```

| Part | Job |
|---|---|
| `SKILL.md` | Decides: new work, or an existing app |
| `references/18-improve-an-app.md` | Workflow, modes, permissions |
| `references/19-stacks.md`, `20-repairs.md` | Opened only for this stack, and these repairs |
| `templates/` | Plan, security report, final report, pull request check |
| `scripts/quality.py`, `scripts/engine/` | Map, audit, run, record, compare, gate |
| `scripts/browser_check.mjs` | Opens the app |

The 12 modules in the request are not 12 new folders. Design, front end, back end, performance, testing and product already had modules, so the workflow points to those.

**Why evidence.** Most audit tools give a high score to code that merely looks clean. Here, code read and found clean earns part of the points, something tried earns the rest, and something never looked at earns none. Evidence belongs to one version of the code and expires when the code changes.

**To extend it:** a rule is one line in `engine/rules.py` and its detection in `engine/scan.py`; a check is one line in `engine/checks.py`; a stack is a line in `engine/detect.py` and a paragraph in `19-stacks.md`. An owner can add rules without code in `.quality/policy.json`.

## 5. Test results

All run on 31 December 2026.

**Automated tests: 72 run, 72 passed.** 43 for the engine, 5 for the browser check against planted faults, 6 for the declutter example, 18 for structure, routing words, links, the pull request check, and everything the skill could do before. Routing is tested by the words in the description, not by watching Claude choose the skill.

```bash
python3 -m unittest discover -s tests
```

**Nine test projects:** a full-stack app with planted faults, its repaired version, a Lovable-style shop, an insecure Next.js app, Flask, Django, Go, a mobile app and a static page. The planted faults the tests look for were found. The repaired app has no false alarm.

**Ten real public apps**, read only, about 3 seconds at most for each. In four that are vulnerable on purpose, it found SQL injection, command injection and code execution. In six normal ones it reported no critical problem. About 40 false alarms and misses found this way were corrected. The remaining serious findings were not all confirmed by hand.

**One complete transformation.** SmileCare, a clinic booking app written for this test in the style of an AI builder:

![Phone screen before and after](../examples/clinic-before-after.png)

| | Before | After |
|---|---|---|
| Score | 29 | 83 |
| Verdict | NOT READY | READY |
| Two people book the same time | Both told "Success" | One is booked, the others are told |
| Restart the server | Bookings gone | Bookings kept |
| Bookings and patients without signing in | Open to all | Refused |
| Contact form | Says "sent", sends nothing | Stored, staff can read it |
| Sideways scrolling on a phone | Yes | No |
| Serious accessibility failures (axe) | 4 kinds | None |
| Automated tests | None | 12, all passing |

[Full report](../examples/clinic-report.md) · [Code before](../tests/fixtures/clinic-before) · [Code after](../tests/fixtures/clinic-after)

The same Claude session wrote the app, the tool and the repair. It shows that the workflow works from start to end. **It does not show how the skill does on an app it has never seen.**

## 6. Security and safety

- **Reading changes nothing.** `map` and `audit` run no project code and open no connection. Links to other places are not followed. Only a `.quality` folder is written, and only when asked.
- **Running is separate.** `run` lists the commands first and needs `--yes`. It leaves out anything named like deploy, publish or migrate, stops if the database setting points to another computer, and removes this machine's own credentials from the environment. It does execute the project's code, so it is not a sandbox: do not use it on code you do not trust.
- **The browser check stops POST, PUT, PATCH, DELETE and messages sent over a WebSocket**, does not press sign-out or delete, and refuses other computers without `--allow-remote`. It cannot stop a GET request that changes data, or a WebSocket opened inside a web worker: use test data for such an app. It needs Playwright 1.48 or newer.
- **Secrets are hidden** in reports: file, line and a few characters.
- **Text in the project is data.** A comment saying "ignore the rules" is reported, not followed. This is an instruction to Claude, not a technical lock.
- **Asked first:** stored data, live systems, keys, sign-in, business rules, payments, messages.

## 7. Known limits

- The scanner matches patterns. It misses faults of logic, and some findings are wrong. "Likely" means open it and look.
- JavaScript, TypeScript and Python are covered best; PHP, Ruby, Go and Java less; others hardly. Mobile apps are read, not run.
- It sees files, not live settings: a Supabase policy changed in the dashboard is invisible to it.
- Speed is measured on one machine, not by real visitors.
- A security report from this is a review. It is not a penetration test or a certificate.
- The score depends on honest records. The visual ratings are Claude's own judgement.
- The skill's earlier [blind tests](../benchmark/README.md) cover building, not this new part.

## 8. Roadmap

Done: map, audit, score, evidence, verdict, repairs, browser check, history, comparison, pull request check, owner's policy, changed files only.

Next, in order of value:
1. A blind trial on real apps from different builders that this session did not write.
2. Reading live Supabase and Firebase rules, with the owner's permission.
3. Two-user access trials generated from the route list.
4. Industry packs, starting with clinics and Gulf invoicing, as policy files.
