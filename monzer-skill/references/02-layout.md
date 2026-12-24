# 02 Layout, spacing and naming

Contents: layout names · choosing one · region names · spacing · rules

## Layout names

Name the layout before writing any markup. A named pattern carries its known behaviour; "a page with some boxes" does not.

| Name | Shape | Use for | Below 768px |
|---|---|---|---|
| App shell | Sidebar + top bar + content | Any product with 4+ areas | Drawer or bottom tabs |
| Icon rail | 56–72px rail + content | Full-screen tools | Bottom tabs |
| Top-nav shell | Horizontal nav + content | 3–6 areas, few levels | Menu button |
| Index page | Title, toolbar, table, pagination | Browsing records | Cards or priority columns |
| List-detail (master-detail) | List beside open record | Inbox, tickets, chat, leads | List, then push to detail |
| Record page | Header, summary, tabs, side panel | One customer, order, employee | Side panel moves under header |
| Holy grail | Nav + main + aside | Docs, content with context | Stacked, main first |
| Dashboard grid | KPI row, main chart, breakdowns | Monitoring and decisions | One column, KPIs 2-up |
| Bento grid | Mixed-size tiles | Marketing, overviews | One column by importance |
| Kanban board | Status columns of cards | Work moving through stages | One column with stage switcher |
| Calendar / scheduler | Time grid by person or room | Bookings, shifts | Agenda list |
| Timeline / activity feed | Vertical events | History, audit | Same |
| Gantt | Rows by time bars | Projects with dependencies | List with dates |
| Split view | Two equal panes | Compare, editor + preview | Tabs |
| Canvas | Infinite surface + floating tools | Flows, maps, design | View first, limited editing |
| Inspector | Canvas or list + properties panel | Editing a selection | Bottom sheet |
| Wizard / stepper | One step at a time | Rare, ordered, long tasks | Same with compact progress |
| Settings page | Section nav + stacked groups | Preferences | Section list, then push |
| Focus page | Narrow centred column | Login, checkout, one decision | Full width |
| Command palette | Overlay search | Fast jump and actions | Full-screen search |
| Feed | Single reading column | Social, news | Same |
| Z / F pattern page | Alternating or left-weighted | Landing / text-heavy | Stacked |

## Which container for a task

| The task | Container |
|---|---|
| Change one value | Inline edit |
| 1–3 fields, or confirm | Dialog, 400–560px |
| 4–12 fields, keep the list in view | Side sheet, 480–640px |
| More, or needs a shareable link | Full page |
| Extra detail about one item | Popover |
| A label for an icon | Tooltip |
| Mobile choice | Bottom sheet |

## Region and token names

Use the same words in design, code and conversation: `app-shell`, `sidebar`, `topbar`, `page-header`, `toolbar`, `filter-bar`, `content`, `aside`, `inspector`, `bulk-bar`, `footer-actions`, `empty-state`.

Name by **role**, never by looks: `surface-raised` not `white-box`; `text-muted` not `gray-500`; `action-primary` not `blue-button`. Component anatomy: `root`, `header`, `title`, `description`, `body`, `media`, `actions`, `footer`. Variants describe intent: `primary`, `secondary`, `ghost`, `danger`. Z-index is a named scale: `base 0`, `sticky 10`, `dropdown 20`, `overlay 30`, `modal 40`, `toast 50`, `tooltip 60`.

## Spacing scale

`2 4 6 8 12 16 20 24 32 40 48 64 80 96`

| Relationship | Space |
|---|---|
| Icon to its label | 4–8 |
| Label to its input | 4–8 |
| Input to its helper or error | 4–6 |
| Field to field | 16–24 |
| Title to its description | 4–8 |
| Inside a card | 16 dense, 20–24 default |
| Card to card | 16–24 |
| Section to section in an app | 32–48 |
| Section to section in marketing | 80–128 |
| Page gutter | 16 mobile, 24 tablet, 32 desktop |

## Rules

- **LAY-01** Name the layout pattern before coding, and check its small-screen behaviour in the table.
- **LAY-02** Every gap comes from the scale. A 13px or 18px margin needs a reason you can say out loud.
- **LAY-03** Space between groups is at least twice the space inside a group. That ratio is what makes grouping visible. [detail]
- **LAY-04** Separate with space first, then background, then a line. Lines around everything is the look of a cheap system.
- **LAY-05** Few alignment edges. Title, toolbar, table and pagination share the same left edge.
- **LAY-06** Align the text, not the boxes: a ghost button at the edge needs a negative margin so its label sits on the line.
- **LAY-07** Controls in one row share one height. A 36px input beside a 40px button is a visible defect.
- **LAY-08** Control heights: 28 compact, 32 small, 36 default for desktop tools, 40 comfortable, 44–48 touch.
- **LAY-09** Horizontal button padding is roughly twice the vertical.
- **LAY-10** Sidebar 220–280px open, 56–72px collapsed. Remember the choice per user.
- **LAY-11** Top bar 48–64px. Sticky chrome in total stays under about 20% of a laptop's height.
- **LAY-12** Cap reading text at 60–75 characters. Cap forms around 640px. Let tables and boards use the full width.
- **LAY-13** One page has one primary action, placed in the same corner on every page.
- **LAY-14** Page header order: breadcrumb, title with status, short description, actions at the end edge.
- **LAY-15** Toolbar order: search, filters, view options at the start; export and create at the end.
- **LAY-16** Avoid cards inside cards. Use a heading and space for the inner level.
- **LAY-17** Do not put everything in cards. A card means "one object you can act on or move".
- **LAY-18** Cards in a row have equal height, with their actions pinned to the bottom.
- **LAY-19** Only one scrolling area per axis in view. Nested scrollbars trap people.
- **LAY-20** Overlays use `overscroll-behavior: contain`, and the page behind does not scroll.
- **LAY-21** Sticky header needs `scroll-padding-top` of its height, so anchors and focus do not hide beneath it.
- **LAY-22** Use `100dvh`, not `100vh`, for full-height mobile panes.
- **LAY-23** `min-width: 0` on flex children and `minmax(0, 1fr)` on grid tracks holding long text. [detail]
- **LAY-24** Prefer container queries for reusable components. The same card lives in a page and a 320px panel.
- **LAY-25** Break where the content breaks, not at device names.
- **LAY-26** Use logical properties (`margin-inline-start`) so RTL works by setting `dir`.
- **LAY-27** `scrollbar-gutter: stable` where content length changes, so the page does not jump sideways.
- **LAY-28** Show that more exists: let the next item peek 16–32px, or fade the edge.
- **LAY-29** On ultra-wide screens cap or add a column; never stretch one line of text across 2,500px.
- **LAY-30** Density suits the job: compact for operators who live there all day, comfortable for occasional users. Offer the switch on large tables.
- **LAY-31** DOM order equals visual order. Do not reorder with CSS.
- **LAY-32** Never fix the height of a box containing text. Use `min-height`.
- **LAY-33** Dialogs: header and footer fixed, body scrolls, maximum height leaves a margin around it.
- **LAY-34** Mobile action bars respect `env(safe-area-inset-bottom)`, with `viewport-fit=cover` set.
- **LAY-35** Put things where the task leaves the cursor. Actions on a selection appear near the selection.
- **LAY-36** The surface people work on gets the most space. A thin table under a huge banner is upside down.
- **LAY-37** Grid for rows and columns together, flex for one direction, subgrid when card parts must line up across cards.
- **LAY-38** Fluid sizes with `clamp()` for marketing headings; fixed steps in application screens.
- **LAY-39** A list, conversation and details screen shows one pane at a time below about 1024px, with a named Back button. Stacking the panes or squeezing them is not a phone layout.
- **LAY-40** Unknown routes keep the normal header, padding and scroll. A fallback that treats them as the full-screen home strips every new page.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0167 better-layout · 0160 css-grid · 0151 wireframe · 0188 draft-wireframe · 0187 draft-ia · 0376 responsive-design · 0563 site-architecture · 0096 alignment · 0159 breadcrumb-navigation · 0162 heading-hierarchy · 0161 cumulative-layout-shift · 0182 maui-shell-navigation
