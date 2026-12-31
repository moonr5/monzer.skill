# Contributing

Corrections, false alarms and missing checks are the most useful contributions.

## Change something

1. Fork the repository and make a branch.
2. Edit inside `monzer-skill/`. Do not edit `monzer.skill` by hand: it is built from that folder.
3. Rebuild the package:

```bash
python3 build.py
```

4. Run the tests. They need Python 3.10 or newer, and Node 22. The browser tests are skipped if Playwright is missing.

```bash
python3 -m unittest discover -s tests
```

5. Open a pull request that says what was wrong and how you checked the change.

## Where things go

| To change | Edit |
|---|---|
| How Claude works | `SKILL.md`. Keep it short: it is read every time |
| A design or logic rule | The module in `references/`, with the next free ID |
| Improving existing apps | `references/18` to `20` |
| A scanner rule | One line in `scripts/engine/rules.py`, its detection in `scan.py`, and a test |
| A front-end detail check | `scripts/audit_ui.py` |

## What makes a change good

- **A scanner rule comes with two examples:** code it must report, and similar safe code it must leave alone.
- **A rule says what to do, and how to see that it is done.** "Make it clean" is not a rule.
- **Less is better.** In our tests, adding too much was the skill's biggest weakness.
- **Claims need evidence.** Do not write that something was tested if it was not.
- **Other people's work** needs a licence that allows it, and a line in `THIRD_PARTY_NOTICES.md`. A public repository without a licence may not be copied.

What you contribute is published under the MIT licence.

Never include real keys, passwords or personal data, even in examples.
