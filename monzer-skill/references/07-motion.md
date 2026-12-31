# 07 Motion and interaction feel

Motion has three jobs: show where something came from, confirm an action, or hold attention during a wait. If it does none, remove it.

## Timing

| Event | Duration | Easing |
|---|---|---|
| Hover, focus, colour | 100–150ms | ease-out |
| Press | 100–150ms, scale 0.96–0.98 | ease-out |
| Tooltip, menu | 120–180ms in, 80–120 out | ease-out |
| Dialog | 180–250ms in, 120–180 out | `cubic-bezier(0.2, 0, 0, 1)` |
| Sheet, drawer | 250–350ms in, 200–250 out | same |
| List reorder | 200–300ms | same |
| Page change | 0–250ms | same |
| Celebration | up to 800ms, rare | spring |

## Rules

- **MOT-01** The more often it happens, the less it moves. Keyboard actions, tabs and table hovers are instant.
- **MOT-02** Interface motion stays under 300ms, except large sheets.
- **MOT-03** Leaving is faster and smaller than arriving.
- **MOT-04** Animate `transform` and `opacity`. Animating `width`, `height`, `top` or `margin` causes stutter.
- **MOT-05** Never `transition: all`. Name the properties.
- **MOT-06** Transitions for states, because they reverse midway. Keyframes for one-time sequences.
- **MOT-07** Menus grow from their trigger (`transform-origin`). Dialogs start at scale 0.96–0.98, never 0.
- **MOT-08** `prefers-reduced-motion`: replace movement with a short fade, and stop autoplay and parallax.
- **MOT-09** Motion is never the only sign that something changed.
- **MOT-10** No animation on first render of ordinary state.
- **MOT-11** Stagger only rare entrances, 30–100ms apart, under 400ms total.
- **MOT-12** Hover effects inside `@media (hover: hover)`, so touch does not leave them stuck.
- **MOT-13** Motion and duration values are tokens, like colour.
- **MOT-14** Never make people wait for an animation before they can act.
- **MOT-15** Before removing an animation, check what waits for it: elements that start invisible, and unmounting that depends on its end event.

## Response and feel

- **INT-01** Acknowledge every press within 100ms, even when the result takes longer.
- **INT-02** Optimistic updates for safe, reversible actions, with rollback and a message on failure. Never for payments or irreversible steps. [detail]
- **INT-03** Prefer undo over confirmation for reversible actions. Confirm only what cannot be undone, affects others or is large.
- **INT-04** Type-to-confirm for losing an account, workspace or production data.
- **INT-05** `Cmd/Ctrl+K` search and commands in any product with 10+ destinations.
- **INT-06** Shortcuts for daily actions, shown in menus and tooltips, listed under `?`, silent while typing in a field.
- **INT-07** Back returns to the same scroll position, filters and open tab.
- **INT-08** Prefetch likely next pages on hover or when visible, with care for data cost.
- **INT-09** Double-click never does something single-click did not hint at.
- **INT-10** Cursor tells the truth: pointer on actions as the product chooses, `text` on text, `grab` on handles, `not-allowed` on disabled.
- **INT-11** Text people need stays selectable: IDs, emails, errors, amounts.
- **INT-12** Swipes always have a visible alternative, and do not fight the system's back gesture.
- **INT-13** Several people editing? Show who is there and what changed.
- **INT-14** Offline: say so, keep what was typed, sync afterwards and report conflicts.
- **INT-15** Sound and vibration are off or rare, and always optional.
- **INT-16** Slips and mistakes need different help. A slip (wrong click by an expert) needs undo and distance between buttons. A mistake (wrong idea) needs clearer wording and a preview.
- **INT-17** Confirm the unusual, not the routine: a new outside recipient, an amount ten times the normal, a date in another year.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0252 motion-foundations · 0253 motion-patterns · 0266 animation-vocabulary · 0267 find-animation-opportunities · 0269 remove-animations · 0268 improve-animations · 0264 reduced-motion · 0265 view-transitions · 0282 framer-motion · 0258 gsap-core · 0263 animation-performance · 0212 gestures
