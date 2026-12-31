# 13 Accessibility, responsive behaviour and languages

Target WCAG 2.2 AA. Legal duties vary by country; this is an engineering baseline, not a legal opinion.

## Accessibility

- **A11Y-01** Native elements first: `button`, `a`, `label`, `dialog`, `table`. ARIA only fills gaps.
- **A11Y-02** The whole main task works by keyboard, in a sensible order, with no trap.
- **A11Y-03** Focus is always visible: 2px ring, 3:1 contrast, offset from the control. Never removed without a replacement.
- **A11Y-04** Focus is never hidden under sticky bars.
- **A11Y-05** Every control has a name, role and state a screen reader can read, and the name includes the visible text. [detail]
- **A11Y-06** One `h1`, ordered headings, landmarks, and a skip link before repeated navigation.
- **A11Y-07** Announce changes that do not move focus: results count, saved, errors. Use polite, except for emergencies.
- **A11Y-08** On client-side navigation, update the title and move focus to the new heading or main area.
- **A11Y-09** Targets at least 24×24 or spaced to match; aim for 44 on touch.
- **A11Y-10** Dragging and multi-finger gestures have a simple click alternative.
- **A11Y-11** Works at 200% text and 400% zoom (320px) without loss or sideways page scrolling.
- **A11Y-12** Never block zoom in the viewport tag.
- **A11Y-13** Alt text states purpose. Decorative images have `alt=""`.
- **A11Y-14** Nothing flashes more than three times a second. Motion over 5 seconds can be paused.
- **A11Y-15** Warn before a session times out, allow extending, and keep the work.
- **A11Y-16** Login permits paste and password managers, and does not depend on solving a puzzle.
- **A11Y-17** Works in forced-colours mode: keep a transparent border where a shadow marks the edge.
- **A11Y-18** Automated checks catch only part. Also do one keyboard pass and one screen reader pass.

## Responsive

- **RSP-01** Check 320, 375, 768, 1024, 1440 and 1920, plus just above and below each breakpoint.
- **RSP-02** Mobile is a different use, not a squeezed desktop. Choose what matters on the move.
- **RSP-03** Main actions sit in thumb reach, and 3–5 top destinations go in bottom tabs.
- **RSP-04** Nothing depends on hover.
- **RSP-05** The on-screen keyboard does not cover the focused field or the submit button.
- **RSP-06** Phone, email and address are tappable.
- **RSP-07** Landscape phones have little height: shrink sticky bars.
- **RSP-08** Print styles for invoices, receipts, reports and prescriptions: no navigation, black on white, repeating table headers.
- **RSP-09** Touch targets are at least 8px apart when small.

## Languages and RTL

For an Arabic product, also read [16-arabic-rtl](16-arabic-rtl.md).

- **I18N-01** No user-facing text hard-coded once a second language is likely. Keys describe meaning.
- **I18N-02** Allow 30–50% growth, and more for short labels. Test German and Arabic.
- **I18N-03** Set `lang` and `dir` on the document, and change both together.
- **I18N-04** Layout uses logical properties, so the sidebar, drawers, progress and chevrons mirror.
- **I18N-05** Do not mirror phone numbers, code, media controls, logos, or charts with a time axis unless local practice does.
- **I18N-06** Wrap mixed-direction values in `<bdi>` or `dir="auto"`. An English company name inside Arabic text must not scramble punctuation.
- **I18N-07** User-entered text fields use `dir="auto"`; email, URL and phone fields stay LTR.
- **I18N-08** Let users choose digits (123 or ١٢٣) and calendar (Gregorian or Hijri) where the market expects it.
- **I18N-09** Week start, weekend, name order, address and paper size follow the region.
- **I18N-10** Sort with a locale-aware collator.
- **I18N-11** Language is separate from country and currency. Never guess language from IP alone.
- **I18N-12** The language menu lists names in their own language: العربية, English, Bahasa Indonesia. No flags.
- **I18N-13** PDFs, emails and exports get the same care: Arabic shaping, direction, and UTF-8 with BOM for CSV opened in Excel.

## Go deeper in the library

`python3 scripts/library.py show ID`, only for what the task needs:
0413 better-accessibility · 0403 accessibility-engineering · 0189 keyboard-navigation-tester · 0433 contrast-checker · 0271 accessible-animation · 0443 inclusive-design · 0366 mobile-native · 0365 responsive-units · 0397 react-native-best-practices · 0369 flutter-expert · 0354 swiftui-patterns · 0367 android-jetpack-compose-expert · 0417 ios-accessibility-localization
