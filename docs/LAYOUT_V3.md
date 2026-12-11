# TabKeep Layout V3 (final, buildable)

> Visual identity: **design-v3/c (Calm Ink + Lime)**. Page `#F4F5F1` light / `#0C0F0D` dark, ink `#0E1210`, white radius-16 cards only to group things, lime accent (`#CFF560` / `#D4F66A`) as fill on one element per screen, pill buttons, radius-12 inputs, Inter type (`docs/TYPE_SCALE.md`), Iconoir icons (1.75 stroke) via `<Icon />`. The editorial Option C pass (serif, mono uppercase labels, clay accent, no cards) is retired; D1, D7, D8, D10, D13 and D14 below apply as written (D9: icons are Iconoir, not Lucide). Home is spending-first and udhaar lives only in People.

Base: direction C (practical ledger). Surfaces and type: direction B (flat canvas, hairlines, big tabular numerals). Selected pieces of A (preset amount chips, Gave/Got totals line, Udhaar block in Reports, ink brand panel on auth).
Inputs: `design-v3/jury/*.md` (10 of 10 voted C), `design-v3/{a,b,c}`, `docs/BRAND_V3.md` (colour tokens), `docs/TYPE_SCALE.md` (type roles). Where this file and BRAND_V3 §5 disagree (radius, chips), this file wins.
Mockups are reference only: their sample data (Areesh Rs 42,000 vs Rs 57,000), "5G 86%" status bars, Fuel/Groceries tiles, taglines, "Quick add" and the "Synced" chip are NOT to be built.

## 1. Decisions

### 1.1 Global rules
- D1 One lime element per screen. On tab screens it is the centre Add button; on stack screens it is the primary action (Save, Remind on WhatsApp, Sign in, Use in expense). Lime is fill only, label `onAccent`. Never lime text, icons, borders, chart bars or active tab.
- D2 Money colour is TEXT only (`moneyIn` / `moneyOut`), always with an arrow glyph and a word or sign. No green or red fills, no tinted pastel cards (`moneyInSoft`, `moneyOutSoft`, `accentSoft` are not used as backgrounds in V3 screens).
- D3 Direction semantics, fixed everywhere: money in ("I got", "owes you", "Received back") = `moneyIn` text + `arrowdown` (ArrowDownLeft). Money out ("I gave", "you owe", "Given") = `moneyOut` text + `arrowup` (ArrowUpRight).
- D4 Expense amounts (Home recent, History, Expense list, Expense detail, Reports) are ink `textPrimary`, no sign, no arrow: every row is spending, colour would be noise. Only udhaar amounts get colour.
- D5 Buttons: non-destructive actions are never red. "I gave" and "I got" are equal secondary ink-outline buttons; only their arrow glyph carries the money colour. Red is allowed only on destructive actions (Delete, Move to bin, Log out, Sync failed text).
- D6 Disabled buttons of every variant: fill `bgSurfaceAlt`, label `textTertiary`, no border, no opacity trick.
- D7 Shape: cards and grouped lists radius 16; inputs, keypad keys, category tiles radius 12; buttons, chips, segments' active pill, avatars and FAB radius 999; sheet top corners 28. Change `radius` in `src/theme/spacing.ts`: `card: 16, lg: 16, md: 12`, add `input: 12`, `tile: 12`. No other values.
- D8 Surfaces: content sits on `bgPrimary`; a grouped list is one `bgSurface` card (radius 16, no border, no shadow) with `borderSoft` 1px hairlines between rows, inset 16 from the left. Never a card inside a card. Shadows only on sheets/dialogs (`shadows.floating`).
- D9 Icons: Lucide outline via `Icon`, strokeWidth 1.75, 20 in rows/chips, 22 in nav/headers, 24 in tiles. Hit area min 48 (header icon buttons 48x48). Add a `whatsapp` glyph (outline speech bubble with handset, 1.75 stroke, drawn with react-native-svg) to `src/components/icons.tsx`.
- D10 Type: Inter only (no Bricolage/Space Grotesk; jury split, BRAND_V3 keeps one family). Use `textStyles` roles only; amounts always tabular via numeric roles or `heroAmount`. `HeroNumber` (38) appears at most once per screen.
- D11 Spacing: 4/8 grid, screen horizontal padding 20 (add `spacing.screen = 20`), 24 between sections, 8 between a group header and its card, 12 between stacked buttons.
- D12 Balance consistency ("Areesh rule"): every per-person balance comes from one selector, `usePeopleBalances()` in `src/lib/peopleBalances.ts` (wraps `calculateBalance` over non-deleted people). Home, People, Person, Reports and the person picker show the identical number for the same person. Positive = they owe you.

- Decision: udhaar only in People. People and udhaar accounting live ONLY in the People tab and Person detail. Home shows the spend hero and recent expenses only (no BalancePair, no "Who owes you"); Reports is spending only (no Udhaar segment, no UdhaarStats, no outstanding row in the report detail); the centre Add opens Add expense directly. I gave / I got are added from the People tab buttons (with the person picker) or Person detail. Udhaar never counts in any spending total. This supersedes D15, 2.2 and the Udhaar parts of 2.1 and 2.8 below.

### 1.2 Navigation
- D13 Bottom nav: 4 labelled tabs (Home, People, Reports, Account) + centre lime Add (56 circle, ink plus, no shadow, sits on a 64 `bgSurface` ring lifted 20). Bar height 64 + bottom inset, `bgSurface`, top hairline `borderSoft`. Floating pill nav (B) rejected: it hid Account and covered rows.
- D14 Active tab = soft pill 56x32 radius 999 fill `bgSurfaceAlt` behind the icon, icon and label `textPrimary`; idle icon/label `textTertiary`. Never lime, never a hard rectangle.
- D15 Centre Add opens the same `AddSheet` on every tab (no per-tab meaning; the People tab no longer jumps to Add person). Three choices: Expense / I gave / I got. Scan receipt moves to a camera icon in the Add expense header. Add person moves to the People header.

### 1.3 Cuts and resolved conflicts
- Removed: taglines ("Hisaab saaf, rishta saaf.", "Roz ka hisaab"), permanent "Synced" chip, Quick add chips, Home search bar, A's round 5-action row, Reports Overview/Categories/Trends tabs, "Settled" filter chip, coloured avatars, multi-colour category bars, FAB glow, red outline buttons, the footer "Data stays on your phone first" line.
- Sync status: `SyncDot` (8 dot + caption) appears in the Home header ONLY for `offline`, `offlinePending`, `error`; hidden for `synced`, `syncing`, `connecting`, `local`. Full status lives in one Account row "Cloud sync". The big sync card is deleted. "Sync & backup" is renamed "Backup file".
- Preset amount chips (A) kept, UI-only constants Rs 100 / 500 / 1,000 / 5,000 (currency symbol from `formatAmount`), hidden on compact screens.
- Person ledger entry amounts carry no +/- (product-designer flag: minus next to a positive balance confused users); direction is the word + arrow + colour. The balance hero keeps words, not a sign.
- WhatsApp reminder: only where money is owed to you (balance > 0). Uses existing `openWhatsApp(phone, t('people.detail.reminderMessage'))`; with no phone it falls back to the system share sheet (existing behaviour).
- Live link stays a real feature but moves inside one Share sheet (statement PDF / image / live link). Viewing state stays as `ViewingBadge`.
- Built-in categories are Food, Rent, Bills, Transport, Other plus custom ones. No hard-coded Fuel/Groceries/Shop.

## 2. Screens
Notation: `role` = TYPE_SCALE role. Sizes in dp. "Hairline" = 1px `borderSoft`. All screens: `SafeAreaView` top edge, `bgPrimary`, padding 20. Tab screens add bottom padding = nav height + 24 so no row hides under the bar.

### 2.1 Home `app/(tabs)/index.tsx`
1. Header row, min 56: left `screenTitle` month label (`monthYearLabel(0)`, e.g. "December 2026"); right `SyncDot` (conditional, see "Sync status" in 1.3).
2. `BalancePair` (no card, on canvas), margin-top 8: two equal columns split by a vertical hairline, each a 48+ tappable block. Left: `label` with `arrowdown` 16 in `moneyIn` + "You'll receive" (`people.willReceive`); `numericLarge` (26, adjustsFontSizeToFit min 0.85) `moneyIn`; `meta` "from {count} people" + chevron 16. Right: same with `arrowup`, `moneyOut`, "You'll pay", "to {count} people". Tap left -> People with `?filter=theyOwe`, right -> `?filter=iOwe`. Zero values show "Rs 0" in `textSecondary`.
3. Spend line `Row` (single, inside a radius-16 card, 56): title `bodyMedium` "Spent in {month}" + trailing `numeric` ink amount; meta "Today {amount}". Tap -> Reports.
4. `GroupHeader` "Who owes you" + action "All people" -> People. Card with up to 5 `PersonRow` (balance > 0, sorted by balance desc), each with the 44 WhatsApp button. None owed: single caption line "Nobody owes you right now." (no card).
5. `GroupHeader` "Recent" + action "See all" -> `/history`. Card with the last 5 expenses grouped by day: inline day sub-header (`label` "Today" / "Wed 8 Apr", right `numericSmall` day total) then `ExpenseRow`s. Tap -> `/expense/[id]`, long press -> `confirmMoveToBin` (existing).
- Loading: `HomeSkeleton` (`src/components/skeleton/ScreenSkeletons.tsx`) in this shape (title bar, pair, 1 row, 3 rows). Error: `ErrorState` + retry (existing `home.errorBody`). Empty (no expenses and no people): header + pair hidden, `EmptyState` icon `wallet`, "Start your khata" / "Tap + to add an expense or udhaar." No CTA button (the nav Add is the lime).
- Delete: `BanknoteHero`, `CategoryLedger`, `TodayStub`, `RecentRow`, the two Add/Scan buttons.

### 2.2 Add sheet (`AddSheet`, opened from the centre Add)
- Bottom sheet `bgElevated`, top radius 28, grab bar 40x4, padding 20, overlay `overlay`, slide 220ms. Title `sheetTitle` "Add".
- Three `Row`s 72 high inside one card: leading 44 circle `bgSurfaceAlt` icon (Expense `receipt` ink; I gave `arrowup` `moneyOut`; I got `arrowdown` `moneyIn`); title `bodyStrong`; caption description; chevron. Routes: `/add-expense`, `/add-transaction?direction=gave`, `/add-transaction?direction=received`.
- While open, the centre button turns into an ink-on-lime `x` (existing overlay coin behaviour) and closes the sheet. Back button closes it.

### 2.3 Add expense `app/add-expense.tsx` (single screen, full-height sheet)
1. Header 56: close `x` (48) left, `sheetTitle` "Add expense" / "Edit expense", right camera icon button (48) -> `/scan-receipt` (hidden in edit mode).
2. Amount: `label` "Amount" centred, `ExpressionAmount` restyled to `heroAmount` ink with `currencyPrefix`; never red while typing. Shake on invalid (existing).
3. Preset chips row (not on compact): `Chip` x4 "Rs 100" "Rs 500" "Rs 1,000" "Rs 5,000", 36 high, replace the expression.
4. Category: `label` "Category", grid 3x2 of `CategoryTile` (height 64, radius 12, icon 24 + `label`): 5 most recently used categories (from non-deleted expenses, newest first), padded with Food, Transport, Bills, Rent, Other; tile 6 = "More" (`grid` icon) opening the existing category grid/editor sheet from `CategoryPicker`. If the current category is not among the 5 it takes slot 5. Selected tile: fill ink `brand`, icon/label `onBrand`; idle: `bgSurface` + hairline. Compact (<720 high): the existing horizontal chip rail instead.
5. Meta row (gap 8): date `Chip` (calendar, "Today" / formatted date) -> `DatePickerSheet`; time `Chip` (clock, "2:10 pm") -> `TimePickerSheet`; note field flex 1, 40 high, radius 12 `bgSurfaceAlt`, placeholder "Note (optional)". Note focus hides keypad (existing `shouldShowKeypad`).
6. `NumericKeypad`: keep the 4x4 layout with operators (expression calculator is a real feature). Keys flat, radius 12, fill `bgSurfaceAlt`, digits `numericMedium`, operators `textSecondary`, height 52 (48 compact), gap 8.
7. Primary `ActionButton` 52: "Save {amount} · {category}" (e.g. "Save Rs 1,250 · Food"); with no amount: disabled grey "Save". Edit mode: "Save changes".

### 2.4 Add udhaar entry `app/add-transaction.tsx` (same composer)
- Same frame as 2.3 (header, amount, presets, meta row, keypad, primary). No category grid.
- Header title: direction chip (`arrowup` `moneyOut` "I gave" / `arrowdown` `moneyIn` "I got", chip fill `bgSurfaceAlt`, label `textPrimary`); in edit mode tapping it switches direction (existing).
- Person field, row 56 under the amount: when `personId` is given, Avatar 32 + name (read-only). Without `personId` (opened from AddSheet): "Choose person" row -> `PersonPickerSheet`: search input, list of `PersonRow` (compact, balance shown, newest activity first), and when the query matches nobody a row "Add \"{name}\" as new person" that calls `usePeopleStore.addPerson(name)` and selects it.
- Primary: "Save {amount} · {name}"; disabled until amount valid AND person chosen.

### 2.5 People `app/(tabs)/people.tsx`
1. Header 56: `screenTitle` "People"; right secondary small `ActionButton` (40 high, `plus` icon) "Add person" -> `/add-person`.
2. `BalancePair` (same component and numbers as Home).
3. Search field 48, radius 12, `bgSurfaceAlt`, `search` icon, clear `x` (existing logic).
4. `SegmentedUnderline`: "All {n}" / "They owe {n}" / "I owe {n}"; initial value from `?filter=`.
5. Grouped sections (under All all three, otherwise one): `GroupHeader` "They owe you" with right `numericSmall` subtotal in `moneyIn`; "You owe" subtotal `moneyOut`; "Settled" (no subtotal). Each section one card of `PersonRow`s.
- `PersonRow` 64: Avatar 40 (neutral `bgSurfaceAlt`, initial `title`), name `listItem`, meta "Last entry {when}" or `ViewingBadge compact`; right column `AmountText` (`numeric`) over `meta` word "owes you" / "you owe" / "Settled"; then WhatsApp button 44 (outline circle, ink glyph) only when balance > 0. Tap -> `/person/[id]`; long press -> `confirmMoveToBinPerson`.
- Loading: `PeopleSkeleton` (`src/components/skeleton/ScreenSkeletons.tsx`). Error: `ErrorState` (`people.loadError`). Empty: `EmptyState` icon `users`, existing `people.empty.*`, secondary CTA "Add person". No results: caption `people.noneFound`.

### 2.6 Person detail `app/person/[id].tsx`
1. Header 56: back (48); right icons `share` (48) -> Share sheet, `more` (48) -> `OptionSheet` [Edit person -> `/add-person?personId=`, Move to bin (danger) -> `confirmMoveToBinPerson`].
2. Identity: Avatar 48 + name `screenTitle` + meta "{phone} · {count} entries"; `ViewingBadge` under it when a live share exists.
3. Sentence hero: `bodyMedium` `textSecondary` "{name} owes you" / "You owe {name}" / "All settled" (existing `people.hero.*`), then `HeroNumber` 38 in `moneyIn` / `moneyOut` / `textPrimary`, then `meta` "Given Rs 67,000 · Received Rs 10,000" (`computeStats`).
4. Actions (gap 12): balance > 0: primary lime "Remind on WhatsApp" (whatsapp icon) full width 52. Not settled: ghost "Settle up" 48 (prefills `/add-transaction` with direction and amount, existing).
5. Ledger: `GroupHeader` per month ("December 2026"), the first one with right `meta` "Running balance". Card of `EntryRow`s 64: title `listItem` = note or "You gave"/"You got"; meta "You gave · Mon 8 Dec · 4:30 pm"; right `AmountText` (no sign) over `meta` running balance in words "Owes you Rs 57,000" / "You owe Rs 2,000" / "Settled". Tap -> `EntryActionsSheet` (existing edit/delete). Use a new `groupEntriesByMonth()` next to `groupEntries` in `personStats.ts` (keep the old one, it is tested).
6. Docked footer (hairline top, `bgPrimary`, padding 12/20 + inset): two equal secondary `ActionButton`s 52: "I gave" (`arrowup` in `moneyOut`) and "I got" (`arrowdown` in `moneyIn`), labels ink. ScrollView bottom padding = footer height + 24.
- Share sheet (`OptionSheet`, title "Share"): PDF statement (`people.detail.shareAsPdf`), Image summary (`shareAsImage`), Live link (`people.live.title`, body "Read-only page that updates itself") -> opens existing `LiveShareSheet`. PDF/image only when entries > 0.
- Empty ledger: `PersonEmptyTimeline` restyled (caption + no button; footer buttons are the action). Missing person: header + caption `people.detail.missing`.
- Delete: `PersonActions`, `KeyButton` usage, `PersonHero` (replaced), `MarginRule`.

### 2.7 Add / edit person `app/add-person.tsx`
Header 56 (close, `sheetTitle`), filled fields 52 (Name, Phone optional), "Import from contacts" ghost button with `phone` icon, primary lime "Save" / "Save changes". Drop the preview card.

### 2.8 Reports `app/(tabs)/reports.tsx`
1. Header 56: `screenTitle` "Reports"; right `MonthSwitcher`: chevron buttons 48 around `bodyStrong` "December 2026" (existing `MonthStepper` logic).
2. `SegmentedUnderline`: "Spending" / "Udhaar".
3. Spending: `label` "Spent in {month}"; `HeroNumber` ink; `meta` trend line from `spendTrend` in `textSecondary` (e.g. "8% less than November"), omitted when null. `DailyStrip` (restyle `DailySpendChart`): 30/31 bars, height 64, gap 2, bar fill `textTertiary` at 35% opacity, peak day full `textPrimary`, today outlined; tap a bar -> `/expense-list?date=`. Stats line, 3 columns: `meta` label over `numeric`: "Per day", "Biggest", "Entries". Then `GroupHeader` "Spend by category" + "Full report" -> `/report-detail?month=`. Card of `CategoryBarRow` 64: label `listItem` + `meta` pct, right `numeric` amount, under it a 4px bar radius 999, fill chartPalette[0] (`#2F5D8A` light / `#8FB3E0` dark), track `borderSoft`. Tap -> `/expense-list?month=&category=`.
4. Udhaar: `UdhaarStats` card with 3 equal columns split by hairlines: "Given" `AmountText out`, "Received back" `AmountText in`, "Outstanding" ink `numericMedium`. Then `GroupHeader` "People" and a card of compact `PersonRow`s (no WhatsApp button) from `usePeopleBalances`, non-zero only.
- Loading: `ReportsSkeleton` (`src/components/skeleton/ScreenSkeletons.tsx`) in this shape. Error: `ErrorState` (`reports.errorBody`). Empty month: caption `reports.noExpensesIn`; no data at all: existing `EmptyState` (`reports.empty.*`) with no button.
- Delete: the 3-tab segment, tiles, trend pill, `CategoryStrip`, day-book list (days remain reachable via the strip and History).

### 2.9 Account `app/(tabs)/account.tsx`
1. Header 56 `screenTitle` "Account".
2. Profile card row 72: Avatar 48 (photo or initial), name `title`, meta email, chevron -> `/profile`.
3. Grouped cards with `GroupHeader`: "Your data": Cloud sync (icon `cloud`, value text = status, see below), Backup file (`sync` -> `/backup`), Log sheets, Export CSV (value "Exporting…"), Bin. "Preferences": Currency, Theme, Language (value right `textSecondary`). "Tools": Calculator. "More": About.
4. Ghost danger "Log out" 48, then `meta` version centred.
- Cloud sync row value: `local` "Off · sign in to turn on"; `synced` "Synced {when}" (`formatLastSynced`); `syncing`/`connecting` "Syncing…"; `offline` / `offlinePending` existing pill texts; `error` "Sync failed" in `moneyOut` text. Tap: if `canSync` -> `syncNow()`. Delete the sync card block and its styles.

### 2.10 Auth `app/(auth)/sign-in.tsx`, `sign-up.tsx`, `forgot-password.tsx`, `reset-password.tsx` (all via `AuthShell`)
1. Ink brand panel: fill `brand` light / `bgSurface` dark, height 180 + top inset; `BrandMark` 44 (lime mark) + wordmark "tabkeep" 22/700 `onBrand`, left-aligned at padding 20, vertically centred. No tagline.
2. White sheet `bgSurface`, top radius 28, overlapping the panel by 28, padding 24/20: `screenTitle` title, `caption` subtitle, 24 gap, fields.
3. `AuthField`: label `label` above; field 52, radius 12, fill `bgSurfaceAlt`, no border; focused 1.5 `textPrimary` border; leading icon 20 `textTertiary` (`mail`, `lock`, `user`); password trailing eye 48 hit (`eye`, a11y `auth.password.show/hide`).
4. Sign in: "Forgot password?" ghost link right-aligned in a 48 row. `AuthError` above the button: `warntri` 16 + `moneyOut` caption.
5. Primary lime 52 full width (Sign in / Continue / Send reset link / Update password), then footer text link row 48 ("New here? Create account").

### 2.11 History `app/history.tsx`, Expense list `app/expense-list.tsx`
- `ScreenHeader` (back, title, right share control from `ExpenseListShareControl`). History: `MonthSwitcher` row + category filter `Chip` rail. Expense list: summary line (`meta` label + `numericMedium` total, average) instead of the bar card.
- `SectionList` with sticky `GroupHeader` per day: `label` day ("Today", "Wed 8 Apr"), right `numericSmall` day total. Each section one card of `ExpenseRow` 64: leading 40 circle `bgSurfaceAlt` with category icon 20 ink, title note `listItem`, meta "{category} · {time}" (+ "Scanned" for `source: 'ocr'`), right `numeric` ink amount. Empty: caption (`reports.list.noneFound`, `reports.history.noneInCategory`).

### 2.12 Expense detail `app/expense/[id].tsx`
Header: back; right `share` (OptionSheet PDF/image, existing) and `edit` -> `/add-expense?id=`. Body: `label` category, `HeroNumber` ink amount, `title` note. Card rows: Category, Date, Time, Source (Manual / Scanned). Receipt image (if any) radius 16, tap to zoom (existing). Bottom ghost danger "Move to bin". Not found: caption `expenses.detail.notFound`.

### 2.13 Bin `app/bin.tsx`
`ScreenHeader` "Bin", caption `bin.subtitle`. Sections "People" / "Expenses" (`GroupHeader` with count), cards of `Row`: title, meta "{n} days left", trailing secondary small "Restore" (36) and ghost danger icon `trash` 48 (confirm via ConfirmDialog). Empty: `EmptyState` icon `trash`, `bin.empty`.

### 2.14 Calculator `app/calculator.tsx`
`ScreenHeader` with history icon. Display: expression `bodyLarge` `textSecondary`, result `heroAmount`. Keys flat radius 12, 56 high, gap 8, operators `bgSurfaceAlt` with ink glyph (no colour). Primary lime "Use in expense" (only lime). History sheet = `OptionSheet` style list.

### 2.15 Currency, Theme, Language
`ScreenHeader`; one card of `Row`s 56 (title, optional meta), selected = `check` 20 ink trailing, no fills; `caption` note under the card.

### 2.16 Confirm dialog `src/components/ConfirmDialog.tsx`
Centered card `bgElevated`, radius 16, width min(screen-40, 360), padding 24, `shadows.floating`. `sheetTitle` title, `body` message. Buttons 48: Cancel = secondary; Confirm = primary lime, or `danger` (fill `moneyOut`, label white light / ink dark) when `destructive`. Side by side; stack per existing `shouldStackButtons`.

## 3. Shared building blocks (`src/components/ui`, export from `index.ts`)
| Component | Props | Notes / used by |
|---|---|---|
| `ScreenHeader` | `title`, `onBack?`, `backIcon?`, `right?: ReactNode`, `variant?: 'tab'\|'stack'` | tab: `screenTitle` left, 56 high; stack: back 48 + `title` role. Replaces `ledger/ScreenHeader` (keep a re-export there). All screens. |
| `HeroNumber` | `amount` (paisas), `tone?: 'in'\|'out'\|'neutral'`, `label?`, `animate?` | `heroAmount` 38, `currencyPrefix` "Rs" 60% `textSecondary`, adjustsFontSizeToFit min 0.85. Person, Reports, Expense detail, Calculator. |
| `AmountText` | `amount`, `tone`, `role?: 'numericSmall'\|'numeric'\|'numericMedium'\|'numericLarge'`, `arrow?=true`, `sign?=false` | in = `moneyIn`+`arrowdown`; out = `moneyOut`+`arrowup`; neutral = ink, no arrow. Arrow 14-16 before the figure. a11y label includes the direction word. |
| `BalancePair` | `receive`, `pay`, `receiveCount`, `payCount`, `onPressReceive`, `onPressPay` | Home, People. |
| `SegmentedUnderline` | `options: {key,label,count?}[]`, `value`, `onChange` | 48 high hit, `bodyStrong`, active ink + 2px ink underline, idle `textSecondary`, full-width hairline below. People, Reports. |
| `Row` | `title`, `meta?`, `leading?`, `trailing?`, `value?`, `chevron?`, `onPress?`, `onLongPress?`, `last?`, `danger?` | min 56 (64 with meta), padding 16, hairline unless `last`. Replaces `ui/ListRow`, `LedgerRow`. Account, settings, Bin, sheets. |
| `PersonRow` (ui) | `name`, `balance`, `lastActivity?`, `liveShare?`, `onRemind?`, `compact?` | Home, People, Reports, picker. Replaces `people/PersonRow`. |
| `ExpenseRow` | `note`, `category`, `time`, `amount`, `source?`, `onPress`, `onLongPress` | Home, History, Expense list. |
| `GroupHeader` | `title`, `right?: ReactNode`, `actionLabel?`, `onAction?` | `label` 13/600 `textSecondary` sentence case, 40 high, action is a 48-hit ink link. Replaces `ui/SectionHeader`. |
| `ActionButton` | `label`, `variant: 'primary'\|'secondary'\|'ghost'\|'danger'`, `icon?`, `iconColor?`, `size?: 'md'(52)\|'sm'(40)`, `disabled?`, `loading?`, `flex?` | primary lime/`onAccent`; secondary 1.5 `textPrimary` border, transparent, ink label; ghost no border ink label; danger `moneyOut` text (ghost) or fill in dialogs. Disabled per D6. `button` role. Replaces `TactileButton` (keep re-export) and `KeyButton`. |
| `Chip` | `label`, `selected?`, `icon?`, `onPress` | 36 high, radius 999, idle `bgSurfaceAlt`/`textSecondary`, selected ink fill/`onBrand` (not lime). Replaces `ui/Pill`. |
| `BottomNav` | Tabs `tabBar` props | D13/D14. Lives in `src/components/ui/BottomNav.tsx`, used by `app/(tabs)/_layout.tsx`. |
| `AddSheet` | `visible`, `onClose` | 2.2. |
| `EmptyState` | `icon`, `title`, `body`, `ctaLabel?`, `onPress?` | icon 32 in 64 circle `bgSurfaceAlt`, `title`, `caption`, optional secondary button. Move `src/components/EmptyState.tsx` here (re-export old path). |
| `SyncDot` | none | 8 dot + `meta`; renders null except offline/offlinePending/error; tap = `syncNow` when `canSync`. Replaces `SyncStatusPill` (keep `getSyncPillKind`, `useSyncKind`, `formatLastSynced`, `dotColorFor` exports; tests use them). |
| `MonthSwitcher` | `label`, `onPrev`, `onNext`, `nextDisabled` | Reports, History, Report detail. |

## 4. Work breakdown (5 implementers, disjoint files)
Order: G1 lands first (tokens, ui blocks, i18n for nav/common, selector). G2-G5 start after G1's `src/components/ui/index.ts` API is merged; they may stub imports against the table above meanwhile. Nobody edits another group's files; missing props are requested from G1.

- G1 Foundations and nav: `src/theme/spacing.ts`, `src/theme/typography.ts` (only if a role is missing), `src/components/icons.tsx`, `src/components/ui/*` (all new blocks + `index.ts`), `src/components/ledger/{ScreenHeader,TactileButton,LedgerList}.tsx` (become re-exports), `src/components/EmptyState.tsx`, `ErrorState.tsx`, `src/components/skeleton/*`, `ConfirmDialog.tsx`, `OptionSheet.tsx`, `SyncStatusPill.tsx`, `src/lib/peopleBalances.ts` (new), `app/(tabs)/_layout.tsx`, `app/(tabs)/add-placeholder.tsx`, locales `{en,ur}/nav.ts`, `{en,ur}/common.ts`, tests `syncStatusPill.test.ts`, `confirmDialogLayout.test.tsx`.
- G2 Home and Reports: `app/(tabs)/index.tsx`, `app/(tabs)/reports.tsx`, `app/report-detail.tsx`, `src/components/home/*`, `src/components/reports/*`, `src/components/skeleton/ScreenSkeletons.tsx`, locales `{en,ur}/home.ts`, `{en,ur}/reports.ts`, test `homeReportsI18n.test.ts`.
- G3 People and Person: `app/(tabs)/people.tsx`, `app/person/[id].tsx`, `app/add-person.tsx`, `src/components/people/*` (incl. `personStats.ts`, `PersonShareCard` untouched visually), `src/components/Avatar.tsx`, locales `{en,ur}/people.ts`, tests `peopleTimeline`, `entryActionsUi`, `liveShareUi`, `personEdit`.
- G4 Composers: `app/add-expense.tsx`, `app/add-transaction.tsx`, `src/components/CategoryPicker.tsx` (export `CategoryGridSheet`), `src/components/composer/{CategoryTiles,PresetChips,PersonPickerSheet}.tsx` (new), `NumericKeypad.tsx`, `ExpressionAmount.tsx`, `DatePickerSheet.tsx`, `TimePickerSheet.tsx`, locales `{en,ur}/expenses.ts`, `{en,ur}/keypad.ts`, `{en,ur}/categories.ts`, test `noteInputAddExpense.test.tsx`. Person-picker strings go in `expenses.ts` (`expenses.picker.*`) to stay out of G3's file.
- G5 Account, auth, lists, settings: `app/(tabs)/account.tsx`, `app/backup.tsx`, `app/(auth)/*.tsx`, `src/components/auth/AuthKit.tsx`, `src/components/Wordmark.tsx`, `app/history.tsx`, `app/expense-list.tsx`, `app/expense/[id].tsx`, `app/bin.tsx`, `app/calculator.tsx`, `app/currency.tsx`, `app/theme.tsx`, `app/language.tsx`, locales `{en,ur}/{account,auth,backup,bin,calculator,settings}.ts`, test `authFormReset.test.tsx`.
- Not touched in V3: log-sheet*, scan-*, receipt-review, profile, about, onboarding, share cards (`*ShareCard.tsx`), `CameraScanner`, `PhotoEditor`, DB/stores/sync engine. They inherit the new tokens.

### 4.1 i18n keys (add to `en` and `ur`; owner group in brackets)
| Key | en | ur (Roman Urdu) |
|---|---|---|
| nav.add.title [G1] | Add | Add karein |
| nav.add.expense / .expenseDesc | Expense / Money you spent | Kharch / Jo paise aap ne kharch kiye |
| nav.add.gave / .gaveDesc | I gave / Udhaar you gave someone | Main ne diye / Kisi ko udhaar diya |
| nav.add.got / .gotDesc | I got / Money given to you or paid back | Mujhe mile / Kisi ne diye ya wapas kiye |
| nav.add.a11y | Add. Opens choices | Add karein. Options khulte hain |
| home.spentInMonth [G2] | Spent in {month} | {month} mein kharch |
| home.todayAmount | Today {amount} | Aaj {amount} |
| home.fromPeople / home.toPeople | from {count} people / to {count} people | {count} logon se / {count} logon ko |
| home.whoOwesYou / home.allPeople | Who owes you / All people | Kis ne dene hain / Sab log |
| home.nobodyOwes | Nobody owes you right now. | Abhi kisi ne aap ko kuch nahi dena. |
| home.empty.title / .body | Start your khata / Tap + to add an expense or udhaar. | Apna khata shuru karein / + dabayein aur kharch ya udhaar likhein. |
| reports.seg.spending [G2] | Spending | Kharch |
| reports.spentIn | Spent in {month} | {month} mein kharch |
| reports.perDay / reports.biggest / reports.entriesLabel | Per day / Biggest / Entries | Roz ka / Sab se bara / Entries |
| reports.people | People | Log |
| people.seg.all / .theyOwe / .iOwe [G3] | All / They owe / I owe | Sab / Unhon ne dene / Main ne dene |
| people.group.theyOwe / .iOwe / .settled | They owe you / You owe / Settled | Aap ko dene hain / Aap ne dene hain / Barabar |
| people.remindA11y | Remind {name} on WhatsApp | {name} ko WhatsApp par yaad dilayein |
| people.detail.remindWhatsApp | Remind on WhatsApp | WhatsApp par yaad dilayein |
| people.detail.iGave / .iGot | I gave / I got | Main ne diye / Mujhe mile |
| people.detail.share / .more / .moveToBin | Share / More options / Move to bin | Share karein / Mazeed options / Bin mein dalein |
| people.detail.liveLink / .liveLinkBody | Live link / Read-only page that updates itself | Live link / Sirf dekhne wala page, khud update hota hai |
| people.ledger.runningBalance | Running balance | Baqaya |
| people.ledger.owesYou / .youOwe | Owes you {amount} / You owe {amount} | Dene hain {amount} / Aap ne dene {amount} |
| people.row.lastEntry | Last entry {when} | Aakhri entry {when} |
| expenses.saveWith [G4] | Save {amount} · {category} | {amount} · {category} save karein |
| expenses.amountLabel / expenses.more | Amount / More | Raqam / Aur |
| expenses.presetA11y | Set amount to {amount} | Raqam {amount} karein |
| expenses.scanA11y | Scan a receipt instead | Raseed scan karein |
| expenses.picker.title / .search / .addNew | Choose person / Search people / Add "{name}" as new person | Banda chunein / Log talash karein / "{name}" ko naya add karein |
| expenses.tx.saveWith | Save {amount} · {name} | {amount} · {name} save karein |
| account.syncBackup [G5] (change) | Backup file | Backup file |
| sync.row.off / sync.row.synced | Off · sign in to turn on / Synced {when} | Band · on karne ke liye sign in karein / {when} sync hua |
Remove when unused: `home.serial`, `home.dayOf`, `home.shareOf`, `home.segmentLabel`, `home.focusHint`, `home.offline`, `reports.tab.*`, `nav.manual.*`, `sync.card.localHint`, `sync.card.errorDetail`. Keep `nav.scan.*` (scan screen uses them).

## 5. Acceptance checklist (QA)
Visual
- [ ] Every screen: at most one lime element; on tab screens it is only the centre Add. Active tab pill is grey `bgSurfaceAlt`, not lime, not a rectangle.
- [ ] No tinted green/red/lime backgrounds anywhere; money colour appears only as text/arrow glyphs.
- [ ] Every udhaar amount has arrow + colour + word (owes you / you owe / I gave / I got); expense amounts are ink with no sign.
- [ ] "I gave" and "I got" are the same size and style (ink outline); only arrows are coloured. No red text on Share, Live link, Settle up, I got.
- [ ] Radii: cards 16, inputs/keys/tiles 12, buttons/chips 999, sheets 28. No shadows except sheets and dialog.
- [ ] Icons are outline 1.75; no filled or coloured avatars; avatars are neutral.
- [ ] No text under 12; meta never lighter than `textTertiary`; all money uses tabular numeric roles; only one `HeroNumber` per screen.
- [ ] Screen padding 20; nothing hidden under the bottom nav or the Person footer at the end of a scroll.
- [ ] Light and dark theme both checked on Home, Add expense, Person, Reports, Sign in. Font scale 1.3x: no clipped nav labels, buttons grow by minHeight.
- [ ] No tagline, no "Quick add", no "Synced" chip, no Home search, no Fuel/Groceries built-in tiles.
Functional
- [ ] Centre Add opens the 3-choice sheet on all four tabs (including People); each choice opens the right composer; sheet closes on backdrop, `x` and Android back.
- [ ] I gave / I got from the sheet requires a person; picker search works; "Add as new person" creates and selects; Save stays disabled until amount + person.
- [ ] Add expense: preset chip sets the amount; recent categories are first; More opens the grid with custom categories and the editor; Save label reads "Save Rs X · Category" and updates live; operators still compute; note focus hides keypad; edit mode prefills and says "Save changes"; camera icon opens Scan receipt.
- [ ] Areesh rule: pick one person and confirm the same balance on Home row, People row, Person hero, Reports Udhaar row, picker row; add an entry and all update.
- [ ] Home BalancePair taps open People with the matching segment; segments show correct counts; section subtotals equal the pair totals.
- [ ] WhatsApp button appears only for balance > 0 and opens WhatsApp with the reminder (falls back to share sheet without a phone or without WhatsApp).
- [ ] Person: Remind only when they owe you; Settle up prefills the exact balance; ledger grouped by month, running balance words correct after edit/delete; Share sheet offers PDF, Image, Live link and each works; More offers Edit and Move to bin.
- [ ] Reports: month switcher, Spending/Udhaar segments, bar tap opens that day, category tap opens filtered list, Full report opens; Given/Received back/Outstanding match People totals.
- [ ] Sync: Home shows the dot only when offline, offline-pending or failed; Account "Cloud sync" row shows the state and syncs on tap; "Backup file" opens the backup screen with the new title.
- [ ] Auth: eye toggles password; errors show inline; disabled primary is grey; forgot/reset/sign-up flows unchanged.
- [ ] Loading skeletons match final layouts; error states retry; empty states for Home, People, Person ledger, Reports, History, Bin render.
- [ ] Roman Urdu: every new key exists in `ur`; long strings wrap (no truncation on buttons at 1.3x); `npm test` passes (i18n parity tests included).

## G1 API (implemented)

Import everything from `src/components/ui` (barrel `index.ts`). Old paths still work: `components/EmptyState`, `components/ErrorState`, `components/OptionSheet`, `components/ConfirmDialog`, `components/SyncStatusPill`, `ledger/ScreenHeader`, `ledger/TactileButton` (= `ActionButton`), `ledger/LedgerList` (`LedgerSection` = `GroupHeader` + `Card`, `LedgerRow` = `Row` with `subtitle` -> `meta`). `ui/Pill` and `ui/SectionHeader` were deleted (no users); `ui/ListRow` now only exports `amountPrefix`.

### Tokens (`src/theme/spacing.ts`)
- `radius`: `card 16`, `lg 16`, `md 12`, `input 12`, `tile 12`, `key 12`, `sheet 28` (`xl` 28), `pill`/`full`/`chip`/`button` 999, `xs`/`sm` 8.
- `spacing`: `xs 4, sm 8, md 16, lg 24, xl 32, xxl 40`, plus `screen 20`, `section 24`, `groupGap 8`, `stackGap 12`.
- `controlHeight`: `button 52, buttonSmall 40, dialogButton 48, input 52, search 48, chip 36, header 56, row 56, rowWithMeta 64, iconButton 48`.
- `navLayout`: `barHeight 64, fabSize 56, fabRing 64, fabLift 20, pillWidth 56, pillHeight 32`. `borderWidth.underline = 2`.
- Icons (`src/components/icons.tsx`): new `whatsapp` (custom svg, outline 1.75), `history`, `contacts`, `minus`. `Icon` now defaults `color` to `textPrimary` (no hex default).

### Rules baked in
Every text node sets `maxFontSizeMultiplier` from its role; rows/buttons use `minHeight`, never fixed height; inputs min 52 (search 48) with vertical padding; icon buttons 48 (44 + hitSlop for the WhatsApp circle); disabled buttons are `bgSurfaceAlt`/`textTertiary` for every variant; lime only as fill (`ActionButton primary`, `AddCoin`); `Chip selected` is ink (`textPrimary` fill, `bgPrimary` label) in both themes.

### Components and hooks

**AppText** `{ variant?: TypeRole = 'body', tone?: 'primary'|'secondary'|'tertiary'|'in'|'out'|'onAccent'|'onBrand', color?, align?, style?, ...TextProps }`. Applies the role style and its font-scale cap.
```tsx
<AppText variant="meta" tone="tertiary">{t('home.todayAmount', { amount })}</AppText>
<AppText variant="screenTitle" accessibilityRole="header">{title}</AppText>
<AppText variant="caption" tone="secondary" align="center">{t('home.nobodyOwes')}</AppText>
```

**ScreenHeader** `{ title?, variant?: 'tab'|'stack' = 'stack', titleRole?: 'title'|'sheetTitle'|'screenTitle', onBack? (default safeBack), backIcon?: 'chevronleft'|'x', backLabel?, right?: ReactNode, style? }`. 56 high, edge to edge: place it OUTSIDE the 20 padded container (tab: title at 20; stack: 48 back button whose glyph aligns to 20). Right slot has 8 padding, so `IconButton`s align; add `style={{ marginRight: 12 }}` to a text button there.
```tsx
<ScreenHeader variant="tab" title={t('people.title')} right={<ActionButton size="sm" variant="secondary" icon="plus" label={t('people.add.title')} onPress={add} />} />
<ScreenHeader title={t('bin.title')} />
<ScreenHeader backIcon="x" titleRole="sheetTitle" title={t('expenses.add')} right={<IconButton icon="camera" accessibilityLabel={t('expenses.scanA11y')} onPress={scan} />} />
```

**IconButton** `{ icon, accessibilityLabel (required), onPress, size? = 48, iconSize? = 22, color?, outline?, disabled?, accessibilityHint?, style?, testID? }`. Sizes under 48 get hitSlop up to 48.
```tsx
<IconButton icon="share" accessibilityLabel={t('people.detail.share')} onPress={openShare} />
<IconButton icon="more" accessibilityLabel={t('people.detail.more')} onPress={openMore} />
<IconButton icon="whatsapp" size={44} iconSize={20} outline accessibilityLabel={label} onPress={remind} />
```

**ActionButton** `{ label, onPress, variant?: 'primary'|'secondary'|'ghost'|'danger' = 'primary', size?: 'md'|'sm', icon?, iconColor?, fill? (danger only: red fill, used in dialogs), disabled?, loading?, flex?, style?, accessibilityLabel?, accessibilityHint?, testID? }`. Heights: primary/secondary md 52, ghost/danger md 48, sm 40 (+hitSlop). primary = lime/`onAccent`; secondary = 1.5 ink outline; ghost = ink text; danger = `moneyOut` text. Labels wrap (no truncation). `loading` shows a spinner, sets `busy`, blocks presses. Helpers: `buttonColors(variant, colors, {disabled, fill})`, `buttonMinHeight(variant, size)`.
```tsx
<ActionButton label={t('expenses.saveWith', { amount, category })} onPress={save} disabled={!valid} loading={saving} />
<ActionButton variant="secondary" flex icon="arrowup" iconColor={colors.moneyOut} label={t('people.detail.iGave')} onPress={gave} />
<ActionButton variant="danger" icon="logout" label={t('account.logout')} onPress={logout} />
```

**Chip** `{ label, onPress?, selected?, icon?, iconColor?, accessibilityLabel?, style?, testID? }`. 36 high pill; idle `bgSurfaceAlt`/`textSecondary`; selected ink.
```tsx
<Chip label={formatAmount(50000)} onPress={() => setAmount(50000)} accessibilityLabel={t('expenses.presetA11y', { amount })} />
<Chip icon="calendar" label={dateLabel} onPress={openDate} />
<Chip label={cat.name} selected={cat.name === filter} onPress={() => setFilter(cat.name)} />
```

**GroupHeader** `{ title, right?: ReactNode, actionLabel?, onAction?, style? }`. `label` role `textSecondary`, min 40 high, 8 below; action is an ink link with a 48 hit.
```tsx
<GroupHeader title={t('home.whoOwesYou')} actionLabel={t('home.allPeople')} onAction={() => router.push('/people')} />
<GroupHeader title={t('people.group.theyOwe')} right={<AmountText amount={subtotal} tone="in" role="numericSmall" />} />
<GroupHeader title={monthLabel} right={<AppText variant="meta" tone="tertiary">{t('people.ledger.runningBalance')}</AppText>} />
```

**Card** `{ children, divided? = true, inset? = 16, padded?, style? }`, **Hairline** `{ inset? = 16 }`, **useInCard()**. Radius 16, `bgSurface`, no border/shadow. With `divided` it draws `borderSoft` hairlines between children (inset 16) and `Row`/`PersonRow`/`ExpenseRow` inside it skip their own hairline (no `last` needed).
```tsx
<Card>
  {rows.map((p) => <PersonRow key={p.id} name={p.name} balance={p.balance} onPress={() => open(p.id)} />)}
</Card>
```

**Row** `{ title, meta?, leading?, icon?, iconColor?, trailing?, value?, valueColor?, chevron? (default: true when onPress and not a selectable row), selected? (true = ink check), danger?, disabled?, last?, titleLines? = 1, minHeight?, onPress?, onLongPress?, accessibilityLabel?, accessibilityHint?, style?, testID? }`. Min 56 (64 with meta), padding 16. Outside a `Card` it draws a hairline unless `last`.
```tsx
<Row icon="cloud" title={t('sync.card.title')} value={syncValue} valueColor={kind === 'error' ? colors.moneyOut : undefined} onPress={syncNow} />
<Row title={c.label} meta={c.code} selected={c.code === current} onPress={() => pick(c.code)} />
<Row title={item.name} meta={t('bin.daysLeft', { count })} trailing={<ActionButton size="sm" variant="secondary" label={t('bin.restore')} onPress={restore} />} chevron={false} />
```

**AmountText** `{ amount (paisas, sign ignored), tone: 'in'|'out'|'neutral', role?: 'numericSmall'|'numeric'|'numericMedium'|'numericLarge' = 'numeric', arrow? = true, sign? = false, color?, fit? (adjustsFontSizeToFit 0.85), accessibilityLabel?, style?, textStyle?, testID? }`. in = `moneyIn` + `arrowdown`, out = `moneyOut` + `arrowup` (14/16), neutral = ink, no arrow. Default a11y label "{amount} in/out". Helper `amountLabel(amount, tone, sign)`.
```tsx
<AmountText amount={entry.amount} tone={entry.direction === 'gave' ? 'out' : 'in'} />
<AmountText amount={totals.given} tone="out" role="numericMedium" />
<AmountText amount={dayTotal} tone="neutral" role="numericSmall" />
```

**HeroNumber** `{ amount (paisas, shown absolute), tone?: 'in'|'out'|'neutral', label? (bodyMedium textSecondary above), animate? (count-up, respects reduce motion), align?: 'left'|'center', accessibilityLabel?, style?, testID? }`. `heroAmount` 38, currency symbol at 60% in `textSecondary`, fits to width (min 0.85). One per screen.
```tsx
<HeroNumber amount={balance} tone={toneForBalance(balance)} label={heroSentence} animate />
<HeroNumber amount={monthTotal} label={t('reports.spentIn', { month })} />
<HeroNumber amount={result} align="center" />
```

**BalancePair** `{ receive, pay (paisas, positive), receiveCount, payCount, onPressReceive?, onPressPay?, style? }`. Two tappable columns with a hairline; zero shows `textSecondary`. Strings are in `common.balance.*` (so G2/G3 do not need `home.fromPeople`/`people.willReceive` for it).
```tsx
const { totals } = usePeopleBalances();
<BalancePair receive={totals.receive} pay={totals.pay} receiveCount={totals.receiveCount} payCount={totals.payCount}
  onPressReceive={() => router.push('/people?filter=theyOwe')} onPressPay={() => router.push('/people?filter=iOwe')} />
```

**SegmentedUnderline** `<K extends string>{ options: { key: K, label, count? }[], value: K, onChange(key: K), style? }`. Equal-width tabs, 48 hit, `bodyStrong`, 2px ink underline, hairline below; label renders as "All 4". Helper `segmentLabel(option)`.
```tsx
<SegmentedUnderline value={filter} onChange={setFilter} options={[
  { key: 'all', label: t('people.seg.all'), count: list.length },
  { key: 'theyOwe', label: t('people.seg.theyOwe'), count: totals.receiveCount }, { key: 'iOwe', label: t('people.seg.iOwe'), count: totals.payCount }]} />
```

**PersonRow** `{ name, balance (paisas, + = they owe you), lastActivity?: string|null (already formatted, e.g. lastActivityLabel()), liveShare?: ShareInfo, photo?, compact?, last?, onPress?, onLongPress?, onRemind?, style?, testID? }`. Avatar 40 (32 compact), name, meta "Last entry {when}" or `ViewingBadge`; right: `AmountText` (no sign) over word owes you / you owe / Settled (settled shows only the word). WhatsApp 44 outline button only when `balance > 0 && onRemind && !compact`. Strings in `common.balance.*`/`common.person.*` (so `people.remindA11y`, `people.row.lastEntry` are not needed by it). Helper `balanceWordKey(balance)`.
```tsx
<PersonRow name={p.name} balance={p.balance} lastActivity={lastActivityLabel(p.person.entries, todayKey, lang)}
  liveShare={shares[p.id]} onPress={() => safePush(`/person/${p.id}`)} onLongPress={() => confirmMoveToBinPerson(p.id, p.name)}
  onRemind={() => openWhatsApp(p.phone, t('people.detail.reminderMessage', { name: p.name, amount: formatAmount(p.balance) }))} />
```

**ExpenseRow** `{ note?, category (display label), icon? (IconName, default 'tag'), time?, amount, source?: 'manual'|'ocr', last?, onPress?, onLongPress?, style?, testID? }`. 64 high, 40 neutral circle icon, title = note or category, meta "{category} · {time}" (+ "Scanned"), ink `numeric` amount, no sign. Helper `expenseMeta()`.
```tsx
<ExpenseRow note={e.note} category={label(e.category)} icon={iconFor(e.category)} time={e.time} amount={e.amount} source={e.source}
  onPress={() => safePush(`/expense/${e.id}`)} onLongPress={() => confirmMoveToBin(e.id)} />
```

**MonthSwitcher** `{ label, onPrev, onNext, nextDisabled?, prevDisabled?, style? }`. Two 48 chevron buttons around `bodyStrong` label.
```tsx
<MonthSwitcher label={monthYearLabel(offset)} onPrev={() => setOffset(offset - 1)} onNext={() => setOffset(offset + 1)} nextDisabled={offset === 0} />
```

**TextField** (forwardRef to TextInput) `{ kind?: 'text'|'name'|'email'|'password'|'phone'|'amount'|'search'|'note' = 'text', label?, icon?, trailing?, error?, multiline? (only honoured for 'note'), containerStyle?, ...TextInputProps }`. Filled `bgSurfaceAlt`, radius 12, min 52 (search 48), 1.5 ink border on focus, red border + warntri caption on `error`. Sets keyboard/autoComplete per kind, single line for all but `note`, `maxLength` from `FIELD_MAX_LENGTH` (name 40, email 254, password 128, phone 20, amount 15, search 60, note 120, text 100) unless passed. `password` has a built-in 48 eye toggle (`common.password.show/hide`). **SearchField** `{ value, onChangeText, ...TextFieldProps }` adds the search icon and a clear `x`.
```tsx
<TextField kind="email" label={t('auth.email')} icon="mail" value={email} onChangeText={setEmail} error={emailError} />
<TextField kind="password" label={t('auth.password')} icon="lock" value={pw} onChangeText={setPw} />
<SearchField value={query} onChangeText={setQuery} placeholder={t('people.search')} />
```

**BottomSheet** `{ visible, onClose, title?, subtitle?, children, inline? (absolute overlay instead of Modal, handles Android back), bottomPadding?, contentStyle?, testID? }`. `bgElevated`, top radius 28, grab 40x4, padding 20, overlay, 220ms slide, keyboard-avoiding, max 90% height. Use for pickers (e.g. `PersonPickerSheet`).
```tsx
<BottomSheet visible={open} onClose={close} title={t('expenses.picker.title')}>
  <SearchField value={q} onChangeText={setQ} /><Card>{matches.map((p) => <PersonRow key={p.id} compact {...p} onPress={() => pick(p.id)} />)}</Card>
</BottomSheet>
```

**OptionSheet** `{ visible, title, subtitle?, options: SheetOption[], onClose }`, `SheetOption = { key, icon, title, body?, iconColor?, danger?, disabled?, onPress }`. Rows 72 in one card, 44 neutral icon circle. **OptionRow** `{ option }` is exported for custom sheets.
```tsx
<OptionSheet visible={more} title={person.name} onClose={() => setMore(false)} options={[
  { key: 'edit', icon: 'edit', title: t('common.edit'), onPress: edit },
  { key: 'bin', icon: 'trash', title: t('people.detail.moveToBin'), danger: true, onPress: bin }]} />
```

**AddSheet** `{ visible, onClose, showCloseCoin? = true }`. Inline sheet with Expense / I gave / I got (`ADD_CHOICES`, routes `/add-expense`, `/add-transaction?direction=gave|received`) and the lime `x` coin over the nav. Already wired in `app/(tabs)/_layout.tsx`; screens do not render it.

**BottomNav** `TabBarProps & { addOpen, onAddPress, addRoute? = 'add-placeholder', icons? }`, plus `AddCoin`, `ADD_ROUTE`, `TAB_ICONS`, `tabBarHeight(insetBottom)`, `fabCenterFromBottom(insetBottom)`, **useTabBarSpace()** = bar height + bottom inset + 24. Tab screens: use it as ScrollView bottom padding.
```tsx
const bottom = useTabBarSpace();
<ScrollView contentContainerStyle={{ paddingHorizontal: spacing.screen, paddingBottom: bottom }}>...</ScrollView>
```

**EmptyState** `{ icon, title, body, ctaLabel?, onPress?, style? }` (32 icon in 64 circle, `title`, `caption`, optional secondary button). **ErrorState** `{ title?, body, onRetry, style? }` (secondary Retry). **Skeletons** live in `src/components/skeleton/`: `Skeleton.tsx` (`Skeleton`, `Bone`, `TextBone`, `SkeletonSwap`, shared pulse `useSkeletonPulse`), `ScreenSkeletons.tsx` (`HomeSkeleton`, `PeopleSkeleton`, `PersonSkeleton`, `ReportsSkeleton`, each in the shape of its screen) and `useScreenStatus.ts` (`useScreenStatus(ready)` keeps the skeleton up for at least `MIN_SKELETON_MS`).
```tsx
<EmptyState icon="users" title={t('people.empty.title')} body={t('people.empty.body')} ctaLabel={t('people.add.title')} onPress={add} />
<ErrorState body={t('people.loadError')} onRetry={retry} />
<SkeletonSwap loading={status === 'loading'} skeleton={<PeopleSkeleton />}>{list}</SkeletonSwap>
```

**SummaryCard** (`ui/SummaryCard.tsx`) the hero total card on Home, Reports and People: `SummaryCard` with `SummaryStat` items, tone palettes via `summaryPalette`, and a compact form (`COMPACT_SUMMARY`).

**Snackbar** (`ui/Snackbar.tsx`, mounted once in root, driven by `useSnackbarStore` / `showUndo(message, onUndo, onFinal?)`). Shows for 6 s above the tab bar or keyboard (`snackbarBottom`); used for Undo after deletes and removals.

**Rolling daily chart** (`src/components/reports/strip.ts`): the daily bars show the last `WINDOW_DAYS` (30) days ending today (`buildWindowDays`), crossing month boundaries with month labels, instead of the calendar month only.

**SyncDot** (= `SyncStatusPill`) no props. Renders null except `offline`, `offlinePending`, `error`; 8 dot + `meta` label; tap runs `syncNow()` when `canSync`. Still exported from `components/SyncStatusPill`: `getSyncPillKind`, `useSyncKind`, `formatLastSynced`, `dotColorFor`, `isSyncDotVisible`, `SYNC_DOT_KINDS`.
```tsx
<ScreenHeader variant="tab" title={monthYearLabel(0)} right={<SyncDot />} />
```

**ConfirmDialog** (mounted once in root, driven by `useDialogStore.show`). Card `bgElevated` radius 16, width `min(screen-40, 360)`, padding 24; Cancel = secondary, Confirm = primary or red-filled when `destructive`; 48 high; stacks via `shouldStackButtons`. Also `dialogWidth(screenWidth)`.

**Helpers** (`ui/format.ts`): `splitAmount(paisas) -> { symbol, number, negative }`, `toneForBalance(balance) -> 'in'|'out'|'neutral'`, `signFor(tone)`; `useCountUp(value, enabled, duration?)`.

### Balance selector (`src/lib/peopleBalances.ts`)
Single source for every per-person balance (Areesh rule). Money in integer paisas; `gave` adds, `received` subtracts; positive = they owe you; people with `deletedAt` are excluded.
- `usePeopleBalances(): { list: PersonBalance[], byId: Record<id, PersonBalance>, totals }`
- `PersonBalance = { id, name, phone?, balance, entryCount, lastActivityAt: number|null, person: MockPerson }`
- `totals = { receive, pay, receiveCount, payCount, settledCount, given, received, outstanding }` (all-time; `outstanding = receive - pay`)
- `usePersonBalance(id)`, `computePeopleBalances(people)` (pure), `filterBalances(list, 'all'|'theyOwe'|'iOwe'|'settled')`, `sortByBalanceDesc(list)`, `sortByRecentActivity(list)`, `entryTotalsBetween(list, start, end)` (given/received in a time range, e.g. a month).
```tsx
const { list, totals } = usePeopleBalances();
const owed = sortByBalanceDesc(filterBalances(list, 'theyOwe')).slice(0, 5);
const person = usePersonBalance(id); // person?.balance is the same number Home/People/Reports show
```

### i18n added (G1)
`nav.add.{title,a11y,expense,expenseDesc,gave,gaveDesc,got,gotDesc}`; `common.{prevMonth,nextMonth}`, `common.password.{show,hide}`, `common.amount.{in,out}`, `common.balance.{receive,pay,owesYou,youOwe,settled}`, `common.balance.{fromPeople,toPeople}.{one,other}` (pass `{ count }`), `common.person.{lastEntry,noEntries,remindA11y,a11ySettled,a11yOwesYou,a11yYouOwe}`, `common.expense.scanned`. Removed `nav.manual.*`. Kept `nav.addExpense` and `nav.scan.*` (Home and the scan screen still use them; G2 may drop `nav.addExpense` use).
