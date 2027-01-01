# Detail: screens

### ICO-01
**Do:** 16 with 13–14px text, 20 with 16px. Set `flex: none` so it is never squeezed.
```css
.btn { display: inline-flex; align-items: center; gap: 8px; }
.btn svg { inline-size: 16px; block-size: 16px; flex: none; }
```
**Check:** put a very long label beside the icon at 320px. The icon keeps its size.

### LAY-03
**Do:** inside a group 4–8, between fields 16, between groups 24–32, between sections 40–64.
**Wrong:** 16 everywhere. Label, field, help text and the next label look equally related.
**Check:** blur your eyes or the screenshot. The groups should still be countable.

### LAY-23
**Wrong:** a flex row with a long email pushes the button off the screen, although `text-overflow: ellipsis` is set.
**Right:** `min-width: 0` on the text's flex item; `grid-template-columns: minmax(0, 1fr) auto` in a grid.
**Check:** a 60-letter name without spaces at 320px. No sideways scroll: `document.documentElement.scrollWidth === innerWidth`.

### COL-03
**Do:** measure these pairs, since they are the ones that fail: placeholder, help text, text on a tinted badge, white on the accent colour, input border, focus ring on a coloured button, and all of them in dark mode.
**Check:** axe covers text, but not borders, focus rings or text over images. Measure those yourself.

### CMP-02
**Do:** 0–250 ms nothing; then a skeleton with the real row height and column widths; keep it at least 400 ms. On refresh the old rows stay, with a small sign.
**Wrong:** a full-page spinner after each filter change; a skeleton of three lines for a table of twenty.
**Check:** a delay of 100 ms shows no flash, 3 s shows a steady skeleton, and nothing jumps when the data comes. `withLoader` in `kit/ui.mjs`.

### CMP-05
**Right, new:** "No invoices yet. Create one and it appears here with its payment status." + [Create invoice].
**Right, filtered:** "No invoices match Overdue and Riyadh." + [Clear filters].
**Right, all done:** "Nothing waiting. 14 checked in today."
**Wrong:** "No data" for all three.

### CMP-11
**Do:** the button stays focusable, keeps its width and says what is happening: `aria-busy="true"`, "Sending…". After a list action the next row slides under the finger, so the second half of a double-click must not hit the next customer.
**Check:** double-click the action on the first of three rows. One record changes. `oncePerPress` in `kit/ui.mjs`.

### CMP-16
**Do:** use `<dialog>` with `showModal()`: focus, Escape and the background are handled. Put the first focus on the first field, or on the safe button when the action destroys something. If the opener is gone after the action, focus the next row or the heading.
**Check:** keyboard only: open, Tab all the way round, Escape, and see where the focus is.

### CMP-24
**Do:** a toast that holds Undo stays at least 8–10 seconds and pauses on hover and focus. Errors stay until dismissed. The `role="status"` area exists in the page before the text is put in it, or it is not read out.
**Check:** do three things quickly, then undo each. An undo that covers only the last one loses the other two. `undoStack` in `kit/ui.mjs`.

### TAB-07
**Right:** a `<button>` inside `<th aria-sort="ascending">`, and a unique second key in the query: `ORDER BY due_date, id`.
**Check:** 60 rows with the same date, pages 1 to 3: no row twice and none missing.

### TAB-18
**Do:** make the identifying cell a real link, and let the row click follow it only when nothing inside was hit and no text is selected.
```js
row.addEventListener('click', (e) => {
  if (e.target.closest('a, button, input, label, select') || String(getSelection())) return;
  row.querySelector('a').click();
});
```
**Check:** middle-click the name, tick the checkbox, open the row menu, and select an amount to copy.

### TAB-25
**Do, on a phone:** name and amount on the first line, why it needs attention on the second, the one daily action at the end, 44px or more. The rest is behind the tap.
**Wrong:** every column stacked as label and value, so that one record fills the screen.
**Check:** at 375 × 667 at least 5 records are visible, or 3 with an action.

### DSH-03
**Right:** "Overdue: SAR 48,200 · 12 invoices · SAR 6,100 more than last Thursday", linking to exactly those 12.
**Wrong:** "Revenue 48.2k ▲ 12%", with no period, no comparison and nothing behind it.
**Check:** click it and count the rows.

### FRM-08
**Do:** nothing while first typing. On leaving a field, check it if something was entered. Once an error shows, check on each key so it disappears when fixed. On submit check everything, focus the first wrong field and keep all input.
**Wrong:** "Invalid email" after the first letter. An error on an empty field the person only tabbed through.
**Check:** tab through the empty form: no errors. Submit it: focus lands on the first one.

### FRM-15
**Do:** clean, then judge, then show back what was understood. "٠٥٠ ١٢٣ ٤٥٦٧" and "+966 50-123-4567" are one number. When a value has two readings ("1.234"), ask instead of guessing.
**Check:** paste each from Excel, WhatsApp and a PDF. They carry invisible characters. `kit/arabic.mjs` and `kit/gulf.mjs`.

### FRM-17
**Do:** save typed text to `sessionStorage` on input, and clear it only after the server has said yes. Never passwords, card data or one-time codes.
**Check:** fill half, reload, press Back and Forward. All there. `draft` in `kit/ui.mjs`.

### FRM-24
| Field | Attributes |
|---|---|
| Email | `type="email" autocomplete="email" autocapitalize="none" spellcheck="false" dir="ltr"` |
| Phone | `type="tel" autocomplete="tel" dir="ltr"` |
| Amount | `type="text" inputmode="decimal" autocomplete="off"` |
| One-time code | `type="text" inputmode="numeric" autocomplete="one-time-code" maxlength` not below what a paste with spaces needs |
| New password | `type="password" autocomplete="new-password"` |
| Current password | `type="password" autocomplete="current-password"` |
| Search | `type="search" enterkeyhint="search"` |

### INT-02
**Do:** change the screen at once, remember the old value, and on failure put back only what this action changed, with a message and Try again. Block a second action on the same record until the first has an answer.
**Wrong:** putting back a copy of the whole list, which also wipes out what happened in between.
**Check:** make the server refuse, and act on two rows quickly.

### UX-19
**Do:** choose the opening view by finishing the sentence "I opened this to…". Accountant: unpaid, oldest debt first. Reception: who is here and who is next. Warehouse: what runs out before the next delivery.
**Check:** the first row on the screen is the one that person should handle first. If they must filter before starting, the default is wrong.

### CPY-03
**Wrong:** "Something went wrong." "Error 409."
**Right:** "Not sent: Sara changed this invoice at 10:42. Review her change, then send." · "The card was declined by the bank. Nothing was charged. Try another card." · "No connection. Your text is saved here and is sent when you are back online."
**Check:** read each error aloud and answer: what happened, is my work safe, what do I do now?

### A11Y-05
**Do:** the accessible name contains the visible text, in the same order. A row button that shows "Pay" may be named "Pay invoice INV-1042", not "Mark INV-1042 as settled". Voice users say what they see.
**Check:** axe rule `label-content-name-mismatch`. Older versions of axe leave it off, so confirm that it ran.

### PRF-13
**Wrong:** type "sa", then "sara"; the slower answer for "sa" arrives last and replaces the right list.
**Right:** cancel the older request, and ignore its answer if it still comes. `latest` in `kit/ui.mjs`.
**Check:** delay the first answer by 2 seconds and the second by nothing.

### DCL-04
**Do:** a sideways scroller with `scroll-snap-type: x mandatory`, cards about 90% wide so the next one shows, and dots or "1 of 4". Each card holds one figure, its period and its comparison, and opens the records behind it.
**Wrong:** cards that move by themselves; a problem that is visible only on card 3; four cards drawn on top of each other with no way to reach them by keyboard.
**Check:** reach every card by swipe, by Tab and with a screen reader. If a figure on a later card needs action today, it is shown first or flagged on the first card.

### DCL-05
**Right:** a button named "Filter, 2 on" with a mark, and above the list "Theo, by price · 6 of 9 · Clear".
**Wrong:** the same plain icon whether or not rows are hidden. People then report lost records.
**Check:** filter, leave, come back. Can a colleague looking over your shoulder tell that the list is not complete?

### DCL-07
**Do:** a short swipe reveals the buttons, each at least 44px wide with a word. Opening one row closes the other. Scrolling up and down never opens one. On the web, let the browser do the swipe: a row in an `overflow-x: auto` box with `scroll-snap-type: x mandatory`, the buttons after it. It needs no gesture code and mirrors in Arabic. On a phone browser keep clear of the screen edge, which belongs to Back.
**Wrong:** swipe as the only way; a full swipe that deletes at once without undo.
**Check:** edit and delete one record without swiping, by keyboard and with a screen reader. Delete by mistake and get it back.

### DCL-16
**Right:** the card 250px high on a 390px phone, radius 32 or more, label 17, figure 60 to 66 at weight 700 with tight letter spacing; a photographed or rendered object at the side, the chart's bars standing on the same floor line, the latest bar in the brand colour and the rest pale. The cards behind show as thin edges below, each a little narrower. A flick throws the front card away and it returns at the back.
**Pictures:** the owner's own photos first; then a render or a licensed photo. Never another product's pictures, and no stand-in people presented as real customers. An object looks right at any size; a drawn face only when small.
**Wrong:** bars that mean nothing, a stock photo unrelated to the work, text over a busy part of the picture.
**Check:** cover the figure. Can a stranger still tell what kind of business this is? Then measure the text's contrast on the picture.
