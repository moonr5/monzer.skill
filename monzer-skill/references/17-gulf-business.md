# 17 Saudi and UAE business systems

Invoicing, payroll, HR and privacy for software used in Saudi Arabia and the UAE. Read with 09 (product logic) and 14 (system types).

**This is not legal advice, and laws change.** The figures were collected on 24 December 2026, mostly from law-firm, vendor and press summaries found by search. The government sites themselves could not be opened. Before any figure below reaches production, check it at the authority and have the client's accountant or lawyer confirm it. Rules about how to *build* the system do not depend on the figures.

## Figures to confirm

| Topic | Found | Confirm with |
|---|---|---|
| Saudi e-invoicing, latest wave | Wave 25: VAT revenue above SAR 187,500, connect by 1 February 2027 | ZATCA |
| UAE e-invoicing | Revenue of AED 50M or more: provider by 30 October 2026, live 1 January 2027. Below: 31 March 2027 and 1 July 2027. B2C outside for now | Ministry of Finance |
| Saudi end-of-service award | Half a month's wage per year for years 1–5, then one month. On resignation: under 2 years none, 2–5 one third, over 5 and under 10 two thirds, 10 or more full | HRSD, Articles 84–85 |
| Saudi leave | Annual 21 days, 30 after five years. Sick 30 days full, 60 at three quarters, 30 unpaid. Maternity 12 weeks, paternity 3 days | HRSD |
| Saudi hours | Overtime: hourly wage plus 50% of basic. Ramadan: at most 6 hours a day or 36 a week for Muslim staff | HRSD |
| Saudi wage file | Upload to Mudad within 30 days of the due date (since 1 March 2025). Older guides give other limits | Mudad |
| GOSI, Saudis first registered from 3 July 2024 | Employee pension share 9.5% from July 2025, 10% from July 2026, 10.5% from July 2027, 11% from July 2028. Sources disagree on the employer share | GOSI |
| UAE gratuity | 21 days' basic pay per year for five years, then 30. At least one year served; part years pro rata; unpaid absence excluded; capped at two years' pay (sources differ on basic or total) | MOHRE |
| UAE wages | Resolution 340 of 2026, from 1 June 2026: due on the 1st of the next month; paid means at least 85%, the rest being lawful deductions | MOHRE |
| UAE leave and leaving | Sick 15 days full, 30 half, 45 unpaid. Final dues within 14 days | MOHRE |
| Saudi privacy law | Breach notice to SDAIA within 72 hours where harm is likely; answer requests in 30 days, extendable by 30. Amendments in draft | SDAIA |

## Rules that change

- **GLF-01** Every legal rate, limit and deadline is dated data (value, country, valid from, valid to, source), not a constant in code. Four rows above changed within two years.
- **GLF-02** Calculate with the value in force on the date of the event, not today's. A recalculated March payslip uses March rates.
- **GLF-03** Store with each result the rule version and inputs used, so that it can be explained and reproduced years later.
- **GLF-04** An administrator can enter a future rate now, and see who and how much it will affect before it starts.
- **GLF-05** Show the source and last-checked date beside each legal setting, and warn when nobody has checked it for six months.
- **GLF-06** Country is a property of the legal entity. One group may have a Saudi and a UAE company with different rules, weekends and currencies.
- **GLF-07** Free zones can have their own employment and data law (DIFC and ADGM, for example). Ask which regime applies; do not infer it from "UAE".
- **GLF-08** Ship legal defaults that may be exceeded but not undercut without a recorded reason. A company may give 30 days' leave, not 15.
- **GLF-09** Ship a table of worked examples, signed off by the client's accountant, as automated tests.

## E-invoicing

- **GLF-10** Decide the type first: tax invoice (business) or simplified (consumer). In Saudi Arabia they follow different paths, so a wrong type is a wrong process, not a wrong label.
- **GLF-11** Saudi standard invoices are cleared by ZATCA before they are given to the buyer. Keep "issued" impossible until cleared, with a visible "waiting for clearance" state.
- **GLF-12** Saudi simplified invoices are given at once with a QR code and reported within 24 hours. Queue them, and raise an alarm well before the limit, for example at 12 hours.
- **GLF-13** Give the UUID, counter and previous-invoice hash once, in one transaction per issuing unit. Regenerating the XML reuses them. [detail]
- **GLF-14** Two tills on one counter need a lock or a unit each. A gap or a fork in the chain cannot be quietly repaired.
- **GLF-15** Issued invoices are never edited or deleted, by anyone, including support staff in the database. Correct with a credit or debit note that references the original and gives a reason.
- **GLF-16** The banned functions apply to your system: anonymous use, missing session control, altering invoices or logs, more than one invoice sequence, changing the time, and exporting the stamping key.
- **GLF-17** Keep the signing key in a secret store or hardware module. It never appears in a backup, a log, an export or the browser.
- **GLF-18** Keep the environments (sandbox, simulation, production) visibly different, with separate certificates. A test invoice sent to production is a real tax record.
- **GLF-19** Track certificate expiry and renew ahead of time. An expired certificate stops sales.
- **GLF-20** Treat the reply as three results: accepted, accepted with warnings, rejected. Store the full response, and send warnings to someone who will fix the data.
- **GLF-21** After a timeout the state is unknown, not failed. Ask or resend with the same UUID, never with a new one.
- **GLF-22** When the service is down, the shop keeps selling and the queue holds. Show the number waiting and the age of the oldest.
- **GLF-23** Sign and hash the exact bytes that are sent. Reformatting XML after signing makes it invalid.
- **GLF-24** The QR code on a printed receipt must scan from the real paper at real size. Test it with a phone. [detail]
- **GLF-25** Validate customer data at entry: VAT number, address parts and name. Rejections at clearance are usually bad customer records.
- **GLF-26** Check formats offline, then existence with the authority where a service allows. A correct format does not mean the number belongs to that customer.
- **GLF-27** Calculate tax per line and per rate, and reconcile to the total by the authority's rounding rule. Test an invoice of 30 lines at 0.33 with VAT inside the price.
- **GLF-28** Zero-rated, exempt and out of scope are three different things, each with a reason code. "0%" alone is not enough. [detail]
- **GLF-29** Say on screen whether prices include VAT, and store which was entered.
- **GLF-30** Advance payments, retention, discounts after VAT and partial returns each need a decided tax treatment before coding. Ask the accountant.
- **GLF-31** In the UAE model invoices travel through an accredited provider in the PINT AE format. Put the provider behind an interface of your own so that it can be changed.
- **GLF-32** Keep the original XML and the authority's response for the legal period, searchable, exportable, and stored where the law requires. The PDF is a view, not the record.
- **GLF-33** Arabic is mandatory on Saudi tax invoices. Make Arabic item and customer names required when an item is created, not at the moment of sale.

## Payroll and end of service

- **GLF-34** Split pay into basic, housing, transport and others, each flagged for what it counts toward: overtime, social insurance, end of service, leave pay. One "salary" field makes every later calculation wrong.
- **GLF-35** The base differs by country: the UAE gratuity uses the last *basic* wage, the Saudi award the last *wage*. Never share one formula.
- **GLF-36** Calculate the end-of-service award in bands. Saudi example with a wage of 10,000 and 7 years: 5 × 5,000 + 2 × 10,000 = 45,000. On resignation two thirds: 30,000. [detail]
- **GLF-37** Boundaries are where the bugs are: test exactly 2, 5 and 10 years, one day before and after. At exactly 5 years a Saudi resignation falls in the one-third band, according to the source found.
- **GLF-38** The reason for leaving changes the amount. Record it from a fixed list tied to the legal effect, with evidence attached, and require a second approver.
- **GLF-39** Remove unpaid absence from service where the law says so, and show those days in the calculation.
- **GLF-40** Show the working to the employee: dates, years, wage used, bands, deductions. Most disputes are questions about the calculation.
- **GLF-41** Accrue the end-of-service liability every month in the accounts. Finding it on the last day is a cash problem.
- **GLF-42** Social insurance depends on nationality and on the date of first registration, not the hire date. Store both, and test two Saudis hired on the same day with different rates.
- **GLF-43** Fix how a part month is calculated (30 days, calendar days or working days) per company, and use the same one for joining, leaving and unpaid leave.
- **GLF-44** Limit deductions to the legal maximum, carry the rest forward, and record the written basis for each. In the UAE check the 85% line before the file is sent.
- **GLF-45** Build the bank wage file from the locked payroll only. Any difference between payslip, file and bank transfer blocks sending.
- **GLF-46** Check every IBAN with the mod-97 test before the file is made: 24 characters for SA, 23 for AE. One wrong account can reject the whole file. [detail]
- **GLF-47** Track each payment to its end: sent, accepted, paid, returned. A returned salary is an unpaid salary and needs an owner that day.
- **GLF-48** Show a countdown to the legal pay date, with an alarm early enough to fix a rejected file, not on the day itself.
- **GLF-49** If payday falls on a weekend or holiday, pay before it. Use the bank's calendar, not only the company's.
- **GLF-50** A changed employee bank account needs a second approver and a notice to the old contact. Salary diversion is a common fraud.

## People and attendance

- **GLF-51** Count leave by the rule of its type: calendar days or working days, with public holidays inside it handled as the law and policy say. Show the count before the request is sent.
- **GLF-52** Move entitlement on the anniversary, not on 1 January: 21 to 30 days in the middle of a year must be pro-rated correctly.
- **GLF-53** Sick leave tiers run over a rolling or yearly window. Show how much of each tier is left, and connect it to payroll.
- **GLF-77** A Saudi leave screen is expected to offer annual, sick, Hajj, marriage, bereavement, newborn, exam and unpaid leave, with maternity leave for women. Leaving out Hajj looks like a mistake. Fixed-length types fill in the full entitlement. Hajj leave is paid, taken once with the same employer, and needs two years' service (Labour Law Article 114; from general knowledge, confirm the length and conditions with HR).
- **GLF-54** Ramadan hours are a dated schedule switched on by an administrator, since the start is announced. Check that it does not create false lateness or lost overtime.
- **GLF-55** Religion is sensitive data. If reduced hours depend on it, limit who can see it, or apply the shorter hours to everyone.
- **GLF-56** Night shifts cross midnight. Attach the shift to the day it starts, and test a shift on the night the month ends.
- **GLF-57** Track expiry of residence permit, work permit, passport, licence and medical insurance, with alerts at 90, 60, 30 and 7 days, and an owner for each.
- **GLF-58** Passport and permit dates may be Hijri or Gregorian. Record which one was entered, and show both.
- **GLF-59** Leaving is a checklist with owners: assets, access, final pay, permit, certificate. Final dues have a legal deadline, so show it.
- **GLF-60** Nationalisation reports need nationality, job title and wage as registered with the government, not as in your org chart. Store both.
- **GLF-61** Employment contracts and warnings record version, language, date and signature. Where Arabic is the legal text, say so on the document.

## Identity and address

- **GLF-62** Saudi ID numbers have 10 digits: 1 for citizens, 2 for residents. Common validators also apply a Luhn check digit. Use it as a warning first, since sources differ on whether it is official. [detail]
- **GLF-63** An ID number is never a primary key or a login. A person can move from a resident permit to citizenship, and staff can type it wrongly.
- **GLF-64** Mask ID, IBAN and salary by default, reveal by permission, and log each reveal.
- **GLF-65** Store phones in international form. Accept 05…, 5…, 9665…, 009665… and ٠٥…, and show the local form. [detail]
- **GLF-66** Many addresses are given as a map pin and a landmark. Keep structured fields for invoices and a pin with notes for drivers.
- **GLF-67** Use the national sign-in service for proof of identity only when the client is entitled to it. Plan for approval time, and keep another route for people without it.

## Privacy and messages

- **GLF-68** Keep a register of what personal data is held, why, on what basis, where, and for how long. Build it from the data model, not from memory.
- **GLF-69** Have a breach process that can report in 72 hours: who decides, who writes, and a log that shows which records were touched.
- **GLF-70** Personal data requests get a due date, an owner and an export that covers all tables, including files and messages.
- **GLF-71** Ask before choosing a hosting region. Transfer outside the country can need safeguards and a risk assessment, and that includes backups, logs, error trackers and AI services.
- **GLF-72** Marketing consent is separate from terms, is recorded with time and wording, and can be withdrawn as easily as given. Do not use health or other sensitive data for marketing.
- **GLF-73** WhatsApp allows free-form messages only within 24 hours of the customer's last message; after that, an approved template. Show the time left in the reply box and switch modes by itself. [detail]
- **GLF-74** WhatsApp charges and rules change (in-window replies became chargeable from 1 October 2026, according to several guides). Record the cost per message, and keep the price list as data.
- **GLF-75** Do not send marketing at prayer time, late at night or during iftar. Make quiet hours a setting.
- **GLF-76** Cash on delivery needs its own reconciliation: collected, handed over, deposited, matched. The driver's balance is always visible.

## Sources

- E-invoicing: [ZATCA guidelines](https://zatca.gov.sa/en/E-Invoicing/Introduction/Guidelines) (seen in search results only) · [ZATCA FAQ on banned functions](https://zatca.gov.sa/en/E-Invoicing/Introduction/FAQ/Pages/FAQ_025.aspx) · [Wave 25](https://www.dariba.co/zatca-e-invoicing-wave-25/) · [UAE timeline](https://massive.ae/e-invoicing-uae/timeline)
- Saudi labour: [HRSD article](https://hrsd.gov.sa/en/knowledge-centre/articles/317) · [Article 84](https://hd-lawfirm.com.sa/en/blog/article-84-saudi-labor-law/) · [2025 amendments, Clyde & Co](https://www.clydeco.com/en/insights/2025/04/ksa-labour-law-amendments-leave-entitlement) · [GOSI rates, Oracle](https://docs.oracle.com/en/cloud/saas/readiness/hcm/25b/payr-25b/25B-payroll-wn-f37393.htm) · [Mudad](https://scplksa.com/wage-protection-system-mudad-saudi-arabia)
- UAE labour: [payment of wages](https://u.ae/en/information-and-services/jobs/Sector-of-employment/employment-in-the-private-sector/payment-of-wages) · [Resolution 340, Morgan Lewis](https://www.morganlewis.com/pubs/2026/05/uae-introduces-new-wage-protection-system-resolution-effective-1-june-2026) · [gratuity, Gulf News](https://gulfnews.com/uae/government/uae-end-of-service-gratuity-how-much-are-employees-entitled-to-and-when-must-it-be-paid-1.500719938)
- Privacy: [PDPL regulations, Clyde & Co](https://www.clydeco.com/en/insights/2023/09/saudi-arabia-issues-implementing-regulations) · [2026 draft amendments](https://www.clydeco.com/en/insights/2026/10/sdaia-publishes-draft-amendments-to-the-pdpl)
- Messaging: [WhatsApp pricing, Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)

GLF-33, the SA and AE IBAN lengths and the build advice come from general working knowledge, not from these pages.
