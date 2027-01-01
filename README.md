<p align="center"><img src=".github/assets/cover.jpg" alt="monzer.skill, beside a club schedule on the web and a match finder on a phone" width="100%"></p>

# monzer.skill

[![Tests](https://github.com/moonr5/monzer.skill/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/moonr5/monzer.skill/actions/workflows/test.yml)

A skill for Claude that does two jobs:

- **Improves an app you already have.** Made with Lovable, Bolt, Replit, v0, Cursor, Claude Code, a template or a developer: it finds what is broken, unsafe or only pretending to work, repairs it, and proves the result.
- **Builds new software with every detail decided.** Layout, states, forms, tables, business rules, security, speed, accessibility, Arabic and right-to-left.

You do not need to be a programmer. You say what you want in ordinary words.

**Contents:** [Example](#an-example-web-and-phone) · [Install](#install) · [Use it](#use-it) · [What it does to an app](#what-it-does-to-an-app) · [Does it work?](#does-it-work) · [What it asks first](#what-it-asks-first) · [Tools](#tools-you-can-run-yourself) · [What is inside](#what-is-inside) · [The 1,000 skills](#the-1000-skills) · [Questions](#questions) · [Licence](#licence-and-credits)

## An example, web and phone

**Fourth** helps padel players find the missing fourth person, and helps the club run its evening. It was made for this repository with the skill's rules. Both apps work: join a match on the phone app and the club's screen updates.

![Fourth Club on the web: tonight's courts, who has paid, and who could fill the free place](.github/assets/web-app.jpg)

![Fourth on the phone: matches that need a player, your place on the court, and booking a court](.github/assets/phone-app.jpg)

Try it: [download this repository](https://github.com/moonr5/monzer.skill/archive/refs/heads/main.zip), then open `examples/fourth/player.html` and `examples/fourth/club.html` in the same browser. Nothing to install. The people and bookings are invented, and there is no server behind it. [Code and artwork](examples/fourth)

**A messy screen, decluttered.** The same salon app twice, with the same data and features. [How it was done, and how to try it](examples/declutter/README.md)

![A crowded booking screen, and the same app after the six fixes](examples/declutter/before-after.jpg)

## Install

**Claude app, web or desktop**

1. [Download `monzer.skill`](https://github.com/moonr5/monzer.skill/raw/main/monzer.skill) (21.5 MB).
2. Upload it in Claude's settings, where you manage your skills.

**Claude Code, for all your projects**

```bash
git clone --depth 1 https://github.com/moonr5/monzer.skill && mkdir -p ~/.claude/skills && cp -r monzer.skill/monzer-skill ~/.claude/skills/
```

**To update,** run this in the folder you cloned:

```bash
git pull && rm -rf ~/.claude/skills/monzer-skill && cp -r monzer-skill ~/.claude/skills/
```

It starts by itself when you ask for app or design work. In Claude Code you can also type `/monzer-skill`. The internal name has a dash because skill names cannot contain a dot.

## Use it

Open Claude Code in your app's folder and say one of these:

| Say | You get |
|---|---|
| "Make this application professional and production-ready." | Everything: audit, plan, repairs, tests, proof |
| "Audit my app and change nothing." | A report with a score and a plan |
| "Is it ready to launch?" | A yes or no, and what stands in the way |
| "Is it secure?" | A security report in plain words |
| "It works on my computer but not online." | The cause, and the repair |
| "It is slow." | Measurements before and after |
| "It looks cheap. Keep the features." | Better design, same functions |
| "This screen is messy." | The same features, with the work first and the rest one tap away |
| "Build a booking page for my clinic, in Arabic and English." | A new screen, finished |

## What it does to an app

1. **Understands it:** what it is made of, its pages, its data, and what is real or pretend.
2. **Audits it** with 108 scanner rules, and opens it in a real browser at phone and desktop sizes.
3. **Scores it** in 12 categories. Points come only from evidence, so nobody can score well on looks alone.
4. **Repairs it** in order: stop harm first, polish last. It keeps your framework and what already works.
5. **Proves it** by trying things: booking the same time twice, opening private pages signed out, restarting the server.
6. **Reports** in plain words, with a separate verdict: ready, ready with accepted risks, not proven, or not ready.

## Does it work?

**Improving an app.** One full run, on a small clinic booking app written for the test:

| | Before | After |
|---|---|---|
| Score | 29 | 83 |
| Verdict | Not ready | Ready |
| Two people book the same time | Both told "Success" | One is booked, the others are told |
| Restart the server | Bookings gone | Bookings kept |
| Patient records without signing in | Open to anyone | Refused |

The same Claude session wrote the app, the tools and the repair, so this shows that the process works from start to end. It has not yet been tried blind on apps it has never seen. [Full report](examples/clinic-report.md) · [Results, safety and limits](docs/quality-engine.md)

**Building something new.** In a blind test on six new tasks, work done with the skill averaged 34.1 out of 40, against 32.2 without it. It helped most with pages. On small coding tasks plain Claude scored slightly higher. A later version tied with that one. These are small tests, judged by Claude and not by people. [All scores and outputs](benchmark/README.md)

## What it asks first

It asks before deleting or changing stored data, deploying, replacing keys, changing how people sign in, changing prices or rules, sending real messages, or spending money.

It is told never to switch off a security control to make something work, never to show a secret, and never to report a test it did not run. These are instructions to Claude, not locks. **Keep a backup, and read its plan before you say yes.**

It is a careful review, not a penetration test, legal advice or a certificate.

## Tools you can run yourself

They work without Claude. The first needs only Python 3.10 or newer.

**Audit an app.** Reads only, changes nothing:

```bash
python3 monzer-skill/scripts/quality.py audit path/to/app
```

**Check it in a browser.** Needs Node and Playwright. It stops form posts, other writing requests and WebSocket messages. It cannot stop an app that changes data on a plain GET request, so use test data if yours does:

```bash
node monzer-skill/scripts/browser_check.mjs http://localhost:3000
```

**Find design and accessibility slips in front-end code:**

```bash
python3 monzer-skill/scripts/audit_ui.py path/to/src
```

To run the audit on each pull request, see [quality-gate.yml](monzer-skill/templates/quality-gate.yml).

## What is inside

| Path | What it is |
|---|---|
| [`monzer.skill`](monzer.skill) | The package to install |
| [`monzer-skill/SKILL.md`](monzer-skill/SKILL.md) | Where Claude starts: how to work, what to read, what to leave out |
| [`monzer-skill/references/`](monzer-skill/references) | 18 modules with 809 numbered rules, and 3 guides for improving an existing app |
| [`monzer-skill/detail/`](monzer-skill/detail) | 72 of those rules in depth: exact values, wrong and right, how to prove it |
| [`monzer-skill/kit/`](monzer-skill/kit) | Tested code for money, VAT, dates, Arabic input, Gulf numbers, Excel files and statuses |
| [`monzer-skill/scripts/`](monzer-skill/scripts) | The tools above, and search for the collections |
| [`monzer-skill/templates/`](monzer-skill/templates) | Improvement plan, security report, final report, pull request check |
| [`monzer-skill/rules/`](monzer-skill/rules) | 18,552 more rules collected from 63 open-source checkers |
| [`monzer-skill/library/`](monzer-skill/library) | The 1,000 collected skills in the form Claude searches |
| [`skills/`](skills/README.md) | The same 1,000 as separate folders you can browse and install |
| [`benchmark/`](benchmark/README.md) · [`examples/`](examples) | Blind tests with every output · the example apps, and earlier before and after screens |
| [`docs/`](docs/quality-engine.md) · [`tests/`](tests) | How the quality engine is built · 72 automated tests and nine small test apps |

## The 1,000 skills

Collected from 110 public repositories: 875 in full, and 125 as a short summary with a link, because their licence does not allow a copy.

- **Design and interface:** [Design systems](skills/01-design-system-foundations/README.md) · [Micro-details](skills/02-ui-micro-details/README.md) · [Layout](skills/04-layout-and-information-architecture/README.md) · [Interaction](skills/05-interaction-design/README.md) · [Motion](skills/06-motion-and-animation/README.md) · [Typography](skills/07-typography-and-readability/README.md) · [Responsive](skills/08-responsive-and-adaptive-interfaces/README.md) · [Accessibility](skills/09-accessibility-and-inclusive-design/README.md) · [Forms](skills/10-forms-and-input-experiences/README.md) · [Tables and dashboards](skills/11-data-tables-and-dashboards/README.md)
- **Users and product:** [UX psychology](skills/03-ux-psychology-and-behavior/README.md) · [Content](skills/19-content-and-product-communication/README.md) · [Product maturity](skills/20-product-maturity-and-operational-excellence/README.md)
- **Engineering:** [Architecture](skills/12-complex-application-architecture/README.md) · [Front end](skills/13-frontend-engineering-excellence/README.md) · [Back end](skills/14-backend-engineering-excellence/README.md) · [AI features](skills/15-ai-native-product-experiences/README.md)
- **Security, speed and quality:** [Security](skills/16-security-and-privacy/README.md) · [Performance](skills/17-performance-and-reliability/README.md) · [Testing](skills/18-qa-and-testing-methodology/README.md)

[Counts, search and how to install one](skills/README.md)

They are other people's work. They were screened by a program, not reviewed one by one. Read a skill before you install it alone.

## Questions

**Will it rewrite my app?** No. It keeps the framework and structure, and makes the smallest repair that truly solves the problem. A rewrite needs your yes.

**Can I keep using Lovable or Bolt afterwards?** Yes, if the repairs go back into the project they edit. Tell Claude which builder you use, so that the next prompt does not overwrite them.

**Which languages does the scanner know?** JavaScript, TypeScript and Python best. PHP, Ruby, Go and Java less. Others hardly.

**Is my code sent anywhere?** The scripts send nothing. Claude itself reads your files as it does in any session.

**Why did my score start so low?** Something that was not tried earns no points. Part of a low first score means "not proven yet".

## Help and contribute

- Something wrong, or an idea: [open an issue](https://github.com/moonr5/monzer.skill/issues/new/choose)
- A security problem: [SECURITY.md](SECURITY.md)
- Change the skill: [CONTRIBUTING.md](CONTRIBUTING.md)
- What changed and when: [CHANGELOG.md](CHANGELOG.md)

## Licence and credits

The original parts of this repository are under the [MIT licence](LICENSE): you may use, change and sell them, as long as the copyright notice stays.

**MIT does not cover the collected work** in `skills/`, `monzer-skill/library/` and `monzer-skill/rules/`. It belongs to its authors and keeps their licences: [library](monzer-skill/library/LICENSES.md), [rules](monzer-skill/rules/LICENSES.md), [sources](monzer-skill/NOTICE.md), [third-party notices](monzer-skill/THIRD_PARTY_NOTICES.md).
