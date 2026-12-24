# 03 Typography, colour and surfaces

Contents: type scale · type rules · colour roles · colour rules · surfaces · avoiding the generated look

## Type scale for product interfaces

| Role | Size | Line height | Weight | Tracking |
|---|---|---|---|---|
| Display | 36 | 1.1 | 600–700 | -0.02em |
| Page title | 24 | 1.25 | 600 | -0.01em |
| Section title | 18 | 1.35 | 600 | 0 |
| Card title | 16 | 1.4 | 600 | 0 |
| Body, reading | 16 | 1.5–1.6 | 400 | 0 |
| Body, interface | 14 | 1.45 | 400–500 | 0 |
| Label | 13–14 | 1.4 | 500 | 0 |
| Caption | 12–13 | 1.4 | 400 | 0 |
| Overline | 11–12 | 1.3 | 600 | 0.05em, uppercase |

## Typography rules

- **TYP-01** At most 5–7 sizes and 3 weights in a product. Hierarchy comes from contrast between steps, not from more steps.
- **TYP-02** Change one or two of size, weight and colour to mark a level, never all three.
- **TYP-03** Size, line height and weight travel together as one named role token.
- **TYP-04** Unitless line height. Sizes in `rem`, so the reader's browser setting still works.
- **TYP-05** Line height falls as size rises. Text that wraps to 3+ lines needs at least 1.4.
- **TYP-06** Nothing below 12px, except optional 11px overlines and mobile tab labels.
- **TYP-07** Weight 400 or more below 18px. Thin small text fails real screens.
- **TYP-08** `font-variant-numeric: tabular-nums` on tables, prices, timers, counters and anything that updates.
- **TYP-09** `text-wrap: balance` on headings, `pretty` on paragraphs. No single word alone on a last line.
- **TYP-10** Real punctuation: curly quotes, `…`, en dash in ranges, `×` in dimensions, a true minus sign.
- **TYP-11** Non-breaking space between number and unit, and between currency code and amount.
- **TYP-12** Truncate with a way back: tooltip reachable by keyboard, expand, or a detail page.
- **TYP-13** Truncate IDs, file names and wallet-style strings in the middle; both ends carry meaning.
- **TYP-14** Uppercase only for short labels, via CSS, with tracking. Never uppercase Arabic (it has no case) and never letter-space it, since tracking breaks joined letters.
- **TYP-15** For Arabic, load a font drawn for it (for example IBM Plex Sans Arabic, Noto Sans Arabic, Cairo) and allow 1.6–1.8 line height.
- **TYP-16** Inputs are 16px on touch devices, or iOS zooms the page.
- **TYP-17** Load only the weights used, as WOFF2 with `font-display: swap` and a size-adjusted fallback to prevent jumping.
- **TYP-18** Monospace for IDs, codes, keys and logs; nowhere else.
- **TYP-19** Left-align (start-align) text of more than two lines. Centre only short headings and empty states.
- **TYP-20** Labels are quieter than values. In "Status: Paid", "Paid" is what people came for.
- **TYP-21** Neighbouring sizes in a hierarchy differ by about 20–25%. 14, 15 and 16 side by side look like a mistake.
- **TYP-22** Centre short text only. Body text over two lines aligns to the start, and is not justified on screens.

## Colour roles

Build two layers: **primitives** (`neutral-200`, `blue-600`) and **semantic roles** pointing at them. Components use roles only.

`bg` `surface` `surface-raised` `surface-sunken` `overlay` · `text` `text-muted` `text-subtle` `text-on-accent` · `border` `border-strong` `ring` · `accent` `accent-hover` `accent-subtle` · `success` `warning` `danger` `info`, each with solid, subtle background, text and border.

## Colour rules

- **COL-01** About 90% neutral, and accent only where action or selection happens. Colour everywhere means attention nowhere.
- **COL-02** One accent hue. Add another only when two things must be told apart instantly.
- **COL-03** Contrast: 4.5:1 text, 3:1 for large text (24px, or 18.66px bold), control boundaries, icons that carry meaning and focus rings. Measure it; do not estimate. [detail]
- **COL-04** Measure against the background actually behind it, including tints, hover and selected rows.
- **COL-05** Colour never carries meaning alone. Add an icon, label or shape.
- **COL-06** Red is for danger and error only. A red brand needs a distinct treatment for destructive actions.
- **COL-07** Status colour map is fixed for the whole product. "Pending" is not amber here and blue there.
- **COL-08** Neutrals lean slightly toward the brand hue. Pure grey beside a colour looks dirty.
- **COL-09** Avoid pure black text on pure white for long reading; near-black is calmer.
- **COL-10** Dark mode is designed, not inverted: surfaces get lighter as they rise, accents lose some saturation, shadows give way to borders.
- **COL-11** Dark background around `#0E1116`–`#18181B` rather than pure black, unless saving OLED power is the point.
- **COL-12** Offer light, dark and system. Apply it before first paint so there is no flash, and set `color-scheme`.
- **COL-13** Switch themes without every element animating: disable transitions for that frame.
- **COL-14** Charts use their own palette, safe for colour-blind readers, in a fixed order.
- **COL-15** Hover and pressed are derived steps (one and two steps darker, or lighter in dark mode), not new colours.
- **COL-16** Disabled is quieter but still readable. Say why it is disabled when it is not obvious.
- **COL-17** No raw hex in components. If a role is missing, add the role.
- **COL-18** Measure text contrast on every page in both themes with a script, not by eye. Hard-coded `#fff`, `bg-white` and dark hex text are what break dark mode; element-level global CSS and undefined utility classes fail just as quietly.

## Surfaces

- **SUR-01** Outer radius = inner radius + padding. A 12px card with 8px padding holds 4px corners.
- **SUR-02** Radius scale by size: 4 checkbox and badge, 6–8 button and input, 10–12 card, 16 dialog, full for pills. Use one personality for the product.
- **SUR-03** Shadows show height, borders show structure. Do not put heavy versions of both on one box.
- **SUR-04** Build shadows from 2–3 soft transparent layers with one light direction. A single dark blur looks dated.
- **SUR-05** Elevation has a fixed order: page, card, sticky, dropdown, dialog, toast.
- **SUR-06** Borders are 1px and low contrast, except inputs, whose edge needs 3:1 if nothing else marks them.
- **SUR-07** Avoid double borders where a table meets its card.
- **SUR-08** Dialog scrim 40–60% black. Lighter fails to separate, heavier feels like an outage.
- **SUR-09** Blur and glass effects only on small floating chrome, with a solid fallback.

## Avoiding the generated look

These are signs that nobody decided anything. Replace each with a choice drawn from the product.

- **SLOP-01** Purple-to-blue gradients, glowing blobs and gradient headlines used by default.
- **SLOP-02** Three identical feature cards with an icon on top.
- **SLOP-03** The same large radius on everything.
- **SLOP-04** Emoji or sparkles as decoration.
- **SLOP-05** A coloured stripe on the side of every card.
- **SLOP-06** Vague copy: "Unlock the power of", "Seamless", "Elevate", "Supercharge".
- **SLOP-07** Invented numbers, testimonials, customer logos or charts. Use real data or clearly marked samples.
- **SLOP-08** An oversized welcome banner on a tool used daily. Show today's work instead.
- **SLOP-09** Tiny grey text on grey, called minimalism.
- **SLOP-10** Fade-up animation on every section.
- **SLOP-11** Buttons, tabs or menu items that do nothing. Wire it, or remove it.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0019 design-tokens · 0011 design-system-patterns · 0018 design-system-builder · 0024 color-palette-generator · 0037 tailwind-theme-builder · 0041 theming-components · 0304 better-typography · 0325 web-typography · 0301 font-loading · 0342 font-pairing-suggester · 0333 hierarchy-typographic · 0093 shadow-techniques · 0609 design-taste-frontend · 0388 unslop-anything
