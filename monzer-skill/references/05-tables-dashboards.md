# 05 Tables, lists, charts and dashboards

Most business software is a table with rules around it. Treat it as the main product surface.

## Column rules by data type

| Type | Align | Format |
|---|---|---|
| Text, name | start | Truncate with a way back |
| Number, money | end | Tabular figures, same decimals, currency in header or cell, not both |
| Percent | end | One precision per column |
| Date | start | One format; relative ("2h ago") with the exact value in a tooltip |
| Status | start | Badge, fixed map |
| ID, code | start | Monospace, copyable |
| Yes/no | start or centre | Word or icon with a name, never colour alone |
| Actions | end | Icon buttons or a menu |
| Empty value | same as column | "—", never blank, "null" or 0 |

## Table rules

- **TAB-01** Row height 32–36 compact, 40–48 default, 56–64 with two lines.
- **TAB-02** Headers align with their data, are quieter than it, and stick while scrolling.
- **TAB-03** Freeze the first identifying column when scrolling sideways, with an edge shadow showing there is more.
- **TAB-04** The first column identifies the record and links to it. Never use a database ID as the identity.
- **TAB-05** Default to 5–8 columns in decision order. Offer the rest in a column picker.
- **TAB-06** Light row dividers or space. Not a full grid, and not heavy stripes plus hover plus lines.
- **TAB-07** Sorting: show direction, expose `aria-sort`, cycle ascending, descending, default, and always add a unique tie-breaker so pages never repeat rows. [detail]
- **TAB-08** Sort by the real value. Dates as dates, "10" after "9", empties last, status by workflow order.
- **TAB-09** Search, filters, sort, page and tab live in the URL. Refresh, Back and shared links restore the view.
- **TAB-10** Active filters show as removable chips, with "Clear all" and the number of results.
- **TAB-11** Changing a filter returns to page 1. Deleting the last row of a page goes back one page.
- **TAB-12** Show "1–25 of 1,284" and a page-size choice that is remembered.
- **TAB-13** Page numbers for records people return to; load-more for feeds; avoid infinite scroll where there is a footer or a need to find things again.
- **TAB-14** Page on the server above a few hundred rows; virtualise when hundreds are on screen.
- **TAB-15** Selecting rows opens a bulk bar: count, actions, clear. "Select all" states page or all results.
- **TAB-16** Selection survives paging and sorting, and is cleared or explained when a filter changes.
- **TAB-17** Bulk actions report per-row results: "47 sent, 3 failed", with the failures listed and retryable.
- **TAB-18** Row click opens the record. Checkboxes, links and menus inside the row do not trigger it. [detail]
- **TAB-19** Row actions are reachable by keyboard and on touch, not only on hover.
- **TAB-20** Inline edit: Enter saves, Escape cancels, Tab moves on, failure restores the value and says why.
- **TAB-21** Totals say what they cover: this page, or all filtered rows. Compute them on the server.
- **TAB-22** Saved views store filters, columns and sort, privately or shared.
- **TAB-23** Export respects filters, sort and permissions, uses readable headers, runs in the background when large, and escapes cells starting with `= + - @` against formula injection.
- **TAB-24** Live updates do not move rows under the cursor. Show "5 new" and let the user load them.
- **TAB-25** On phones, use cards with the 3–4 fields that matter, or a horizontal scroll with a frozen first column. [detail]
- **TAB-26** Use real `<table>`, `<th scope>` and a caption or label.
- **TAB-27** Loading more keeps headers and column widths steady.
- **TAB-28** Rows keep one height even when some have no action button, badge or avatar.
- **TAB-29** The sort arrow never pushes a header off its column. On end-aligned columns put it before the label.

## Dashboard rules

- **DSH-01** Write the 3–5 questions the dashboard answers. Delete each panel that answers none.
- **DSH-02** Order: is it fine, what changed, why, what to do. KPIs, then trend, then breakdown, then list of items needing action.
- **DSH-03** 3–5 KPIs. Each has a label, value, unit, comparison, period and a link to the records behind it. [detail]
- **DSH-04** Up is not always good. Colour the change by whether it helps: rising refunds are red.
- **DSH-05** No percentage change from zero. Say "New" or show the absolute change.
- **DSH-06** One date range control for the page, always visible, with its time zone. Compare like with like: a part-month against the same part.
- **DSH-07** Show when data was last updated, and mark incomplete periods.
- **DSH-08** Every number is defined once in code. The dashboard, report and export must agree.
- **DSH-09** Each number drills down to a list whose count matches it.
- **DSH-10** Panels load and fail independently.
- **DSH-11** Tailor by role: an owner sees money, an operator sees today's queue.
- **DSH-12** Include a "needs attention" list. It turns looking into doing.
- **DSH-13** Every figure has a written definition: what is counted, over what period, from which source, and what is left out. Two screens showing the same name show the same number.
- **DSH-14** A headline measures what it names. Failed is not late, and late is not behind plan. If the next hour looks fine but the day does not, say so.
- **DSH-15** A cause shown for a problem has a time and expires. "Van broke down" after the van is moving again is false.
- **DSH-16** A screen left open overnight rolls over to the new day by itself.

## Chart rules

- **CHT-01** Pick by question: trend → line, comparison → bar, part of whole → stacked bar (donut only for 2–5 parts), distribution → histogram, relationship → scatter, stages → funnel.
- **CHT-02** Bars start at zero. Lines may not, if labelled.
- **CHT-03** Avoid 3D, and two y-axes unless there is no other way.
- **CHT-04** Label directly instead of a legend when there are up to 4 series.
- **CHT-05** Sort bars by value unless the category has its own order. Group the tail as "Other".
- **CHT-06** Faint gridlines, 4–6 ticks, short numbers (1.2k), units shown.
- **CHT-07** Tooltip shows exact value, date and all series, and works by keyboard or touch.
- **CHT-08** Distinguish zero from missing. A gap is a gap.
- **CHT-09** Give a text summary or data table equivalent.
- **CHT-10** A series keeps its colour when others are filtered out.
- **CHT-11** Colour the one or two series that carry the message and mute the rest.
- **CHT-12** Missing data looks missing: a gap or dashed line, never zero and never joined silently.
- **CHT-13** Circles and bubbles scale by area, so the radius uses the square root of the value.
- **CHT-14** Mark the current unfinished period, and leave out groups whose observation time has not ended. Otherwise every chart ends in a false fall.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0406 accessible-tables · 0512 pagination · 0501 dashboard-builder · 0484 data-forms · 0503 d3-visualization · 0550 datavis · 0549 creating-data-visualizations · 0530 metrics-dashboard · 0515 advanced-analytics-dashboard · 0525 officecli-data-dashboard
