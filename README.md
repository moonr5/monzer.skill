# monzer.skill

One skill that makes Claude build software with every detail decided, and take an app you already have, from Lovable, Bolt, Replit, v0, Cursor or a developer, and make it professional, safe and ready to launch.

## Improve an app you already have

Open Claude Code in the app's folder and say:

> Make this application professional and production-ready.

It maps the app, finds what is broken, unsafe or only pretending to work, repairs it step by step, asks before touching live data, and proves the result in a real browser. On a test clinic app the score went from 29 to 83, and bookings that used to vanish are kept. [How it works, results and limits](docs/quality-engine.md)

![The test app on a phone, before and after](examples/clinic-before-after.png)

## Does it work?

In a blind test on six tasks it had never seen, results made with the skill averaged 34.1 out of 40, against 32.2 without it. It helps most with pages and screens; on small coding tasks plain Claude scored slightly higher. The current version, with deeper rules and ready-made code, then tied with the one before it on six more tasks: better on pages (33.2 against 32.0), slightly behind on code (29.3 against 30.5). These are small tests, judged by Claude rather than people. [Scores, outputs and limits](benchmark/README.md)

## Install

**Claude app (web or desktop):** download [`monzer.skill`](monzer.skill) and upload it where you manage your skills.

**Claude Code, all your projects:**

```bash
git clone https://github.com/moonr5/monzer.skill && mkdir -p ~/.claude/skills && cp -r monzer.skill/monzer-skill ~/.claude/skills/
```

Its internal name is `monzer-skill`, because skill names cannot contain a dot. It normally starts by itself for app and design work. In Claude Code you can also type `/monzer-skill`.

## Browse the 1,000 skills

- **Design and interface:** [Design system foundations](skills/01-design-system-foundations/README.md) · [UI micro-details](skills/02-ui-micro-details/README.md) · [Layout and information architecture](skills/04-layout-and-information-architecture/README.md) · [Interaction design](skills/05-interaction-design/README.md) · [Motion and animation](skills/06-motion-and-animation/README.md) · [Typography and readability](skills/07-typography-and-readability/README.md) · [Responsive and adaptive interfaces](skills/08-responsive-and-adaptive-interfaces/README.md) · [Accessibility and inclusive design](skills/09-accessibility-and-inclusive-design/README.md) · [Forms and input experiences](skills/10-forms-and-input-experiences/README.md) · [Data tables and dashboards](skills/11-data-tables-and-dashboards/README.md)
- **Users, content and product:** [UX psychology and behavior](skills/03-ux-psychology-and-behavior/README.md) · [Content and product communication](skills/19-content-and-product-communication/README.md) · [Product maturity and operational excellence](skills/20-product-maturity-and-operational-excellence/README.md)
- **Engineering:** [Complex application architecture](skills/12-complex-application-architecture/README.md) · [Frontend engineering excellence](skills/13-frontend-engineering-excellence/README.md) · [Backend engineering excellence](skills/14-backend-engineering-excellence/README.md) · [AI-native product experiences](skills/15-ai-native-product-experiences/README.md)
- **Security, speed and quality:** [Security and privacy](skills/16-security-and-privacy/README.md) · [Performance and reliability](skills/17-performance-and-reliability/README.md) · [QA and testing methodology](skills/18-qa-and-testing-methodology/README.md)

Start at [`skills/README.md`](skills/README.md) for counts, search and how to install one.

## Inside

| Path | What it is |
|---|---|
| `monzer-skill/SKILL.md` | How Claude works: what to read, build order, what to leave out, when to ask |
| `monzer-skill/references/01–17` | 791 numbered rules in 17 modules, including Arabic/RTL and Saudi/UAE business |
| `monzer-skill/references/18–20` | Improving an existing app: the workflow, what breaks in each stack, and safe repairs |
| `monzer-skill/scripts/quality.py` | Maps, audits, scores and compares an app, and says whether it is ready to launch |
| `monzer-skill/scripts/browser_check.mjs` | Opens every page in a real browser and reports what is broken, without changing data |
| `monzer-skill/templates/` | Improvement plan, security report, final report, and a check for pull requests |
| `monzer-skill/detail/` | 68 of those rules in depth: exact values, wrong and right, and how to prove it. Open with `scripts/rule.py` |
| `monzer-skill/kit/` | Tested, dependency-free code for money, VAT, dates, Arabic input, Gulf numbers, Excel files, statuses and screens |
| `monzer-skill/rules/` | 18,552 more rules collected from 63 open-source checkers, with source and licence. Search with `scripts/rules.py` |
| `monzer-skill/library/` | All 1,000 collected skills: 875 in full with 4,103 of their extra files, 125 as summaries because their licence does not allow a copy. Claude opens the author's full text for those when it needs it (`library.py online ID`, needs internet) |
| `monzer-skill/references/source-catalogue.tsv` | Index of the library, with licence and source link |
| `monzer-skill/scripts/audit_ui.py` | Finds common detail mistakes in front-end code |
| `monzer-skill/scripts/library.py` | Searches the library and opens one skill at a time |
| `monzer-skill/scripts/ledger.py` | Checklist that fails until every rule is answered |
| `benchmark/` | Blind test with and without the skill: tasks, every score, every output, and the limits |
| `examples/` | The same screen before and after, and a full quality report |
| `tests/` | 62 automated tests and nine small test apps. Run with `python3 -m unittest discover -s tests` |
| `skills/` | The collected skills as separate, installable folders, and `clone_skills.py`, which fetches all 1,000 in full. See [`skills/README.md`](skills/README.md) |

After editing the skill, rebuild `monzer.skill` with `python3 build.py`, then run the tests.

Library texts belong to their authors; see `monzer-skill/library/LICENSES.md`, `monzer-skill/NOTICE.md` and `monzer-skill/THIRD_PARTY_NOTICES.md`.
