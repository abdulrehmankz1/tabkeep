# E2E report (partial) - emulator-5556, 2026-12-09

Status: **stopped early on request**. The coordinator paused the run so the owner can compare Home design options. Product changes landed in the middle of the run (udhaar only in People, Home daily chart). The design-dependent checks will be redone later.

Screenshots: `C:\Users\User\AppData\Local\Temp\claude\s\934816500273\scratchpad\e2e\` (scratch, not kept in the repo).
Device state at stop: font_scale 1.0, wifi on, app on Home, dark theme, English.

## Seeded data so far (through the real UI)

The data was seeded through the real UI. A driver script tapped the keypad and the date picker, typed with `adb input text`, and pasted Urdu and emoji text from the clipboard. The seeding stopped after 6 expenses, because a hot reload replaced the Add sheet:

| # | Amount | Category | Date | Note |
|---|---|---|---|---|
| 1 | 300 (typed as `150+75*2`) | Food | today | `Chai paratha, eggs & yogurt (jqgyp)` (descenders) |
| 2 | 20 | Food | today | `x` (1 char) |
| 3 | 2,50,000 | Rent | 1 Dec | Flat rent December plus advance |
| 4 | 1,850 | Medicine (custom category) | 6 Dec | empty (falls back to the category name) |
| 5 | 450 | Transport | 8 Dec | Careem to office |
| 6 | 3,200 | Bills | 4 Dec | K-Electric bill |

The expected December spend is 2,55,820 and today's is 320. Home shows exactly these numbers (`31_home_udhaar_removed_chart.png`).
No people or udhaar entries have been added yet. These are still to do: the remaining 25 expenses from the seed plan (`seed_exp.py`), plus 6 people and 25+ udhaar entries.

## Results

| Item | Result | Screenshot | Notes / fix |
|---|---|---|---|
| Home empty state | PASS | 00_start.png | |
| People empty state | PASS | 01_people_empty.png | |
| Back on People tab returns to Home | PASS | (ui dump a6) | |
| Old centre Add sheet (Expense / I gave / I got) | PASS, then REMOVED | 10_addsheet.png | Replaced by the product change below |
| Add expense layout | PASS | 12_datepicker.png (background), 15_expr.png | |
| Keypad expression `150+75*2` = 300, operator precedence | PASS | 15_expr.png | |
| Date picker sheet opens, month nav, day select (6 Dec, 1 Dec) | PASS | 12_datepicker.png | Possible issue: future days can be picked (no maxDate). Not changed |
| Note input: focus, descenders, keypad hides, Save stays visible above the keyboard | PASS | 16_note_kbd.png | |
| Rapid double tap on Save makes no duplicate | PASS | 17_home_after_save (dump: 1 entry) | |
| Category grid sheet | PASS (minor) | 18_catgrid.png | Row 2 tiles are slightly wider and taller than row 1, because "New category" wraps. Cosmetic, left alone (no restyling for now) |
| New category: over-max name (27 chars) shows an error and disables Save | PASS | 20_newcat_max.png | The preview cuts the text off without an ellipsis (cosmetic) |
| Custom category "Medicine" (pill icon) created, selected and shown in the tiles | PASS | 22_after_newcat (dump) | |
| Home filled: spend hero and recent grouped by day | PASS | 31_home_udhaar_removed_chart.png | |
| Home: udhaar removed (no BalancePair, no "Who owes you") | PASS | 31_home_udhaar_removed_chart.png | |
| Centre + opens Add expense directly | PASS (ui dump) | 31 dump: `Add expense` label | |
| Home daily chart (120 high) | UNTESTED | - | The code is in and tsc and tests are green. The running bundle had not picked up the change when the run stopped |
| Reports (spending only), People I gave / I got buttons, Person detail, udhaar flows, dialogs, Account, language, theme, font scale 1.3, offline | UNTESTED | - | Paused |

Counts: 16 PASS, 0 FAIL, 6+ areas untested.

## Code changes made in this run

Product change: udhaar lives only in People.
- `app/(tabs)/index.tsx`: removed the BalancePair and the "Who owes you" card. Home is now the spend hero, the daily chart and the recent expenses. The empty state now depends on expenses only.
- `app/(tabs)/reports.tsx`: removed the Udhaar segment, the UdhaarStats block, the people list and the SegmentedUnderline. Reports is now spending only.
- `app/report-detail.tsx`: removed the "Udhaar outstanding" row from the report and its share image.
- `app/(tabs)/_layout.tsx` and `src/components/ui/BottomNav.tsx`: the centre + pushes `/add-expense` (with a 400 ms debounce). Its a11y label is `nav.addExpense`. Removed `addOpen` and the hidden coin state.
- `app/(tabs)/people.tsx`: added "I gave" and "I got" buttons under the BalancePair. They open `/add-transaction?direction=…` with the person picker.
- Deleted `src/components/ui/AddSheet.tsx`, `src/components/reports/UdhaarStats.tsx` and `outstandingWordKey`. Removed the keys that are no longer used, in both en and ur (`nav.add.*`, `home.whoOwesYou/allPeople/nobodyOwes`, `reports.seg.spending/udhaar/udhaarAllTime/people/allSettled/given/receivedBack/outstanding/netIn/netOut/detail.outstanding`). The empty-state copy no longer mentions udhaar.
- Home and Reports skeletons (now `HomeSkeleton` and `ReportsSkeleton` in `src/components/skeleton/ScreenSkeletons.tsx`, built on `Skeleton.tsx` and `useScreenStatus.ts`): dropped the pair and segment placeholders.
- Tests: `uiKit` dropped the AddSheet test. `homeReportsI18n` now asserts that the Home and Reports copy has no "udhaar", and adds `barHeight` checks for custom heights.
- `docs/LAYOUT_V3.md`: added the note "Decision: udhaar only in People".
- Checked: History, expense-list and the expense PDF read only the expenses store, so udhaar never enters spending totals.

Home daily chart:
- `DailyStrip` takes an optional `height`, and `barHeight(total, max, height)`. Home renders it at 120 high under the hero, for this month's spending only. Tapping a bar shows that day's amount and an "Open" button. Today is outlined. An empty month shows a flat baseline.

Checks: `npx tsc --noEmit -p .` is clean. These suites pass: jest `uiContract`, `uiKit`, `homeReportsI18n` and `i18n` (parity).

## Revised checklist for the resume

- Replace "Home == People == Reports totals" with: spend totals on Home, Reports, History and expense-list do not change when udhaar entries are added or removed.
- Check People totals against the sum of the Person detail balances, using the seeded udhaar.
- Finish the seed list in `seed_exp.py`. Then add 6 people and 25+ udhaar entries from the People tab buttons. Add 2 bin/restore and 1 delete.
- Seeding tips: the Expo dev "Tools" gear sits over the keypad "+" key, so tap "+" on its left edge. Urdu and emoji go in through clipboard paste, from a local helper page in Chrome.
