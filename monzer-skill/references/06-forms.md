# 06 Forms and input

## Field rules by type

| Field | Details |
|---|---|
| Email | `type=email`, trim, no confirm field, typo hint, `autocomplete=email` |
| Password | Show/hide, allow paste and managers, 8+ characters minimum (15+ if it is the only factor), check against leaked lists, no forced symbols or expiry |
| One-time code | One input, `inputmode=numeric`, `autocomplete=one-time-code`, paste fills it, resend with countdown |
| Phone | Country picker, accept any spacing, store E.164 |
| Money | `inputmode=decimal`, currency shown, format on blur, store minor units or decimal, never float |
| Quantity | Min, max and step from real stock or rules, typing as well as +/- |
| Date | Typing and picker, format shown, impossible dates unavailable, birthdays without month-by-month clicking |
| Date range | Presets first: today, last 7 days, this month |
| Address | Country first, since it changes the rest; one postcode rule per country |
| Name | One field unless split is needed; allow single names, accents, hyphens, any script |
| Long text | Grows with content, counter near the limit, autosave |
| File | Click, drop and paste; show types and size limit before; progress, cancel, retry per file |
| Select | Radios up to 5, select to 15, searchable above, "create new" inline when allowed |
| Search | Debounce 200–300ms, cancel old requests, clear button, recent searches |

## Rules

- **FRM-01** Remove fields first. Each one must have a named use, or be derived or asked later.
- **FRM-02** Visible label above every field. A placeholder is an example, never the label.
- **FRM-03** One column. Pair only fields that are one thought, such as city and postcode.
- **FRM-04** Field width hints at the answer. A postcode field is not 600px wide.
- **FRM-05** Mark the minority: "(optional)" if most are required, or the reverse. Be consistent.
- **FRM-06** Order from easy to sensitive, and group with headings once past about 7 fields.
- **FRM-07** Good defaults: last used, most common, today, the user's country. Never pre-tick consent.
- **FRM-08** Validate on blur after the first entry, and re-check on each keystroke only once an error is showing. [detail]
- **FRM-09** Do not disable Submit to signal errors. Let them press it, then move focus to the first problem.
- **FRM-10** Error text sits under the field, says how to fix it, and links with `aria-describedby` and `aria-invalid`.
- **FRM-11** Long forms also list errors at the top, each linking to its field.
- **FRM-12** Never clear input after an error, including on server failure.
- **FRM-13** Map server errors to their field. "Email already registered" belongs at the email, with a sign-in link, unless account privacy requires a neutral reply.
- **FRM-14** The same rules run on client and server, from one schema where possible. The server decides.
- **FRM-15** Accept messy input and clean it: spaces, dashes, Arabic-Indic digits (٠١٢٣) and full-width characters. [detail]
- **FRM-16** Enter submits a single-line form, Ctrl/Cmd+Enter submits from a text area.
- **FRM-17** Guard unsaved work on navigation, close and session expiry. Restore drafts. [detail]
- **FRM-18** Choose one saving model per screen: autosave with visible status, or explicit Save with a dirty indicator.
- **FRM-19** Long edit pages keep a sticky save bar that appears when something changed.
- **FRM-20** Submitting twice creates one record (see LOG-09).
- **FRM-21** After success, say what happened and what is next, and offer "Add another" where it is common.
- **FRM-22** Show dependent fields only when relevant. Hidden fields are neither validated nor submitted.
- **FRM-23** Multi-step: named steps, free movement back, saved progress, a review step before anything irreversible.
- **FRM-24** Correct `autocomplete`, `inputmode`, `enterkeyhint` and `autocapitalize` on every field. [detail]
- **FRM-25** Read-only looks like text, not like a broken input.
- **FRM-26** Explain sensitive questions beside the field: "Used only for payroll".
- **FRM-27** Autofocus the first field only on focused pages, on desktop.
- **FRM-28** Help text is visible before the mistake. Password rules do not appear only after failure.
- **FRM-29** Importing? Provide a template, column mapping, a preview with row errors, and a downloadable error file.
- **FRM-30** Stop bots without punishing people: hidden trap field, too-fast submission, rate limits; show a challenge only when risk is high.
- **FRM-31** Ask for each thing at the moment it is needed. Registration asks only what opens the account.
- **FRM-32** Long codes and account numbers are shown in even groups (3-3-4), and accept pasting with or without the spaces.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0488 form-strategy · 0489 building-forms · 0498 forms-specialist · 0452 form-validation · 0461 form-cro · 0479 chunking-form-grouping · 0480 errors · 0458 file-uploads · 0460 zod-validation-expert · 0459 signup-flow-cro · 0473 ecommerce-checkout-optimization · 0470 autocomplete-engine · 0453 session-timeout-recovery
