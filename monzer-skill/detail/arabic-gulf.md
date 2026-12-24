# Detail: Arabic and Gulf

Legal figures are repeated from module 17 and carry the same warning: confirm them before use.

### ARB-04
**Wrong:** `<li>${name} - ${count} تقييمات</li>`
**Right:** `<li><bdi>${escaped name}</bdi> - ${count} تقييمات</li>`
**Check:** names "Pizza Hut", "مطعم Pizza Hut", "C++" and "شركة (الأمل)" in one list. The number stays in the same place in each row.

### ARB-10
**Right:** `<span dir="ltr">INV-2026-001</span>`, and the same for +966…, times, IBANs, file names and negative amounts.
**Check:** in an Arabic page the phone starts with + on its left and the range reads 10:30–11:00, not 11:00–10:30.

### ARB-16
**Right:**
```css
:root { --dir: 1 } [dir="rtl"] { --dir: -1 }
.drawer { inset-inline-start: 0; transform: translateX(calc(-100% * var(--dir))); }
.drawer[open] { transform: none; }
```
**Check:** open the drawer in both directions. It comes from its own edge and never crosses the page.

### ARB-43
**Right:** `new Intl.NumberFormat('ar-SA-u-nu-latn', { style: 'currency', currency: 'SAR' })`, with `nu-arab` for ١٢٣. One helper for the whole product.
**Wrong:** `toLocaleString('ar')` here and `toLocaleString('ar-SA')` there: 123 on one screen and ١٢٣ on the next. A bare `ar-SA` date is Hijri in some versions and Gregorian in others, so always name the calendar: `-u-ca-gregory` or `-u-ca-islamic-umalqura`.
**Check:** the same amount in the list, the form, the PDF and the export.

### ARB-47
**Do:** `parseAmount` in `kit/arabic.mjs` reads "١٬٢٣٤٫٥٠", "1,234.50 ر.س", "(50)" and "-50" from pasted text, and returns null for "1.234,50" and "12,34". Show the understood amount under the field before saving.
**Check:** never turn an unreadable amount into 0. In an import the row is reported with its row number.

### ARB-52
**Right:** `new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { dateStyle: 'long', timeZone: 'Asia/Riyadh' })`
**Check:** 24 December 2026 gives 15 Rajab 1448. Test at 01:00 Riyadh time on a server in UTC as well.

### ARB-60
**Do:** store the name as typed, plus a search column made by `searchKey` in `kit/arabic.mjs`, updated by the same code that saves the name. Run the query through the same function.
**Check:** أحمد found by احمد; فاطمة by فاطمه; هدى by هدي; ملف ١٢ by 12; محمّد by محمد. Then check ARB-61: it must not merge two people.

### ARB-65
| Count | Form | Invoices |
|---|---|---|
| 0 | zero | لا توجد فواتير |
| 1 | one | فاتورة واحدة |
| 2 | two | فاتورتان |
| 3–10 | few | 3 فواتير |
| 11–99 | many | 11 فاتورة |
| 100 | other | 100 فاتورة |

**Do:** one whole message per form, chosen by `new Intl.PluralRules('ar').select(n)`. Note that 103 is few and 111 is many: it follows the last two digits.
**Check:** a native reader sees all six in place.

### GLF-13
**Do:** in one transaction, lock the row of the issuing unit, take the next counter and the last hash, write the invoice, and store its hash as the new last one. Sending happens afterwards from a queue, with the saved bytes.
**Check:** 20 invoices at the same moment from two tills: counters 1 to 20, each pointing to the one before.

### GLF-24
**Do:** the basic simplified QR has five fields: seller, VAT number, time, total with VAT, VAT. Each is written as number, length in *bytes*, value. The connected phase adds the hash and signatures, so take those from the authority's current specification.
**Wrong:** length counted in letters. Each Arabic letter takes two bytes, so any Arabic seller name breaks the code.
**Check:** decode it again and compare the five values. `zatcaQr` in `kit/gulf.mjs`. The authority's own validator decides, not this file.

### GLF-28
**Right:** store category, rate, reason code and reason text on each line. Standard 15%, zero-rated, exempt and out of scope appear as four separate totals.
**Check:** one invoice with all four kinds.

### GLF-36
**Worked examples, wage 10,000 (to be signed off by the accountant):**

| Service | Employer ends it | Resignation |
|---|---|---|
| 1 year | 5,000 | 0 |
| 2 years | 10,000 | 3,333.33 |
| 5 years | 25,000 | 8,333.33 |
| 7 years | 45,000 | 30,000 |
| 10 years | 75,000 | 75,000 |

**Do:** part years count as days of that service year ÷ its real length. Decide with the client whether the last day worked is included, and write it down: one day changes the band.
**Check:** `endOfService` in `kit/gulf.mjs` returns these. Dismissal for serious misconduct and other special endings are not covered there.

### GLF-46
**Do:** remove spaces, upper case, check the country's length, move the first four characters to the end, letters to numbers (A = 10), remainder of ÷ 97 must be 1.
**Check:** SA03 8000 0000 6080 1016 7519 passes; change any digit and it fails. `iban` in `kit/gulf.mjs`. It proves the number is well formed, not that it belongs to the employee.

### GLF-62
**Do:** the first digit gives the kind: 1 citizen, 2 resident. A failed check digit warns and lets an authorised person continue with a reason; a wrong length or first digit refuses.
**Check:** `saudiId` in `kit/gulf.mjs` returns null for all of these, so test the format first if you need the milder warning.

### GLF-65
**Do:** `phone` in `kit/gulf.mjs`. Store +966501234567, show 050 123 4567 to people in the country, compare only the stored form.
**Wrong:** saving what was typed. The same customer then exists four times.
**Check:** 0501234567, 501234567, 966501234567, 00966 50 123 4567 and ٠٥٠١٢٣٤٥٦٧ are one person. "9.66501E+11" is a phone destroyed by Excel: report it, do not repair it.

### GLF-73
**Do:** store the time of the customer's last message and work out the end of the window on the server. Show "Free reply for 3 h 12 min", then switch the box to approved templates. Keep the text if the window closes while someone types.
**Check:** a customer who wrote 23 h 59 min ago, one 24 h 1 min ago, and one who never wrote.
