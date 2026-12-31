# Third-party notices

What this skill takes from other people's work. Details of the rules, the collected checks and the 1,000-skill library are in [NOTICE.md](NOTICE.md), [library/LICENSES.md](library/LICENSES.md) and [rules/LICENSES.md](rules/LICENSES.md).

## The quality engine

`scripts/quality.py`, `scripts/engine/`, `scripts/browser_check.mjs`, `references/18` to `20` and `templates/` were written for this skill. **No code or text was copied from the repositories below.** They were read on 30 and 31 December 2026 to find ideas worth having. Where an idea came from one of them, it is named.

| Repository and version read | Author | Licence found | Used |
|---|---|---|---|
| nicohodt/claude-code-ui-ux-skill `54780ca` | Nicolay Hodt; Next Level Builder | MIT | Nothing new. Its main part is already library entry 0101 |
| mae616/design-skills `79e3398` | mae616 | MIT | Nothing |
| namanmehta96/ultra-frontend-skill `7300430` | namanmehta96 | MIT | Nothing. Its scanner overlaps `audit_ui.py` |
| tyfarrago-hub/taste `acbb3e9` | Ty Farrago | MIT | Idea: repairs grouped by priority |
| richhemsley3/claude-design-skills `1185d0d` | richhemsley3 | MIT | Nothing. Tied to its own design tokens |
| overseek944/frontend-ui-ux-skill `fa25478` | Manav Patel | MIT | Nothing |
| agenticluke/frontend-design-direction-plus `6422c31` | agenticluke; upstream affaan-m/ECC | MIT | Nothing |
| jojojobring/claude-skills `ff69789` | jojojobring | None found, so not copyable | Ideas: confidence levels; comparing what the front end calls with what the server offers |
| wanderer-aditya/Claude-code_SKILLS `adb87a3` | wanderer-aditya | None found, so not copyable | Nothing |
| edwinluther-t/Artificium-Claude-Skills `df56305` | Edwin Luther | MIT | Ideas: readiness from local evidence; a browser check that changes nothing; "inconclusive" is not a pass |
| ComposioHQ/awesome-claude-skills `be2a406` | Composio | README says Apache-2.0; no licence file at the root | Nothing. Mostly connectors to its own service |
| Breklin/awesome-claude-skills `9056613` | VoltAgent | MIT | Nothing. A list of links |
| anthropics/skills `719bc4d` | Anthropic | Differs by skill | Nothing new. Those that may be copied are already in the library |

## Used at run time, not included

| Tool | Licence | When |
|---|---|---|
| Playwright | Apache-2.0 | `browser_check.mjs`, if the user has it |
| axe-core | MPL-2.0 | `browser_check.mjs`, if the user has it |

Python and Node parts otherwise use only their standard libraries.

## Standards referred to

OWASP Top 10, API Security Top 10, Top 10 for LLM Applications, ASVS, and WCAG 2.2 are named as references. Their text is not reproduced here.
