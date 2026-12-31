# 04 Components and states

Every interactive part has more states than the mock-up shows. The unseen states are where cheap systems are exposed.

## State matrix

| Element | States to build |
|---|---|
| Any control | rest, hover, focus-visible, pressed, disabled, loading |
| Selectable | the above plus selected, mixed (some children), selected + hover |
| Input | empty, filled, focus, error, disabled, read-only, autofilled |
| Any data view | first load, refreshing, empty (new), empty (filtered), partial, error, no permission, offline, stale |
| Any action | idle, pending, success, failure, undone |
| Any record | draft, active, locked, archived, deleted, changed by someone else |

## Rules

**States**
- **CMP-01** Build every state in the matrix that can occur, and write down why the others cannot.
- **CMP-02** First load uses a skeleton shaped like the real content. Refreshing keeps old data visible with a quiet indicator. [detail]
- **CMP-03** Wait about 200–300ms before showing a loader, then keep it at least 300–500ms, so it never flashes.
- **CMP-04** Over 10 seconds, show progress, let the user leave, and notify them when done.
- **CMP-05** Empty (new) explains the place and gives one action. Empty (filtered) names the filter and offers to clear it. They are different screens. [detail]
- **CMP-06** Partial failure shows what loaded and marks what did not, with its own retry.
- **CMP-07** Error states keep the user's input and offer a way forward.
- **CMP-08** No permission: explain what is restricted and who can grant it, unless revealing the record exists is itself a leak. Then use not-found.

**Buttons**
- **CMP-09** Levels: primary, secondary, ghost, danger, link. One primary per view or dialog.
- **CMP-10** Labels are verb + object: "Send invoice". Never "OK", "Yes" or "Submit".
- **CMP-11** Loading keeps the label and width and blocks a second submit. [detail]
- **CMP-12** Dialog button order is the same everywhere: cancel, then the action at the end edge.
- **CMP-13** Destructive actions sit apart from safe ones and are never the default Enter action.
- **CMP-14** `<a>` navigates, `<button>` acts. Links must open in a new tab with middle-click.
- **CMP-15** More than 3 actions: keep the top 1–2 and move the rest to a menu, with the destructive one last behind a separator.

**Dialogs, sheets and menus**
- **CMP-16** Focus moves in on open, stays in, and returns to the trigger on close. Escape closes. [detail]
- **CMP-17** Closing with unsaved changes asks first. Clicking outside never destroys typed work.
- **CMP-18** Never stack dialogs. Use a page or a step within the same one.
- **CMP-19** The title states the question: "Delete invoice INV-1042?", not "Are you sure?".
- **CMP-20** Menus flip and shift to stay on screen, match at least the trigger's width and cap height with scrolling.
- **CMP-21** Menus support arrows, Home, End, type-ahead, Enter and Escape.
- **CMP-22** Render overlays in the top layer or a portal, so a parent's `overflow: hidden` cannot cut them off.

**Tooltips, toasts and banners**
- **CMP-23** Tooltip opens after 300–700ms, then instantly for neighbours. It opens on keyboard focus too and never holds essential information.
- **CMP-24** Toasts confirm; they last 4–6 seconds, pause on hover, and stay when they hold an error or an action people need. [detail]
- **CMP-25** Show at most 3 toasts, in one fixed corner, clear of primary actions.
- **CMP-26** Choose by scope: field error inline, form error at the top, page problem as a banner, system-wide notice above the app.
- **CMP-27** Do not toast what the screen already shows.

**Tabs, badges, chips and others**
- **CMP-28** Tabs switch views of one object, keep their state in the URL and show counts when useful. Six or more: use a side list.
- **CMP-29** Segmented control for 2–5 exclusive options; select for 6–15; searchable combobox above that.
- **CMP-30** Toggle applies immediately. Checkbox waits for Save. Never mix them in one form.
- **CMP-31** Badge counts cap at 99+, disappear at zero and never shift the layout.
- **CMP-32** Status badge = dot or icon + word, quiet background, one map for the whole product.
- **CMP-33** Removable chips have a separate remove target with its own name: "Remove filter: Paid".
- **CMP-34** Accordion headers are buttons with `aria-expanded`. Never hide the main content in one.
- **CMP-35** Copy buttons change to a check for about 2 seconds and announce "Copied".
- **CMP-36** Drag and drop has a visible handle, a placeholder, edge auto-scroll, Escape to cancel, and a button or menu alternative.
- **CMP-37** Stepper shows done, current and upcoming, lets people go back without loss, and saves progress.
- **CMP-38** Whole-card links keep inner buttons separately clickable and text selectable.
- **CMP-39** The same component comes from one source file. Two hand-made buttons is a finding.
- **CMP-40** Tooltips come in two kinds. One that names a familiar control waits about half a second; one that carries extra data (exact date, cut-off name) opens almost at once.
- **CMP-41** Three locked states, shown differently: *no permission* (who can grant it), *not in your plan* (what unlocks it), *read-only now* (why, and until when). Never one grey control for all three.
- **CMP-42** Order of checks on screen: loading, failed, not allowed, not found, empty, content. Showing "nothing here" while loading or after an error is a lie.
- **CMP-43** Each row has its own pending state. Saving one must not freeze or spin the others.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0485 product-ui-taste · 0220 interaction-design · 0231 microinteractions · 0211 modal-accessibility · 0208 accessible-tooltips · 0209 aria-dialog-name · 0405 accessible-notifications · 0628 web-component-design · 0217 hig-components-dialogs · 0250 design-tooltips
