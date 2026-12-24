# 16 Arabic and right-to-left in depth

Read with 13, which holds the basics (I18N-01 to 13). Rules marked **[tested]** were confirmed on 24 December 2026 in Chromium 159 or Node 22 (ICU 78); other engines can differ. Rules marked **[W3C]** follow the W3C Arabic and Persian Layout Requirements or its HTML direction articles.

## Direction and mixed text

- **ARB-01** Set direction with the `dir` attribute, never with CSS `direction`. It is meaning, not style, and must survive without the stylesheet. [W3C]
- **ARB-02** `lang="ar"` does not set direction. Always write both `lang` and `dir`. [W3C]
- **ARB-03** Wrap every opposite-direction value tightly: the element holds the whole value and nothing else. Loose wrapping leaves punctuation on the wrong side. [W3C]
- **ARB-04** Names from a database go in `<bdi>` when followed by a number, as in "مطعم Pizza Hut - 5 تقييمات". Without it the number jumps to the other side of the name. [W3C] [detail]
- **ARB-05** `dir="auto"` follows the first strong letter only. "iPhone أحمد جديد" is laid out left to right. Where the language is known, set `dir` instead of guessing. [tested]
- **ARB-06** An empty `dir="auto"` field is left to right even on an Arabic page, so its placeholder and caret start on the wrong side. Give it `dir="rtl"` while empty, then switch to auto. [tested]
- **ARB-07** A value of digits only under `dir="auto"` is laid out left to right and so aligns left. Align such cells by column, not by content. [tested]
- **ARB-08** Email and URL inputs inherit right to left on an Arabic page; only `tel` becomes left to right by itself. Set `dir="ltr"` on email, URL, IBAN, code and password fields yourself. [tested]
- **ARB-09** An LTR field on an Arabic page still aligns with its label: `dir="ltr"` with `text-align: right`, or the form edge looks broken.
- **ARB-10** Codes with separators (INV-2026-001, +966 50 123 4567, 10:30–11:00) are isolated as LTR, or their parts reorder. [detail]
- **ARB-11** In plain text such as SMS, push, CSV and page titles there is no markup. Use the isolate characters U+2066–U+2069, or a right-to-left mark (U+200F) when an Arabic title begins with a Latin word. [W3C]
- **ARB-12** Strip invisible direction characters from names, codes and search input before saving or comparing. Pasted values carry them and then "do not match".
- **ARB-13** Never build a sentence by joining pieces. Use one translatable message with named placeholders, each isolated.
- **ARB-14** Do not reverse strings or store pre-shaped presentation forms to make a PDF or image look right. Copying and search break. Use a library that shapes text and applies the bidirectional algorithm.
- **ARB-15** Write arrows in text ("الإعدادات ← الأمان") for the reading direction, or use an icon that mirrors. A copied "→" points backwards.

## What CSS does not mirror for you

- **ARB-16** `transform: translateX()` does not flip. Drawers and slides need a direction factor (`calc(100% * var(--dir))`) or they enter from the wrong side. [tested] [detail]
- **ARB-17** `box-shadow` offsets, `background-position: left` and gradient angles do not flip. Set them for each direction. [tested for shadow and position]
- **ARB-18** `scrollLeft` starts at 0 and goes negative in RTL. Carousels, sticky-column shadows and "scroll to end" must not assume positive values. [tested]
- **ARB-19** Pointer coordinates stay physical. Sliders, resizers, drag handles and charts convert them using the direction.
- **ARB-20** In RTL the left arrow key goes to the next tab or a higher slider value where movement is visual. Follow the ARIA pattern for each component and test it.
- **ARB-21** Swipe actions and swipe-back mirror: "back" is a swipe from the right edge.
- **ARB-22** Popovers and tooltips use start and end placement, not left and right, and flip at the correct edge.
- **ARB-23** Third-party widgets (date pickers, grids, editors, charts, maps) are checked in RTL before being chosen. This is where most Arabic projects lose time.
- **ARB-24** Prefer logical properties to a generated RTL stylesheet. If you use a generator, test pages that mix directions, since it assumes one direction for the whole page.
- **ARB-25** Table columns run right to left automatically. Do not also reverse the column array, or they return to the English order.
- **ARB-26** Frozen columns stick with `inset-inline-start`. A frozen `left: 0` covers the wrong column.
- **ARB-27** Steppers, breadcrumbs, timelines and progress run from the right. A numeric time axis on a chart follows the local practice of the audience: choose once and use it everywhere.
- **ARB-28** Test one page in both directions side by side, at 375 and 1440. Search the code for `left`, `right`, `ml-`, `mr-`, `pl-` and `pr-` and justify each one that remains.

## Arabic type

- **ARB-29** Do not letter-space Arabic, including through a global heading style. Reset `letter-spacing` to `normal` under `:lang(ar)`.
- **ARB-30** Do not hyphenate Arabic. Set `hyphens: manual` for it.
- **ARB-31** Avoid `text-align: justify`. Browsers mostly widen the spaces, which makes rivers; proper Arabic justification also uses kashida and alternate shapes. [W3C]
- **ARB-32** Never type the tatweel character (ـ) to stretch a word in data or labels. It is a real character and breaks search and matching. [W3C]
- **ARB-33** Joining must survive styling inside a word. When you highlight a search match in the middle of a word, check that the letters still connect in every browser you support.
- **ARB-34** No italics for Arabic: browsers fake a slant. Emphasise with weight or colour, and load a real bold so it is not faked either.
- **ARB-35** Arabic usually looks smaller than Latin at the same size. Compare the two faces side by side and adjust (often 5–15% larger) for `:lang(ar)`.
- **ARB-36** Allow for tall and deep marks: no fixed heights on text rows, and no `overflow: hidden` that cuts the dots of ج or the hamza of إ.
- **ARB-37** Underlines cut through dots and descenders. Use `text-underline-offset` with `text-decoration-skip-ink`, or mark links by colour and weight plus a hover underline.
- **ARB-38** Put the Arabic family in the font stack on purpose, so that Latin words and digits inside Arabic text also come from a face you chose.
- **ARB-39** Subset fonts by script with `unicode-range`, but keep the joining features. A subset without `init`, `medi`, `fina` and `liga` shows disconnected letters.
- **ARB-40** Truncate at the end of the string and let direction place the ellipsis. Do not cut inside a cluster of letter and marks; use `Intl.Segmenter`.
- **ARB-41** Avatar initials from Arabic names look like broken words when joined. Use one letter, or separate two with a zero-width non-joiner or space.
- **ARB-42** Use Arabic punctuation in Arabic text: ، ؛ ؟, and one quotation style throughout.

## Digits, dates and currency

- **ARB-43** Do not trust the default digits of a locale. `ar` and `ar-AE` give 123, while `ar-SA`, `ar-EG`, `ar-KW` and `ar-SD` give ١٢٣. Set `numberingSystem` explicitly. [tested] [detail]
- **ARB-44** Use one digit system per screen. Arabic-Indic totals beside Latin inputs look like an error.
- **ARB-45** `Number("١٢٣")` is `NaN` and `\d` does not match Arabic digits. Convert to Latin digits before parsing or validating, on the server too. [tested]
- **ARB-46** `<input type="number">` drops Arabic-Indic digits without a message. Use `type="text"` with `inputmode="decimal"` and convert. [tested]
- **ARB-47** Accept the Arabic decimal ٫ and thousands ٬ separators, and remember that `ar-MA` writes 1.234.567,5 while `ar-AE` writes 1,234,567.5. Parse by locale, never by guess. [tested] [detail]
- **ARB-48** Formatted Arabic numbers and money contain invisible marks. Compare and test raw values, not formatted strings. [tested]
- **ARB-49** Currency decimals differ: SAR, AED and EGP have 2, while KWD, BHD, OMR, JOD and TND have 3. ICU shows IQD with 0. Read them from the currency, never fix them at 2. [tested]
- **ARB-50** The Saudi riyal sign is U+20C1 (Unicode 17) and the UAE dirham sign is U+20C3 (Unicode 18, September 2026). Many devices still lack them. Ship a font or SVG with an accessible name, and fall back to "SAR" or "ر.س", never an empty box.
- **ARB-51** Do not use U+FDFC (﷼) for the Saudi riyal. It is the Iranian rial sign.
- **ARB-52** For Saudi Hijri dates name the calendar: `islamic-umalqura`. On 24 December 2026 it gives 15 Rajab 1448, while `islamic-civil` gives the 14th. [tested] [detail]
- **ARB-53** Store the Gregorian date as the record and derive Hijri for display. If a document was issued with a Hijri date, store that text as well.
- **ARB-54** A Hijri year has 354 or 355 days. Expiry and age computed in one calendar drift about 11 days a year from the other. State which calendar a contract or ID uses. [tested]
- **ARB-55** One Gregorian year can hold two Ramadans: 2030 has one starting 5 January and one 26 December. Do not key Ramadan rules by Gregorian year. [tested]
- **ARB-56** Calculated Hijri dates are a forecast. Ramadan and Eid are announced, so holidays must be editable at short notice, with shifts and payroll following.
- **ARB-57** The week differs: Saudi weekend is Friday and Saturday, the UAE's is Saturday and Sunday. Take it from settings per country, then per company. Sharjah and some employers differ again.

## Names, search and language

- **ARB-58** Store the Arabic and Latin names as separate fields, both as written on the official document. Never overwrite one with an automatic transliteration.
- **ARB-59** Do not force first and last name. Official Arabic names often have four parts (own, father, grandfather, family); keep the full name plus parts where a government form needs them.
- **ARB-60** Search on a normalised copy: remove marks and tatweel, unify أ إ آ ا, ى ي and ة ه, and convert digits. Show and store the original. [detail]
- **ARB-61** Do not use that normalised form to decide that two people are the same, or for unique constraints. It joins different names. Use it to suggest matches.
- **ARB-62** Let search handle the attached prefixes ال، و، ب، ل: "الفاتورة" should find "فاتورة".
- **ARB-63** Match Latin spellings of one name (Mohammed, Muhammad, Mohamed) as suggestions, not as equals.
- **ARB-64** Sort with `Intl.Collator("ar")` or the matching database collation. Byte order puts آ, أ and ا far apart. [tested]
- **ARB-65** Supply all six plural forms and test 0, 1, 2, 3, 11 and 100. Arabic returns zero, one, two, few, many and other for them. [tested] [detail]
- **ARB-66** Buttons use one grammatical form throughout: verbal noun (حفظ، حذف، إرسال) is the neutral choice, and avoids addressing the user as male or female.
- **ARB-67** Avoid gendered guesses: "تم حفظ الطلب" rather than "لقد قمتَ بحفظ".
- **ARB-68** Keep a glossary with one Arabic term per concept, agreed with the client's staff. Do not mix فاتورة, بيان and كشف for one thing.
- **ARB-69** Use clear Modern Standard Arabic for the interface. Dialect only for marketing to one country, and never in legal or money text.
- **ARB-70** A native reader checks the Arabic in place, on the screen. Say plainly if it was only machine translated.
- **ARB-71** Missing translations show in the other language with the right `lang` and `dir`, and are logged. Never show a raw key.
- **ARB-72** Switching language keeps the page, the filters and unsaved input.

## Documents and messages

- **ARB-73** Generate one PDF with an Arabic name, a Latin company, a negative amount and a date, then open it and copy the text out. Viewing alone does not show broken text.
- **ARB-74** Bilingual documents pair each label (Arabic right, English left) around one shared value, instead of printing two documents in one.
- **ARB-75** HTML email sets `dir` and `align` on the tables themselves; many mail clients drop styles from `html` and `body`.
- **ARB-76** Arabic SMS uses UCS-2: 70 characters in a single message, 67 per part when joined, against 160 and 153 in the basic Latin alphabet. Show the count and the cost before sending.
- **ARB-77** Thermal receipt printers often lack Arabic shaping. Print the receipt as an image, or test on the exact model.
- **ARB-78** Amounts in words, where required, come from a tested Arabic library with correct gender and case. Check 1, 2, 3, 11, 100, 200 and 1,001.

## Sources

- [W3C Arabic and Persian Layout Requirements](https://www.w3.org/TR/alreq/), read from its source at github.com/w3c/alreq
- [W3C Inline markup and bidirectional text](https://www.w3.org/International/articles/inline-bidi-markup/) and [Structural markup and right-to-left text](https://www.w3.org/International/questions/qa-html-dir)
- [Unicode on the riyal sign](https://blog.unicode.org/2025/03/support-for-new-saudi-riyal-currency.html) and [on currency sign planning](https://blog.unicode.org/2026/02/from-central-bank-to-code-point-roadmap.html)

Rules without a mark are working practice, not taken from a standard.
