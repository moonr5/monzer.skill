# Before and after: a messy screen

The same small app twice: a bike workshop's jobs for today. Same data, same features, same code for the data ([store.js](store.js)). Only the screen differs. It was made to try [module 21, decluttering](../../monzer-skill/references/21-declutter.md).

![Before and after, and where each thing went](before-after.jpg)

Open [before.html](before.html) and [after.html](after.html) from a copy of this repository, in a window as narrow as a phone. Nothing to install. People and jobs are invented, and a reload starts again.

| In view at 390 × 844 | Before | After |
|---|---|---|
| Whole jobs you can read | 0 | 8 |
| Controls | 19 | 13, and 8 of them are the jobs themselves |

| Was | Now |
|---|---|
| Four figure tiles | One card at a time; swipe for the rest. What needs action is flagged on the first |
| Eight filter and sort chips | One button that says when a filter is on |
| Phone, mechanic and "Confirmed" on every row | Opens on tap. "Not confirmed" stays on the row |
| Edit and delete icons on every row | Swipe the row, or tap it open |
| Checkboxes and a bulk bar | After "Select" |
| A form on the page | The + button |

A test uses both pages in a real browser and checks that every feature gives the same result, with a finger, with the keyboard, and right to left: [test_declutter.py](../../tests/test_declutter.py). It was not tried on a real phone. The same Claude session wrote the messy page and repaired it, so this shows how the rules are applied, not that they work on every app.
