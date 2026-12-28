# TabKeep E2E + visual QA, round 3

Device: emulator-5556 (1344x2992), dev client on Metro :8085, light mode, English, font scale 1.0.
Screenshots: `C:\Users\User\AppData\Local\Temp\claude\s\934816500273\scratchpad\e2e3\` (448x997 downscales).
Run was time-boxed (~45 min on a slow emulator; a cold start takes ~2.5 min), so the recent-change items came first and large parts of plans A/B/C were not reached.

## Results

| Area | Item | Mode | Result | Note |
|---|---|---|---|---|
| Recent 1 | Food icon is fork-and-spoon in Add expense tiles, More sheet, icon picker | Light/EN | FAIL -> FIXED | It showed a cup (persisted default had `coffee`), and iconoir `Cutlery` is a wine glass and fork. Fixed (bug 2, 3). `add1.png`, `more1.png`, `newcat1.png` |
| Recent 1 | New category (name, icon, colour, Add) | Light/EN | PASS (after fix) | A "'QA Test' already exists" error showed while the sheet closed. Fixed (bug 4). `newcat3.png` |
| Recent 1 | Rename a custom category keeps old expenses linked, totals unchanged | Light/EN | PASS | Home Recent showed "QA Renamed", total stayed Rs. 3,01,952. The save spinner took ~20 s on the emulator. `home_ren.png` |
| Recent 1 | Delete an in-use custom category (confirm + Delete) | Light/EN | PASS | The dialog text is clear. The expense stays visible with the neutral tag icon, totals unchanged. `catdel_conf.png`, `resume1.png` |
| Recent 1 | Reversible rename of a default category | Light/EN | NOT RUN | Out of time |
| Recent 2 | People skeleton matches the layout and cross-fades | Light/EN | PASS | `ppl_c.png` vs `ppl_d.png` |
| Recent 2 | Reports skeleton | Light/EN | PASS (minor) | The skeleton summary card is ~28 dp taller than the real card, so content jumps a little. `g_rep.png` |
| Recent 2 | Home skeleton | Light/EN | NOT CAUGHT | The splash covers it on cold start |
| Recent 2 | Person detail skeleton | Light/EN | PASS | Caught mid-cross-fade, layout matches. `pd_a.png` |
| Recent 2 | Skeleton -> content cross-fade | Light/EN | FAIL -> FIXED | Native crash on the first launch (bug 1) |
| Recent 3 | Press highlight, Reports "Spend by category" | Light/EN | PASS | The highlight stays inside the rounded card. `rep_after.png` |
| Recent 3 | Press highlight on Home Recent, People, person timeline, Account rows | Light/EN | NOT VERIFIED | screencap latency (~1 s) missed the press state. Person timeline long-press opens the entry sheet correctly |
| Recent 4 | Person detail after adding an entry: card complete, padding equal, buttons not overlapping | Light/EN | PASS (after fix 5) | `r2_pd_scroll.png` |
| Recent 5 | Reveal animations settle (no offset content) | Light/EN | FAIL -> FIXED | People list header and first row were stuck ~25 dp up, and timeline rows had uneven padding (bug 5). `g_ppl2.png` before, `g_r2.png` / `g_r2pd.png` after |
| A | Home | Light/EN | PASS | Ribbon chips wrap. Daily average showed paisa "Rs. 30,195.20": fixed (bug 6) |
| A | People list, search pill, segments All/They owe/I owe | Light/EN | PASS (after fix 5) | `g_ppl3.png` |
| A | Person detail | Light/EN | PASS (after fix 5) | |
| A | Add entry (I got) | Light/EN | PASS | The live "owes you Rs. 2,000" preview is correct. `r2_pd_after.png` |
| A | Add expense | Light/EN | PASS | `add1.png` |
| A | Reports (month view) | Light/EN | PASS | Prev/next month not run |
| A | Expense detail/edit, Expense list, Report detail, History, Account, Profile, Theme, Language, Currency, Backup, Bin, About, Calculator, Log sheets, Add person | Light/EN | NOT RUN | Out of time |
| B | Keypad expression 12+30 = 42 | Light/EN | PASS | `add_1230.png` |
| B | Empty Save | Light/EN | PASS | Save is disabled and grey (no message) |
| B | Save a valid expense updates Home total and Recent | Light/EN | PASS | 3,01,910 -> 3,01,952, 43 -> 44 entries. `g_save.png` |
| B | I got entry updates the person's balance but not Home/Reports totals | Light/EN | PASS | Home still 3,01,952. `home_after_udhaar.png` |
| B | Delete entry: confirm dialog, Delete | Light/EN | PASS | The balance went back to Rs. 2,500. `pd_delconf.png`, `pd_deleted.png` |
| B | Pull-to-refresh (People) | Light/EN | PASS | The spinner shows. `ppl_f.png` |
| B | Edit/bin/restore expense, add person, WhatsApp, share sheet, search typing, Home pull-to-refresh | - | NOT RUN | Out of time |
| C | Dark, Roman Urdu, font scale 1.3 | - | NOT RUN | Out of time. Theme, language and font scale were never changed |
| D | logcat ReactNativeJS:E | - | PASS | No JS errors after the fixes. One native FATAL (bug 1) before the fix |

## Bugs fixed

1. **App crash after the skeleton cross-fade** (`java.lang.AssertionError` in `SurfaceCompatMountingManager.overridePropsReadableMap`). `SkeletonSwap` used `ghost && { opacity: fade }`, so once the fade ended the natively animated `opacity` prop was removed (sent as null). It also reset `fade` to 0 after the animation, which could leave content at 0 opacity. Fix: always pass a numeric opacity, and reset `fade` before each fade starts. `src/components/skeleton/Skeleton.tsx`
2. **Food icon showed a cup on existing installs.** Defaults seeded while Food used `coffee` were persisted with that icon. Fix: `CATEGORY_DEFAULTS_VERSION` is now 2, and a v1 -> v2 migration moves a builtin Food still on `coffee` to `utensils` without re-seeding deleted defaults. Test added. `src/lib/categories.ts`, `src/store/useCategoriesStore.ts`, `src/__tests__/categories.test.ts`
3. **The `utensils` glyph was not fork-and-spoon** (iconoir `Cutlery` = wine glass + fork). Fix: a small fork-and-spoon SVG glyph. `src/components/icons.tsx`
4. **The new-category sheet flashed "already exists" after a successful add** (live validation re-ran against the updated list). Fix: `saved` flag. `src/components/CategoryPicker.tsx`
5. **Reanimated `entering` (FadeInUp) animations got stuck part-way** on the People list (section head + first row) and person timeline rows, leaving content offset and padding unequal. Fix: switched these rows to the core-Animated `RevealView` (keeps the reanimated `exiting`). `app/(tabs)/people.tsx`, `src/components/people/PeopleListRow.tsx`, `src/components/people/PersonTimeline.tsx`
6. **Daily average / Per day showed paisa** (Rs. 30,195.20). Fix: rounded to whole rupees. `app/(tabs)/index.tsx`, `app/(tabs)/reports.tsx`

Re-verified after a cold start: R2-1, R2-2, R2-6, R2-8 (`s22.png`, `navs2.png`, `s27.png`). R2-4/R2-5 were not re-screenshotted after the fix.

End state: theme Light, language English, font_scale 1.0. Test expense "QA e2e" was binned and restored (still present from round 1).

Checks: `npx tsc --noEmit` clean. eslint on the touched files is clean. Jest: categories, screenSkeletons, peopleTimeline, homeReportsI18n and e2eDataExpenses pass (110 tests).

## Open / observations

- Bills and Other both use the `zap` icon (`src/lib/categoryMeta.ts`), so the two tiles look identical. Changing it needs a design choice and a migration for persisted defaults.
- The Home ribbon and Reports bar colours are rank-based, not the category colour (Food is teal on Home but amber in `CATEGORY_META_LIGHT`). Check whether this is intended.
- The Reports skeleton summary card is taller than the real card (small jump on swap). `src/components/skeleton/ScreenSkeletons.tsx`
- Other screens still use reanimated `entering` (`reports.tsx`, `report-detail.tsx`, `ExpenseDayList.tsx`, `DailyStrip.tsx`, `DailySpending.tsx`, `LogRowCard.tsx`, etc.). None looked stuck in this run, but they could show the same problem as bug 5.
- The People subtotal shows "+ Rs. 0" for a moment before counting up.
- Renaming a category takes ~20 s on the emulator (it renames the matching expenses one by one).
- Test data left behind: expense "QA e2e" Rs. 42 (category "QA Renamed", which was then deleted). The test category itself was deleted. The added udhaar entry was deleted.

---

# Round 2

Device: emulator-5556, dev client on Metro :8085. Screenshots (448x997): `C:\Users\User\AppData\Local\Temp\claude\s\934816500273\scratchpad\e2e4\` (contact sheets `s1.png` ... `s27.png`).
Time-boxed (~75 min with 6 cold starts of ~2 min each), so plan items 4 and 6 were mostly skipped.

## Results

| # | Item | Mode | Result | Note / screenshot |
|---|---|---|---|---|
| 0 | Reports daily bars + category bars after first open | Light/EN | FAIL -> FIXED | Bars stayed at 0 height/width (empty chart) until the month was changed (bug R2-1). `s2.png`, `s3.png` -> `s5.png` |
| 0 | Bottom nav active pill | all | FAIL -> FIXED | The pill stayed on Home after switching tabs, and the active tab had none (bug R2-2). `l_home.png`, `navs.png` -> `navs2.png` |
| 0 | Reports category % count-up | Light/EN | FAIL -> FIXED | All rows showed "0%" after cold start (bug R2-3). `nav3.png` |
| 1 | Dark: Home | Dark/EN | PASS | `s7.png` |
| 1 | Dark: People | Dark/EN | PASS | First open showed the skeleton ~10 s (slow emulator + sync). `s7.png`, `s8.png` |
| 1 | Dark: Person detail | Dark/EN | PASS | `s8.png` |
| 1 | Dark: Add expense + keypad | Dark/EN | PASS | `s9.png` |
| 1 | Dark: Reports | Dark/EN | FAIL -> FIXED | Empty bars after the theme switch (R2-1). `s9.png`, `D_rep4.png` |
| 1 | Dark: Account | Dark/EN | PASS | `s11.png` |
| 1 | Dark: ConfirmDialog (Move to bin) open + Cancel | Dark/EN | PASS | `D_confirm.png`, `s12.png` |
| 1 | Dark: bottom sheet | - | see 3 | Tested at font scale 1.3 in light |
| 2 | Roman Urdu: Account, Home, People | Dark/UR | PASS (after fix) | People segment "Unhon ne dene 8" wrapped to 2 lines (bug R2-4). `s18.png` |
| 2 | Roman Urdu: Person detail, Add expense, Reports | Dark/UR | PASS | Tab labels fit. `s19.png`, `s20.png` |
| 3 | Font 1.3: Home | Light/EN | PASS | Chips wrap to 3 rows, fine. `s21.png` |
| 3 | Font 1.3: People | Light/EN | PASS (after fix) | Row subtitles wrapped ("Last entry 20 / Nov"), fixed (R2-5). Subtotal showed "+ Rs. 0" for >10 s before updating. `s21.png`, `s22.png` |
| 3 | Font 1.3: Reports | Light/EN | PASS | Bars and colours OK after fixes. `s22.png` |
| 3 | Font 1.3: Person detail | Light/EN | PASS (minor) | "Share statement" wraps to 2 lines (still inside the pill). `s23.png` |
| 3 | Font 1.3: Add expense + light keypad | Light/EN | PASS | Number keys darker than operator keys, both readable. `s23.png` |
| 3 | Font 1.3: Account | Light/EN | FAIL -> FIXED | Email wrapped to 3 lines in the profile card (R2-6). `s23.png` -> `s27.png` |
| 3 | Font 1.3: option sheet (person "...") open / tap outside | Light/EN | PASS | `s26.png` |
| 3 | Option sheet drag-down to dismiss | Light/EN | FAIL (open) | `adb input swipe` on the grab handle and title (250-800 ms, 550-650 px) did not move or close the sheet. `F_s_drag3.png`, `F_s_drag4.png` |
| 5 | Move expense to Bin, restore from Bin | Dark/EN | PASS | Total 3,01,952 -> 3,01,910 -> 3,01,952, 44 entries. `s13.png`, `D_bin_empty.png` |
| 5 | Bills/Other same icon | - | FIXED | R2-7 |
| 5 | Home chips follow category colour | - | FIXED | R2-8. Reports bars changed to match. |
| 5 | Reports skeleton taller than real card | - | NOT A BUG (data) | The skeleton reserves the trend line; the real card has no trend when last month has no data, so it is ~26 dp shorter. With a trend line they match. |
| 5 | Edit expense, add person with phone, WhatsApp chooser, share statement options, rename default category | - | NOT RUN | Out of time |
| 4 | Secondary screens (Profile, Currency, Backup, About, Calculator, Log sheets, History, Expense list, Report detail) | - | NOT RUN | Only Theme, Language, Bin and Expense detail were seen (PASS) |
| 6 | Press highlight clip | - | NOT RUN | |
| 7 | logcat ReactNativeJS:E | - | PASS | No JS errors apart from the known "hasn't mounted yet" warning |
| - | Deep-linked screens (`tabkeep:///bin`, `tabkeep:///theme`) | Light+Dark | FAIL (open) | The screen is laid out without the top safe-area inset (back chevron on the status-bar clock) until the first touch, then jumps down. In-app navigation is fine. `D_bin.png`, `s15.png` |

## Bugs fixed

- **R2-1 Reports bars empty.** Reanimated layout animations (`width` %, `height`) were left at their first-render value: after a native-driven core `Animated` animation finished (skeleton cross-fade, reveals) the reanimated props were reverted. Fix: `SkeletonSwap` keeps one numeric animated opacity node (no swap between an Animated node and `1`, so no detach commit), and the two bar components now use core `Animated` (JS driver) instead of reanimated. `src/components/skeleton/Skeleton.tsx`, `src/components/reports/AnimatedBar.tsx`, `src/components/reports/DailyStrip.tsx`
- **R2-2 Bottom nav pill stuck on the old tab.** Same cause (reanimated opacity/scale reverted to first-render values). Fix: `NavTab` pill and icon lift use core `Animated` with the native driver. `src/components/ui/BottomNav.tsx`
- **R2-3 Reports % stuck at "0%".** The rAF count-up could stop before reaching the value. Fix: a timeout guard sets the final value. `src/components/motion/useRevealCount.ts`
- **R2-4 People segment label wrapped** in Roman Urdu. Fix: `numberOfLines={1}` + `adjustsFontSizeToFit` (min 0.8). `src/components/people/kit.tsx`
- **R2-5 People row subtitle wrapped** at font scale 1.3. Fix: single line. `src/components/people/PeopleListRow.tsx`
- **R2-6 Account email wrapped to 3 lines** at font scale 1.3. Fix: single line, middle ellipsis. `app/(tabs)/account.tsx`
- **R2-7 Other used the Bills bolt icon.** Fix: Other uses `tag`; `CATEGORY_DEFAULTS_VERSION` 3 migrates a builtin Other still on `zap` (Food `coffee` fix now only runs for version < 2). Test added. `src/lib/categoryMeta.ts`, `src/lib/categories.ts`, `src/store/useCategoriesStore.ts`, `src/__tests__/categories.test.ts`
- **R2-8 Home ribbon/chips used rank colours.** Fix: optional `color` on `CategorySplitItem`; Home passes the resolved category colour, `LabRibbon` uses it (falls back to rank tone). Reports "Spend by category" bars now pass the same colour so both screens agree. `src/components/charts/CategorySplit.tsx`, `src/components/charts/lab/LabRibbon.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/reports.tsx`

Re-verified after a cold start: R2-1, R2-2, R2-6, R2-8 (`s22.png`, `navs2.png`, `s27.png`). R2-4/R2-5 were not re-screenshotted after the fix.

End state: theme Light, language English, font_scale 1.0. Test expense "QA e2e" was binned and restored (still present from round 1).

Checks: `npx tsc --noEmit` clean, eslint clean on all touched files, full jest run 79 suites / 1499 tests pass.

## Open

- **Reanimated + core Animated conflict (systemic).** Any other reanimated `useAnimatedStyle` that animates after mount can be reverted the same way (e.g. `useSelectionProgress` users: `Chip`, `SegmentedUnderline`, `TextField` focus ring; `LabRibbon` clip; `AddCoin`). They looked right in this run, but the safe fix is to stop mixing the two libraries for persistent end states (move these to core Animated, or set reanimated's static flags, which needs a native rebuild).
- Bottom sheet drag-to-dismiss did not respond to adb swipes (`src/components/ui/BottomSheet.tsx`, PanResponder on the drag zone). Verify by hand on a device.
- Deep-link screens without top inset until first touch (see table). Native/safe-area timing; deep links only.
- Custom "Medicine" has the same amber as Food, so with category colours the two ribbon segments look alike. Data/design choice, not code.
- Roman Urdu: person detail still shows "December 2026" and "2 entries" in English while Home shows "Disambar".
- `report-detail.tsx` charts still use rank colours.
- The first tap after a few seconds idle was sometimes ignored on the emulator (menu "...", Bin Restore). Probably the emulator; not reproduced on purpose.

---

# Round 3

Device: emulator-5556, dev client on Metro :8085, light mode, English, font scale 1.0. Screenshots (448x997): `C:\Users\User\AppData\Local\Temp\claude\s\934816500273\scratchpad\e2e5\`.

**The emulator was badly overloaded this round.** Guest CPU was ~95-140% `sys`, `android.hardware.sensors-service.multihal` used ~46% CPU, and memory was nearly full. A tap took 10-40 s to register, and the first tap after a pause was usually dropped. Cold starts took 3-6 min: one was killed by an ANR ("failed to complete startup"), and one crashed natively (SIGSEGV in `MountingCoordinator::pullTransaction` on the JS thread, ~3.5 min after start; it did not recur on the next launch with the same code). Late in the run the app stopped taking touches entirely, and an `input text` put Android into key-navigation focus (back chevron highlighted). So most of the plan could not be run. I did not mark anything PASS without a screenshot.

## Results

| # | Item | Result | Note / screenshot |
|---|---|---|---|
| 1 | Keypad 12+30 | PASS | Shows "12 + 30" and "Rs. 42", and Save becomes "Save Rs. 42 · Food". `b5_s.png` |
| 1 | Save with amount 0 | PASS | Save is disabled (grey) and nothing happens. `b3_s.png` |
| 1 | Preset Rs. 100 | PASS | Amount 100, chip selected. `b6_s.png` |
| 1 | More sheet + New category editor | PASS | Default colour picks an unused palette slot (Colour 6). The sheet shrinks above the keyboard and Add stays visible. `b7_s.png`, `b9_s.png`, `b10_s.png` |
| 1 | Add category "QATmp" | FAIL -> FIXED | '"QATmp" already exists' flashed while the save spinner ran (R3-2). It is then selected in the tiles and on Save. `b12_s.png`, `b14_s.png` |
| 1 | Add expense keypad contrast (light) | FAIL -> FIXED | Function keys (÷ × − + ⌫) were lighter (`bgSurfaceAlt` #E9EBE6) than the number keys (#DDE0D7) (R3-1). After the fix all keys use the same tone. `c1.png` -> `k3_s.png` |
| 1 | Layout right after the keyboard closes | PASS (transient) | The first frame still had the keyboard-shrunk layout (keypad over the category grid); it was correct ~8 s later. `b13_s.png` -> `b14_s.png` |
| 1 | Date/time chips, note, Save valid -> Home Recent/total, edit, Bin/restore | NOT RUN | The app stopped taking touches (date chip tapped 3x with no response; JS thread busy) and had to be relaunched. After that, digits and the note tap were lost. No test expense was saved. |
| 0 | Home ribbon + Rent readout bar | FAIL -> FIXED | After the round-2 build the ribbon was empty (blank gap under the total) and the readout bar showed only a dot at "85%" (R3-3). `a2_s.png` -> `h1_s.png` |
| 2 | People flows (add person, I gave/I got, edit/delete entry, search, segments, WhatsApp, share, live link) | NOT RUN | Environment (above) |
| 3 | Rename default category / delete custom category | NOT RUN | The throwaway category "QATmp" (Shopping cart icon, Colour 6) was created and is still there with no expenses. Delete it in More > long-press. |
| 4 | Secondary screens | NOT RUN | Environment |
| 5 | Press-highlight clip | NOT RUN | The pressed "New category" tile (`b8_s.png`) looked fine |
| 6 | R2-3 / R2-4 / R2-5 re-screenshot | NOT RUN | Environment |
| 6 | "Medicine" shares Food's amber | NOT A CODE BUG | "Medicine" is a stored custom category with an explicit colour. The picker already skips colours used by customs (QATmp got Colour 6). Changing it means editing user data, so I left it. |
| 6 | report-detail uses rank colours | FIXED (code, not seen on device) | R3-4 |
| 6 | Roman Urdu month names on Person detail | FIXED (code, not seen on device) | R3-5. "entries" stays: Roman Urdu uses "entry/entries" as a loanword everywhere (`people.ts`, `reports.ts`). |
| 7 | Bottom sheet drag-to-dismiss | NOT TESTABLE this run | Code review: `BottomSheet.tsx` uses a PanResponder on the drag zone (handle + title) with only `onMoveShouldSetPanResponder` (dy > 6, mostly vertical). Release closes when dy > 96 or vy > 0.9, and `offset` is native-driven (`setValue` on move). The logic looks right. The likely reason adb swipes did nothing in R2 is that the drag zone never becomes the responder on touch start, so the claim depends on move negotiation, which slow, coarse `input swipe` events may miss. A possible hardening (not applied, untested): add `onStartShouldSetPanResponder: () => true` on the drag zone (no tappable children there). Check by hand on a device. |
| 8 | logcat ReactNativeJS:E | PASS | No JS errors besides the known "hasn't mounted yet" warning. Native: 1x SIGSEGV (Fabric `pullTransaction`, under load) and 2 startup ANRs (system overload; messaging app ANR'd too). |

## Bugs fixed

- **R3-1 Keypad function keys lighter than number keys (light mode).** They used `bgSurfaceAlt`. All keys now use `colors.key`; dark mode had both equal already. `src/components/NumericKeypad.tsx`
- **R3-2 "already exists" flash after adding a category.** The store updates (and re-validates the name against the new list) before `saved` is set. The duplicate error is now also hidden while saving. `src/components/CategoryPicker.tsx`
- **R3-3 Home ribbon invisible and readout bar stuck at a dot.** This is the open systemic issue from R2: the reanimated `reveal` clip width and the `fill` width were reverted to their first-render value (0). `reveal` and `fill` now use core `Animated` (JS driver), like the R2 bar fix. The segment widths stay on reanimated, since their first value is already correct. Verified on a cold start. `src/components/charts/lab/LabRibbon.tsx`
- **R3-4 report-detail used rank colours.** It now passes the resolved category colour to `LabRibbon` and `CategoryBarRow`, like Home/Reports. `app/report-detail.tsx`
- **R3-5 Roman Urdu long months on Person detail were English.** `dates.monthLong` (ur) now matches `reports.monthLong` (Janwari, Farwari, Sitambar, Aktoobar, Navambar, Disambar). `src/i18n/locales/ur/dates.ts`

Checks: `npx tsc --noEmit` clean, eslint clean on touched files, full jest 79 suites / 1499 tests pass.

## Open

- Everything marked NOT RUN above needs a rerun on a healthy emulator or device. The heavy flows (edit expense, People entries, rename a default category, secondary screens, press-highlight clip) are still untested after three rounds.
- The first tap after a pause is often dropped (seen in all three rounds), and deep-linked screens miss the top inset until the first touch. Both could share a cause in the app (the first touch triggers a re-layout or is consumed) rather than the emulator. Worth checking on a real device.
- Other reanimated `useAnimatedStyle` users that animate from a different first value (R2 list: `Chip`, `SegmentedUnderline`, `TextField` focus ring, `AddCoin`, `LabRibbon` segment lift/fade) can still be reverted.
- Test data: custom category "QATmp" (no expenses) left behind. Round 1's "QA e2e" Rs. 42 is still there.

End state: theme Light, language English, font_scale 1.0 (these were not changed this round). The app was left on Add expense with nothing saved.

---

# Round 4

Device: emulator-5556 (fresh cold boot, responsive: taps registered in 1-3 s), dev client on Metro :8085, light mode, English, font scale 1.0. Screenshots (448x997): `C:\Users\User\AppData\Local\Temp\claude\s\934816500273\scratchpad\e2e6\`.

**Someone else was driving the same emulator during this run.** `dumpsys input` showed touch events every 1-5 s while I sent nothing (about 11:23-11:30). In that window the app went from Reports to Rent's expense list, a long-press opened "Move to bin?" for "Biryani lunch" (I tapped Cancel), and a person entry "I gave Rs. 800 · test" was typed and saved to "test" (now owes Rs. 10,300). The notification shade was also open when I started, and once Add expense reopened by itself right after a save (b4 -> b5). I stopped sending input until it went quiet. Results below only count steps I drove and saw on a screenshot. Also, **Fast Refresh was OFF** in the dev menu, so code edits only show after Reload.

## Results

| # | Item | Result | Note / screenshot |
|---|---|---|---|
| 1 | Save expense 250 Food "Round4 chai" | PASS | Top of Recent, total 3,01,952 -> 3,02,202, 44 -> 45 entries. `sh2`, `sh3` |
| 1 | Edit -> 300, Transport, "Round4 bus" | PASS | Detail and Home show the new values, total +50. `sh4`, `sh5`, `c8` |
| 1 | Move to Bin, then Restore | PASS | Total back to 3,01,952, then 3,02,252 after Restore. Bin list and empty state look right. `d1`, `d2`, `e3`, `e4`, `sh7` |
| 1 | Add expense reopened after Save | NOT REPRODUCED | Happened once (b5, b6). Edit-save went back cleanly (`sh5`). It is probably the outside input above. |
| 2 | Add person with phone | PASS | `f3`, `f4` |
| 2 | I gave 1000 / I got 400 -> owes 600 | PASS | Live hint "owes you Rs. 600" while typing. `sh8`, `sh9` |
| 2 | Edit entry (400 -> 500) / delete entry | PASS | Balance 500, then 1,000 after delete. `sh11`, `g7`, `g8` |
| 2 | People subtotal changes, Home/Reports do not | PASS | They owe 31,250 -> 32,250. Home and Reports stay at 3,02,252. `i1`, `k1` |
| 2 | Search / All, They owe, I owe segments | PASS | `sh15`, `sh16` |
| 2 | Remind on WhatsApp | PASS | Opens `wa.me/923001234567?text=...` in Chrome (WhatsApp is not installed). Backed out; nothing was sent. `h1` |
| 2 | Share statement sheet / Live link sheet | PASS (render) | `sh12`, `h5` |
| 3 | Rename default category, delete QATmp | NOT RUN | Out of time after the interference |
| 4 | Expense detail, Bin, Currency, Expense list, Reports prev/next | PASS | November shows an empty card; "next" is disabled on the current month. `c1`, `e3`, `sh21`, `sh19`, `sh18` |
| 4 | Reports header | FAIL -> FIXED | R4-1. `k1crop` -> `k7` |
| 4 | Profile, Theme, Language, Backup, About, Calculator, Log sheets, History, Report detail | NOT RUN | Time |
| 5 | Press highlight: Home Recent row, timeline entry, Reports category row | PASS | Fades or highlights edge to edge with no clipping (`sh20`, `sh10`, `sh19`). On a pressed Reports row the empty bar track has the same grey as the highlight, so it disappears (minor). |
| 5 | Press highlight: Account rows | FAIL -> FIXED | R4-2. `p12crop`, `p14crop` -> `p15crop` |
| 5 | Press highlight: People rows | NOT CAPTURED | Long-press opens "Move to bin?" directly (cancelled). The capture missed the pressed frame. |
| 6 | Light keypad (all keys one tone) | PASS | R3-1 confirmed. `b1` |
| 6 | Home ribbon after cold start / reload | PASS | `sh1`, `k6` |
| 6 | Reports percent labels | PASS | 85% / 3% / 2% / <1%. `k2` |
| 6 | Roman Urdu filter label, row subtitle at 1.3, month names | NOT RUN | Time |
| 7 | logcat ReactNativeJS:E | PASS | No errors |

## Bugs fixed

- **R4-1 Reports header had no "Reports" title, and the month switcher was off-centre.** The switcher label's `flexGrow: 1` made the switcher fill the whole header (Yoga grows into the available width). The title shrank to 0 and the pill overflowed the right margin by 12 dp (left inset 32, right 8). Fix: a `compact` prop on `MonthSwitcher` (label does not grow), used by the Reports header. It now matches `design-v3/c/05-reports.png`. `src/components/ui/MonthSwitcher.tsx`, `app/(tabs)/reports.tsx`
- **R4-2 Pressed Account/settings rows shrank inside the card.** `Row` passes `scaleTo={1}`, but on device the pressed row was drawn at ~0.985 scale (the Card press value). This left white slivers at the card edges and moved the content ~7 px. It is another case of the reanimated style problem. Fix: `PressableScale` does not attach the animated style when there is nothing to animate (`scale === 1 && dimTo === 1`). `src/components/motion/PressableScale.tsx`

Checks: `npx tsc --noEmit` clean, eslint clean on touched files, jest 81 suites / 1510 tests pass.

## Open

- The underlying reanimated problem (an animated style showing another instance's or a stale value) is still there for every animated user. R4-2 only avoids it where the animation is a no-op.
- On a pressed settings row the icon tile has the same colour as the highlight, so the tile disappears (minor).
- Test data: "Round4 bus" Rs. 300 (Transport) and person "Round4 Person" (Rs. 1,000) were added. Outside input added "I gave Rs. 800" to "test". "QATmp"/"QA Renamed" and "QA e2e" are still there.
- Still untested: renaming a default category, the remaining secondary screens, Roman Urdu / font 1.3 re-checks, drag-to-dismiss.

End state: theme Light, language English, font_scale 1.0 (none were changed). The app is on the Account tab.

---

# Round 5

Device: emulator-5556, dev client on Metro :8085, light mode, English, font scale 1.0. Cold relaunched twice to load the latest code. Screenshots (448x997, raw 1344x2992 next to them): `C:\Users\User\AppData\Local\Temp\claude\s\934816500273\scratchpad\e2e7\`. Margins were measured from the raw pixels (density 3, so 60 px = 20 dp).

**Another actor was active during this run, on both the emulator and the repo.** At about 00:07-00:10 `dumpsys input` showed a continuous motion stream (every ~8 ms) that I did not send. The app was driven to History and the category dropdown was opened. I paused 2x60 s. It happened again at about 00:27: the app went from Home to People > "test" with no input from me, and events were still arriving at 00:28. The repo was also being edited during the run (`CategoryFilterDropdown.tsx`, `Card.tsx`, `ActionButton.tsx`, `ur/*` locales, `uiKit.test.tsx`, new `categoryFilterDropdown.test.tsx` and `buttonSingleLine.test.tsx`, 00:09-00:28). I did not touch those files. Because of this I stopped device testing before the data-changing items (category rename/delete) and the language/font-scale switch.

Capture note: holds were done with `input motionevent DOWN`, then a screencap, then UP/CANCEL. The screencap takes longer than the long-press delay, so rows with a long-press action opened "Move to bin?" / the entry sheet. Each one was cancelled (Bin is still empty, totals unchanged at Rs. 3,02,252). An injected CANCEL can leave a row looking pressed until the next touch. This is a test artefact, not an app bug.

## Results

| # | Item | Result | Note / screenshot |
|---|---|---|---|
| a | Tab scroll reset (Home, People, Reports, Account): scroll, switch tab, return | PASS | `sb1`, `sb2`, `sb3` |
| a | Tap the active tab scrolls to top | PASS (Reports) | `b7` -> `b8` |
| a | Back from a pushed screen also reset the tab to the top | FAIL -> FIXED | R5-3. Account went back to the top after Bin (`q1`). After the fix: Home keeps its position after Expense detail and resets after a tab switch (`sr`). Account keeps its position after About (`sab`). |
| b | People row highlight covers the whole row including the WhatsApp button | PASS | `sf2` (f3) |
| b | Person detail entry, Account row, Reports category row, expense-list row | PASS | Edge to edge inside the rounded card, nothing outside the border. `sg` (g2), `sh1` (h1), `si` (i1), `sj` (j1) |
| b | Home Recent row | PASS (fade) | Dims instead of highlighting, as in R4 (`h2`) |
| b | History row | NOT CAPTURED | Same `ExpenseDayList` row as the expense list (which passed). The capture missed the pressed frame. |
| c | History category dropdown: open, pick Bills (6 entries, Rs. 9,760), sheet closes, All categories resets | PASS | `n2`, `sn` |
| c | Dropdown sheet rows | FAIL -> fixed by the other actor | At first the icon tiles sat flush against the card's left border (`c_sheet.png`). After the other actor's edit to `CategoryFilterDropdown.tsx` (00:09) and a reload, rows have 16 dp padding (`n2`). |
| c | Roman Urdu label fit | NOT RUN | Stopped (see above) |
| d | Gutters: Account, Profile, Currency, Theme, Language, Backup, Bin, About, History cards | PASS | All 20/20 dp (`sp1`, `sp2`, `p_bin`, `sab`) |
| d | Home masthead | FAIL -> FIXED | R5-1. Title at 16 dp, cards at 20 dp: a 4 px jump next to the other tab titles. Now 20 dp (`r1`). |
| d | History month switcher | FAIL -> FIXED (code only) | R5-2. The pill was 12 dp from the edges while the cards are at 20 (`n1`). Not re-verified: the post-reload capture (`p_hist`) landed on an expense instead. |
| e | Add expense with keyboard on Note | PASS | Note fully visible, presets hidden, Save visible and aligned (`sl`). Minor: the "Category" label is half-cut at the top scroll edge. |
| e | Add transaction (I gave / I got) with keyboard on Note | PASS | `sm` |
| f | Expense detail and expense-list cards: equal inner padding, edge-to-edge highlight | PASS | 16/16 dp inside, cards 20/20 dp (`sk`, `si`, `sj`) |
| g | Person detail left/right spacing | PASS | 20/20 dp; entries 17/17 (`g1`) |
| h | Reports header: title and compact switcher fit within margins | PASS | `sb2` |
| R | Profile, Theme, Language, Currency, Backup, Bin, About, Calculator, Log sheets, Report detail | PASS (visual) | `sp1`, `sp2`, `p_bin`, `sab`, `srd`. Minor notes below. |
| R | Rename Bills -> Bills2 and back; delete "QA Renamed" | NOT RUN | Stopped because of the other actor |
| R | Roman Urdu + font scale 1.3 spot check | NOT RUN | Same reason |
| L | logcat ReactNativeJS:E | PASS | Empty |

Minor visual notes (not fixed):
- Log sheets: "Scan many pages" wrapped to two lines while "Enter manually" fits on one (`sp2`). The other actor changed `ActionButton` to `numberOfLines={1}` at 00:22, probably for this.
- Report detail: the gap between the "Top categories" heading and its card is about twice the gap in other sections (`srd`).
- Calculator: operator keys are white and digit keys grey. There is no design reference, so this may be intended.
- I gave / I got: "Amount" is left-aligned at 20 dp. On Add expense it is centred, and the "Category" label sits at 24 dp.
- People: the skeleton stays more than 5 s on the first visit after a cold start (`sf`, f0/f1).
- The icon tile disappears into the pressed highlight on settings/expense rows (known from R4).

## Bugs fixed

- **R5-1 Home masthead gutter 16 dp vs 20 dp.** `src/components/home/Masthead.tsx` (`paddingHorizontal: spacing.screen`). Verified on device.
- **R5-2 History month switcher wider than the cards.** I removed `marginHorizontal: -spacing.sm`. `app/history.tsx`. Not re-verified on device.
- **R5-3 Tab scroll reset also fired when a stack screen was pushed over the tab.** Opening an expense, person, Bin or About and pressing back lost the list position. `useScrollToTopOnBlur` now records the focused tab route key on focus and skips the reset when the tab navigator's focused route has not changed (a push over the tabs). Verified on device. `src/lib/useScrollToTopOnBlur.ts`
- Reports was the only tab ScrollView that showed a vertical scroll indicator. It is now hidden like Home/Account. `app/(tabs)/reports.tsx`

Checks: `npx tsc --noEmit` clean, eslint clean on the four touched files, `scrollReset.test.ts` passes. Full jest: 81/82 suites, 1513/1514 tests. The one failure is `uiKit.test.tsx` "ActionButton ... wraps long labels": it expects no `numberOfLines`, but `ActionButton.tsx` was changed to `numberOfLines={1}` by the other actor (00:22). Not my change. That actor's work is still in progress.

## Open

- Never run on device in five rounds: renaming a default category, deleting "QA Renamed", Roman Urdu + font scale 1.3, and drag-to-dismiss.
- R5-2 still needs a look on device.
- `uiKit.test.tsx` vs `ActionButton.tsx` mismatch (see above).
- Test data unchanged from R4: "QATmp", "QA Renamed", "QA e2e" (Rs. 42), "Round4 bus", "Round4 Person".

End state: theme Light, language English, font_scale 1.0 (none were changed). The app is on Person detail "test" (left there by the other actor).

# Round 7 smoke

Fast smoke test after the move from Reanimated to core Animated (Chip, SegmentedUnderline/PillSegments, TextField, lime Add button, PressableScale, LabRibbon). Device `emulator-5556`, Metro on 8085. Metro was wedged for 9 minutes with no bundle served, so I restarted it; the bundle then built in 39 s. Evidence: `scratchpad/e2e9/*.png`.

## Results

1. Cold start: PASS. Home shows the ribbon card with 6 chips, Today and Daily average tiles, and Recent. No red screen.
2. Bottom nav: PASS. The pill follows each tab, including after 6 rapid taps; no stuck pill. The lime Add button renders fully, shrinks while held, and returns to exactly the same pixels afterwards.
3. Reports: PASS. The month switcher moves Dec to Nov (empty state) and back. The daily chart shows the rolling 30 days, today right-most, the High/Low/Today legend, and a readout ("1 Dec kholein") when a bar is tapped. Category bars show 40/13/12/10%.
4. People: PASS after fix R7-1. All/They owe/I owe pill slides and stays visible. Opening a person (Ammi) shows the compact balance card and the full entries list.
5. Add expense: PASS. No preset chips; the category tile highlights; the Note field shows its focus border; Note and Save stay visible with the keyboard open. Saved "R7 smoke" Rs 77, which appeared in Home Recent and on its detail card. Moving it to the bin showed the snackbar with Undo, and Undo restored it (44 entries). On the first try the snackbar had already gone before my tap (adb delay), so I restored the entry from the Bin screen.
6. History: PASS. The category pill opens a sheet; Food filters to 8 entries / Rs 7,985; All categories brings back 44.
7. Account/Profile: PASS. The row press highlight runs edge to edge. Profile shows Gallery and Camera as two equal pills in one row, nothing clipped.
8. Chips: PASS. Home ribbon chips (Bills, Food) fill dark and swap selection. On Add expense the date chip opens the calendar, and picking a date updates the label to "10 Dec 2026".
9. Press leftovers: PASS. No button stayed shrunk.
10. logcat `ReactNativeJS:E`: PASS. No errors; the only warning is the known WatermelonDB JSI one.

## Bugs fixed

- **R7-1 People search had no focus state.** `PillSearch` kept the idle border while focused. It now switches to the `textPrimary` border on focus and back on blur, the same pattern `FormField` uses. Verified on device: focused border (14,18,16), blurred (213,217,210). `src/components/people/kit.tsx`

Checks: `npx tsc --noEmit` clean; eslint clean on `kit.tsx`.

## Open

- The snackbar's visible time is short (about 4 to 5 s). It was gone before a tap that landed about 6 s after the bin action.
- When the app was in Roman Urdu, the History "All categories" label and the category names stayed in English.
- Not tested: dark theme, reduced-motion path, font scale 1.3, TextField error shake.
- Test data added: "R7 smoke" (Rs 77, Transport, today).

End state: theme Light, language English (I switched it from Roman Urdu), font_scale 1.0. The app is on Home.

# Round 8 accounts+income+goals

Device `emulator-5556`. It was not running, so I cold-booted AVD `Pixel_10_Pro_XL_WA` on port 5556; the snapshot boot left adb offline. Metro on 8085 was wedged (bundle request timed out after 60 s), so I killed that node PID and restarted Metro; the bundle built in 11 s. Evidence: `scratchpad/e2e8/*.png`.

## Static checks

- `npx tsc --noEmit`: clean. `npx eslint app src --quiet`: clean. `npx jest --forceExit`: 103 suites / 1731 tests passed, both before and after the fixes.

## Results

1. v3 to v4 upgrade: PASS. logcat shows "Migrating from version 3 to 4... Migration successful". All rows kept: expenses 47, people 10, transactions 35. The new tables were created and one `primary` account was seeded. Home showed the same Spent (Rs 76,987, 44 entries) as before the upgrade. No red screen.
2. Accounts: PASS. The seeded "Primary" (Default) is shown. Added "Savings" (opening Rs 10,000, by quick pick) and "Daily" (opening 0, name typed with the keyboard open; Save stays visible). The quick-pick list hides names that already exist.
3. Income: PASS. Salary Rs 50,000 into Primary. The Income list shows the month card, with Entries, Average and Biggest. Home Earned = Rs 50,000.
4. Expenses with accounts: PASS. Rs 500 Food from Daily through the account chip and its sheet. The chip remembers the last account used, so the next one (Rs 300) also went to Daily; I edited it to Primary and the detail page shows "Account: Primary".
5. Transfer Primary to Daily, Rs 5,000: PASS. Primary 49,700 to 44,700; Daily -500 to 4,500; Total stays 59,200. Spent and Earned did not change.
6. Goal "Bike": PASS. Target Rs 1,50,000, target date 15 Jun 2027. Adding Rs 20,000 from Savings showed the hint "More than Savings has (Rs 10,000). You can still save it"; Savings went to -10,000 and the goal to 13%. Withdrawing Rs 5,000 to Primary left 10%. Trying to withdraw Rs 20,000 showed "Only Rs. 15,000 is saved in this goal" and blocked the save (shakeKey is wired).
7. Mark as bought, with "also record as expense" ON (Transport, Primary): PASS. The goal shows Completed, Spent went up by exactly Rs 15,000 (92,787), the pot went back to Primary, and the final balances are Primary 49,700 / Savings -10,000 / Daily 4,500.
8. Home: PASS. Spent Rs 92,787 = old total + 500 + 300 + 15,000. Income, transfers and goal deposits did not change it. Earned 50,000. Available 44,200 = sum of the accounts. Net worth 44,200 (no active goals).
9. Reports: PASS. The "Income vs Spent" card shows 50,000 / 92,787 / net -42,787; Spent and Daily spending look the same as before.
10. Undo: PASS for income delete, transfer delete and account delete (JazzCash). My first transfer Undo missed because adb took about 7 s and the snackbar had already gone; a fast retry restored it.
11. Skeletons: PASS. The Accounts, Account detail and Goals skeletons match their layouts.
12. Dark theme, Roman Urdu and font 1.3 spot checks: PASS. Nothing clipped; the keyboard never covers the focused input.
13. Sync with server tables missing: PASS. "Synced just now", no error.
14. logcat `ReactNativeJS:E`: none. Only the known WatermelonDB JSI warning.
15. People khata unchanged (10 people, 35 transactions). History and expense lists unchanged apart from the 3 new expenses.

## Bugs fixed

- **R8-1 Monthly amount for a goal showed paisas** ("Rs. 18,571.43 a month"). `monthlyNeeded` now rounds up to whole rupees. `src/lib/goalProgress.ts`
- **R8-2 The Goals header "New goal" pill sat 8 dp from the edge**, outside the 20 gutter. It now has a right margin of `GUTTER - spacing.sm`. Checked on device. `app/goals.tsx`
- **R8-3 The Roman Urdu "Account add karein" button label was auto-shrunk** to fit on one line. Changed to "Naya account". `src/i18n/locales/ur/accounts.ts`
- **R8-4 The completed-goal banner read "Bought on Today".** It now says "Bought {date}", the same as the goal card. `src/i18n/locales/en/goals.ts`

## Open

- Fast Refresh did not reach the device, although Metro served the new code; I had to relaunch the app to see edits.
- Cold start takes about 30 s before Home appears, because the WatermelonDB JSI adapter falls back to async (this was already the case before this round).
- In the Add account form, the Opening balance row icon stays the cash icon whatever type is chosen.
- In the account picker sheet, amounts in rows without a checkmark sit further right than in the selected row.
- Test data added: Savings, Daily, salary Rs 50,000, Food Rs 500 (Daily), Food Rs 300 (Primary), a transfer of Rs 5,000, and the goal "Bike" (completed) with a Transport expense of Rs 15,000.

End state: theme Light, language English, font_scale 1.0. The app is on Home.
