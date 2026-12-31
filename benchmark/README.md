# Does monzer-skill make Claude's work better?

Measured on 24 December 2026. The same tasks were given to fresh Claude agents with and without the skill. Judges scored the results without knowing which was which.

## Result on six tasks the skill had never seen (round 2)

Average blind score out of 40, two judges per task:

| | No skill | Version 1 | **Version 2** |
|---|---|---|---|
| 4 page tasks | 31.1 | 32.2 | **34.4** |
| 2 code tasks | **34.5** | 30.5 | 33.5 |
| All 6 | 32.2 | 31.7 | **34.1** |

- Version 2 beat version 1 on 10 of 12 score sheets, with 1 tie.
- Version 2 beat no skill on 7 of 12: 6 of 8 for pages, 1 of 4 for code. Its losses on pages were both the clinic reception screen.
- Browser checks (accessibility, phone layout, keyboard, errors) on the four pages: no skill 42 of 48, version 1 46, version 2 46.

## Round 3: version 3, with `detail/` and `kit/` (25 December 2026)

Six more new tasks, with the tests written and locked before any build. Average blind score out of 40, two judges per task:

| | No skill | Version 2 | Version 3 |
|---|---|---|---|
| 3 page tasks | not run | 32.0 | **33.2** |
| 3 code tasks | 30.2 | **30.5** | 29.3 |
| All 6 | | 31.2 | 31.2 |

- **A tie overall.** Version 3 won 4 of 6 score sheets on pages and 2 of 6 on code.
- On code neither version clearly beats plain Claude, and all nine solutions passed every hidden test (88 of 88 for each version).
- Browser checks on the pages: version 2 35 of 36, version 3 34 of 36.
- Runs with the skill used about 20% more tokens on code.
- Afterwards three things were changed and not tested again: currency decimals and `sep=` rows in `kit/`, and rule LOG-58 (a simulated send must say so).

Scores cannot be compared between rounds, since the tasks differ.

## What round 1 showed

Ten tasks, version 1. Automated code tests: 119 of 119 with and without the skill. Blind scores: code 32.4 with the skill and 32.5 without; pages 31.4 with, 32.8 without. The judges' complaint was overbuilding: restraint on pages was 6.7 out of 10 with the skill and 8.3 without. Another popular skill, `impeccable` 4.13.20, scored 32.3 on the same pages, run without its launcher scripts. Version 2 was written from these findings, then tested on new tasks.

## Limits

- Six tasks per round (ten in round 1) and one run of each: enough to show a direction, not to prove a number.
- The judges were Claude, not people. Judges and builders may share the same blind spots.
- Five rules (API-15, API-16, UX-25, UX-26, UX-27) were added after round 2 and have not been tested.
- Runs with the skill used more tokens, in round 1 about 24% more on code tasks.
- Nobody has yet measured it on a real customer system.

## Files

`tasks/` the exact prompts (t = round 1; u, v = round 2; w, x = round 3) · `RUBRIC.md` what the judges were told · `checks/` automated tests (`ui.cjs` needs Playwright, and `AXE` set to the path of `axe.min.js`) · `scores/blind-scores.tsv` every score · `outputs/` every result, to open and judge yourself. Everything in the outputs is invented sample data, and the labour-law code is not legal advice.
