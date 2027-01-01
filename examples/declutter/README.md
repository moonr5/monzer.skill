# Before and after: a messy screen

A salon's booking app, twice. Same data, same features, same code behind them ([store.js](store.js)). Only the screen differs. It follows [module 21, decluttering](../../monzer-skill/references/21-declutter.md).

![A crowded booking screen, and the same app after the six fixes](before-after.jpg)

**Try it:** [download the repository](https://github.com/moonr5/monzer.skill/archive/refs/heads/main.zip) and open `examples/declutter/index.html`. Both phones work: flick the card, swipe a row, tap Select, press +. Nothing to install. A reload starts again.

| In view on a 390 × 844 screen | Before | After |
|---|---|---|
| Whole bookings you can read | 0 | 6 |
| Controls | 26 | 11, and 6 of them are the bookings |

| Was | Now |
|---|---|
| Four figure tiles | One deck of cards. Flick the front one away |
| Two rows of chips | One button. It turns green and shows a number when a filter is on |
| Phone and "Confirmed" on every row | Opens on tap. "Unconfirmed" stays on the row |
| Edit and delete icons on every row | Swipe the row, or tap it open |
| Circles and a second floating bar | After "Select", in place of the tabs |
| A form on the page | The + button |

## Checked

[A test](../../tests/test_declutter.py) uses both pages in a real browser: every feature gives the same result, by touch and by keyboard; nothing scrolls sideways from 320 to 1280 pixels; the layout mirrors for right-to-left. The automatic accessibility checker axe found nothing at phone size in the five states tried. It was not tried on a real phone.

The same Claude session wrote the crowded page and repaired it, so this shows how to apply the rules, not that they help every app.

## Credits

- The six fixes, and the style of the finished screen, come from a short public video, "6 fixes for a messy app"; its creator is not named in the file we had. Code, pictures, names and data here are our own.
- Pictures: modelled and rendered in Blender from [art.py](art.py), MIT licence. The people are invented.
- Font: [Inter](https://rsms.me/inter/), SIL Open Font License 1.1, [licence](assets/INTER-LICENSE.txt). Apple devices use their own system font.
