# 15 Verification

"Done" means seen working. Reading your own code is not seeing.

## Rules

- **QA-01** Run the thing. Open the page, call the endpoint, complete the main task as a user.
- **QA-02** Screenshot at 375 and 1440 wide, light and dark if both exist, and look at the picture for faults.
- **QA-03** Use hard but believable data: long names, one-letter names, missing photo, Arabic, exactly 1 item, 0 items, 1,000 items, a very large amount, a negative amount.
- **QA-04** Force each state: slow, failed, empty, forbidden, offline.
- **QA-05** Console and server log are free of errors and warnings you introduced.
- **QA-06** Tab through it. Escape, Enter, focus return.
- **QA-07** Press the main button twice quickly. Refresh midway. Press Back.
- **QA-08** Test rules as well as clicks: a wrong role, another tenant's ID, a refused state change.
- **QA-09** Cover money, permissions, dates and state changes with automated tests.
- **QA-10** For a bug, write the failing test first, find the cause, then look for the same mistake elsewhere.
- **QA-11** Run the project's own tests, types, lint and build. Never weaken a test to make it pass.
- **QA-12** Search what you wrote for `TODO`, placeholder text, dead links, empty handlers and `console.log`.
- **QA-13** Compare with the original request line by line. Then with any reference image, region by region.
- **QA-14** Report what was not verified, plainly. Never claim a check that was not run.
- **QA-15** Judge tests by whether they would fail if the code were wrong. High coverage with weak assertions proves nothing.
- **QA-16** Emulators miss real touch, keyboards and Safari behaviour. Say so if no real device was used.
- **QA-17** Record the project's test, type, lint and build results *before* changing anything, so old failures are not blamed on you or hidden by you.
- **QA-18** Check that a file does not already exist before creating it, and read `git status` at the end: a "modified" you expected to be "new" means you overwrote someone's work.
- **QA-19** When a check fails, find out whether the product or the check is wrong before changing either.
- **QA-20** When comparing before and after, capture the "before" first. It cannot be recovered later.
- **QA-21** Check printed and PDF output by turning every page into an image and looking. Extracted text hides split tables and near-empty pages.
- **QA-22** After success: refresh, press Back, and double-click the button. The result stays right, and Back is not trapped.
- **QA-23** Point at each control and block of text and name who would miss it. Delete those with no answer.

## Reviewing against a reference image

Look at one layer at a time, and write down measured or estimated values for each:
1. **Structure** — layout name, regions, proportions, columns.
2. **Rhythm** — gutter, gaps, row and control heights, density.
3. **Type** — number of sizes, weights, colours of text; what is loudest.
4. **Icons** — size against text and container, stroke, style, colour, tile or bare.
5. **Surface** — radius, border, shadow, background steps.
6. **Colour** — neutrals, accent, where the accent appears and where it does not.
7. **States and logic visible** — selected, badges, counts, filters, what each implies about the data.
8. **What it does not show** — loading, empty, error, mobile. Design those to match.

Take the decisions, not the brand. Do not copy another company's logo, text, artwork or exact design.

## Severity

**Blocker**: cannot finish the task, loses data, leaks data or misleads. **Major**: slows, confuses or excludes people. **Minor**: polish. Fix in that order. Polish never hides a blocker.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0892 visual-qa · 0859 browser-qa · 0862 webapp-testing · 0855 test-driven-development · 0854 systematic-debugging · 0872 test-value · 0885 integration-testing · 0886 mutation-testing · 0884 cross-browser-testing · 0427 accessibility-audit · 0868 code-review-and-quality · 0450 browser-audit
