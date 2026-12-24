# 01 Icons and imagery

An icon's size is never picked alone. It comes from three things: **the text beside it, the height of the control holding it, and the job it does.** Decide those first, then read the size from the table.

## Size by context

| Where the icon sits | Control or text | Icon | Rendered stroke |
|---|---|---|---|
| Inside a badge or chip | 12px text, 20–24px high | 12 | 1.5 |
| Table sort arrow | 12–13px header | 12–14 | 1.5 |
| Beside caption or metadata text | 12–13px text | 14 | 1.5 |
| Beside body or label text | 14px text | 16 | 1.5 |
| Beside large body text | 16px text | 18–20 | 1.5–2 |
| Small button | 28–32px high | 14–16 | 1.5–2 |
| Default button or input | 36–40px high | 16–18 | 2 with 500–600 text |
| Large button | 44–48px high | 20 | 2 |
| Icon-only button | 32 / 36 / 40 / 48 box | 16 / 18 / 20 / 24 | 1.5–2 |
| Table row action | 28–32px button in a 40–48px row | 16 | 1.5 |
| Select chevron, disclosure caret | 36–40px control | 16 | 1.5–2 |
| Sidebar item | 32–40px row, 14px label | 18–20 | 1.5–2 |
| Collapsed sidebar rail | 40–48px target | 20–24 | 1.5–2 |
| Mobile bottom tab | 48px+ target, 10–12px label | 24 | 1.5–2 |
| Toast, banner, inline alert | 14px text | 16–20 | 2 |
| Stat card or list tile | 32 / 40 / 48 tile | 16 / 20 / 24 (half the tile) | 1.5–2 |
| Dialog header | 40–48 tile | 20–24 | 2 |
| Empty state | 48–64 tile | 24–32 | 1.5 |
| Marketing feature | 48–56 tile | 24–28 | 1.5–2 |

These are defaults. An existing design system's sizes win, provided it uses them consistently.

## Rules

- **ICO-01** Icon size follows the adjacent text: about 1.15–1.25× the font size. A 14px label takes a 16px icon. [detail]
- **ICO-02** Keep one icon scale for the product, such as 12, 14, 16, 20, 24, 32. A 17px or 22px icon is a mistake unless tokenised.
- **ICO-03** In a tile, the icon is about half the tile. Larger looks cramped, smaller looks lost.
- **ICO-04** Match stroke to text weight: 1.5px beside 400, 2px beside 500–600, 2.5px beside 700.
- **ICO-05** Stroke scales with size. A 24-grid icon with `stroke-width=2` drawn at 16px paints about 1.33px. Use the library's absolute stroke option or adjust the value.
- **ICO-06** One icon library per product. Mixing sets shows in corner radius, stroke ends and optical weight even when nobody can name why.
- **ICO-07** Never use emoji as interface icons. They change per operating system and ignore your colour tokens.
- **ICO-08** Icons use `currentColor`, so hover, disabled and dark mode work without separate files.
- **ICO-09** Icons beside text are the same colour or one step quieter than the text. Decorative icons never outshine the label.
- **ICO-10** Outline is the resting state, filled is the selected state. Never mix the two for decoration.
- **ICO-11** Gap between icon and label: 4px at 12px text, 6px at 13–14px, 8px at 14–16px.
- **ICO-12** Take about 2px off the button padding on the icon side, so the content looks centred.
- **ICO-13** Align optically. Play triangles shift toward their point; arrows, stars and carets often need 1px.
- **ICO-14** Put `flex-shrink: 0` on icons, or a long label will squash them.
- **ICO-15** For multi-line text, align the icon to the first line's centre, not the centre of the block.
- **ICO-16** Reserve the icon slot across a list. If some items lack an icon, their labels must still start on the same edge.
- **ICO-17** Every icon-only button has an accessible name that names the action ("Delete invoice", not "Trash icon") and a tooltip.
- **ICO-18** Icons beside visible text are `aria-hidden="true"`, so the name is not read twice.
- **ICO-19** The hit area is larger than the icon: 24×24 CSS px is the WCAG 2.2 AA floor, 40 on desktop and 44–48 on touch are the targets.
- **ICO-20** Only universally known icons stand alone: search, close, menu, add, edit, delete, settings, back. Everything else gets a visible label.
- **ICO-21** One icon, one meaning across the product. If the gear is Settings, it is never also "Configure columns".
- **ICO-22** One meaning, one icon. Edit is not a pencil here and a square-pen there.
- **ICO-23** Status icons differ in shape, not only colour: check-circle, triangle, octagon, info circle.
- **ICO-24** In RTL, mirror back, forward, chevrons, send, indent and list. Never mirror logos, checkmarks, clocks or media playback.
- **ICO-25** The chevron says what will happen: down opens a menu in place, right goes deeper, up-right-arrow leaves the site.
- **ICO-26** A loading spinner takes the exact box of the icon it replaces, so the button does not change width.
- **ICO-27** Ship SVG, trimmed and with a `viewBox`. Import icons individually so the bundle holds only the ones used.
- **ICO-28** Test at the smallest render size. If 16px turns to mush, choose a simpler glyph.
- **ICO-29** Cap icons per view. If every menu item, heading and card has one, none of them helps scanning.

## Logos, avatars and images

- **ICO-30** Give the logo clear space of at least the height of its main letter, and supply light, dark and monochrome versions.
- **ICO-31** Ship the full app icon set: SVG favicon, 32px ICO fallback, 180px Apple touch, 192 and 512 PWA, and a maskable version with content inside the central 80%.
- **ICO-32** Avatar sizes: 20–24 inline, 32 in rows, 40 in lists, 64–96 on profiles. Fall back to initials, then a neutral glyph, never a broken image.
- **ICO-33** Avatar fallback colour is derived from the user ID, so a person keeps the same colour everywhere.
- **ICO-34** Avatar stacks show 3–5, then "+N", with a ring in the surface colour separating them.
- **ICO-35** Presence dots are 25–30% of the avatar with a 2px ring in the surface colour, plus a text equivalent.
- **ICO-36** People are circles, organisations are rounded squares. Users learn the difference without being told.
- **ICO-37** Every image declares width and height or `aspect-ratio`, so nothing jumps when it loads.
- **ICO-38** Content images get a 1px inner outline of 10% black (10% white in dark mode), so pale photos do not melt into the page.
- **ICO-39** `object-fit: cover` for photos, `contain` for logos and products. Set a focal point when faces could be cropped.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0087 svg-icon-generator · 0059 svg-optimization · 0058 svg-inline · 0051 ios-icon-gen · 0086 macos-app-icon · 0099 raster-logo-svg · 0054 pixelbin-media · 0816 image-optimization · 0363 responsive-images · 0052 make-interfaces-feel-better
