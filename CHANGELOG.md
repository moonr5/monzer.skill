# Changelog

## 1 January 2027: decluttering a screen

- New module 21, for messy and crowded screens: six fixes, how to apply them one at a time, and when not to. 18 rules, 4 in depth. Not yet blind tested.
- Three of those rules are about the look. The first example followed the other 15 and still looked poor, so it was rebuilt.
- Example: the same salon app before and after, with a test that both do the same things.

## 1 January 2027: two repairs to the quality engine

- The scanner now finds an address taken straight from the request, such as `fetch(req.query.url)` and `res.redirect(req.query.next)`. Before, it found these only when the value was first put in a variable.
- The browser check now stops messages a page sends over a WebSocket. What it cannot stop is written down. It needs Playwright 1.48 or newer.

## 31 December 2026: improve an existing app

- Quality engine: `quality.py` maps, audits, scores and compares an app, and gives a separate verdict on whether it is ready to launch.
- `browser_check.mjs` opens an app in a real browser without changing its data.
- Guides for improving an app, for what breaks in each stack, and for risky repairs. Templates for the plan and reports.
- Example apps: Fourth, for the web and the phone, with its own 3D artwork.
- 62 automated tests, nine small test apps, and one complete before and after.
- Two false alarms fixed in `audit_ui.py`.
- MIT licence for the original parts. Collected skills and rules keep their own licences.
- Repository: full README, guides for contributing and security, issue forms, automatic tests, cover image.

## 25 December 2026: third blind test

- Results of version 3 against version 2 published: a tie.
- Faults found by the test fixed in the code kit.

## 24 December 2026: versions 2 and 3

- Version 3: detail for 68 rules, and a tested code kit.
- Version 2: "finish the job, then cut", after blind tests showed that extra features were the main weakness.
- Arabic and Gulf business modules, and 18,552 collected rules.
- First blind benchmark.

## 23 December 2026: first version

- The skill, with 556 numbered rules and a front-end scanner.
- The library of 1,000 skills, also laid out as separate folders.
