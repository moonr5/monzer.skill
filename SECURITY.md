# Security

## Report a problem

Please do not describe a security problem in a public issue.

Use **Report a vulnerability** on the repository's [Security page](https://github.com/moonr5/monzer.skill/security). If the button is not there, open an issue that says only "I have a security report", without details, and you will be told where to send it.

Useful to include: which file, what happens, how to repeat it, and the version (commit).

## What counts

- A script that changes, sends or runs something it says it does not
- A report that shows a secret in full
- A way for text inside a scanned project to make the tools run code
- Harmful content in a bundled skill under `skills/` or `monzer-skill/library/`

A security hole that the scanner missed in your own app is a normal issue: use the "Wrong or missed finding" form, with invented code.

The folders in `tests/fixtures/` are **insecure on purpose**, except `clinic-after`. Do not deploy them.

## Before you use it

- `quality.py map` and `audit` only read. `quality.py run --yes` executes the project's own code and is not a sandbox. Do not use it on code you do not trust.
- The 1,000 collected skills come from other people. They were screened by a program, not reviewed one by one.
- Only the latest version on `main` is maintained.
