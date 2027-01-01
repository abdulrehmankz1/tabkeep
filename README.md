# TabKeep

Offline-first expense tracker and personal ledger (khata) for Android and iOS, with on-device receipt and log-sheet scanning, optional cloud sync, and read-only live share links.

TabKeep tracks daily and monthly spending, keeps a running khata (udhaar) with friends and family, and shows where your money goes with reports and charts. Everything works offline: data lives on your device in a local database. Signing in is optional and adds backup and sync across devices.

Current version: **1.2.2**. Design language: **Calm Ink + Lime** (Inter, rounded white cards, lime accent, light and dark themes).

## Features

### Expenses
- Default categories (Food, Rent, Bills, Transport, Medicine, Other) that you can rename, recolour, re-icon or delete, plus your own custom categories
- Home dashboard: month total with a category breakdown, tappable **Today** and **Daily average** tiles, and recent activity grouped by day
- Add expenses with a numeric keypad that supports simple arithmetic, a note, date and time
- Full **History** with a category dropdown filter, a per-day list, and expense detail
- **Daily average** screen explaining how the average is calculated
- **Undo** snackbar after deleting an expense, person, entry or category

### Scanning
- **Receipt scan:** on-device OCR extracts amount, merchant and date; a review screen lets you correct them before saving
- **Log sheets:** scan handwritten or printed pages (single or batch), map columns, merge pages and review rows before importing them as expenses
- Recognition runs on the device; images are not uploaded

### People and khata (lending ledger)
- Money given and received per person with a running balance ("owes you" / "you owe")
- Compact balance card with Given and Received totals, and entries grouped by day
- Edit or delete entries and people (with Undo), import contacts when adding someone
- Khata balances are kept separate from spending totals in Home and Reports

### Sharing
- Share a person's account or an expense list as **PDF**, **image** or a **WhatsApp message**
- **Live read-only link:** a person's ledger can be viewed in a browser without an account. The viewer page lives in `share-web/` and is served from GitHub Pages; data is fetched from Supabase through a token-based RPC, and a link can be revoked at any time

### Reports
- Month overview: total, daily average, biggest expense
- Category breakdown with percentages
- Rolling **last 30 days** chart (highest, lowest and today highlighted) for the current month, full-month view for past months
- Month switcher and shareable report image

### Bin
- Deleted expenses and people go to a Bin; restore them within the retention window or they are purged automatically

### Account, sync and backup
- Email sign-in (sign up, forgot and reset password) with a sync status chip showing online or offline state
- Offline-first sync with Supabase: changes are queued locally and pushed when online, with tombstones for deletes
- Local **backup and restore** to a file you control, and **CSV export**
- **Profile** with photo (gallery or camera, with Undo on removal)

### Personalization
- **Languages:** English and Roman Urdu (commonly used English words such as month names, default category names and "Backup" stay in English)
- **Theme:** light, dark or system
- **Currency:** PKR, USD, EUR, GBP, INR, AED, SAR (formatting only; stored values are unchanged)
- Respects the system font size (capped per text role), single-line buttons and chips, and haptic feedback

## Project Structure

```
app/                       File-based routes (expo-router)
  (auth)/                   Onboarding, sign in/up, forgot and reset password
  (tabs)/                   Home, People, Reports, Account
  expense/[id].tsx           Expense detail
  person/[id].tsx            Person detail (khata)
  people-month.tsx           Monthly summary for everyone or one person
  add-expense.tsx, add-person.tsx, add-transaction.tsx
  scan-receipt.tsx, receipt-review.tsx, scan-log-sheet*.tsx, log-sheet*.tsx
  history.tsx, expense-list.tsx, daily-average.tsx, report-detail.tsx
  currency.tsx, language.tsx, theme.tsx, profile.tsx, backup.tsx, bin.tsx, about.tsx

src/
  components/               Shared UI: ui/ (SummaryCard, Row, Chip, buttons), skeleton/,
                            motion/, charts/, composer/, people/, home/, reports/
  db/                       WatermelonDB schema, models and repositories
  lib/                      Pure logic: money, OCR parsing, categories, daily spend, share links,
                            PDF generation, backup/export, sync/ (engine, mapping, tombstones)
  store/                    Zustand stores (expenses, people, categories, settings, snackbar, auth)
  i18n/                     en and ur locales with key parity tests
  theme/                    Colour tokens, spacing, typography, useTheme()
  __tests__/                Jest tests

share-web/                  Static live-share viewer (single self-contained page)
supabase/                   schema.sql, migrations/ and SQL tests
scripts/build-apk.sh        Release APK build
docs/                       Brand, layout, type scale and E2E reports
design-v3/                  Design explorations
```

## Tech Stack

- **Expo SDK 57, React Native 0.86, TypeScript, expo-router**
- **WatermelonDB** for the local database; **Supabase** for auth, sync and share links
- **Zustand** for state
- **@react-native-ml-kit/text-recognition** for on-device OCR
- **React Native Animated** (native driver) for most motion; **react-native-reanimated** and gesture handling for gesture-driven pieces
- **react-native-svg** and **react-native-gifted-charts** for charts
- **expo-file-system, expo-sharing, expo-print** for PDF, CSV and backup files
- **Jest** (jest-expo) for tests

## Getting Started

```bash
npm install
npx expo run:android   # or: npx expo run:ios
```

The app uses native modules (camera, OCR, WatermelonDB), so it needs a **development build**; Expo Go is not supported.

Cloud features need a Supabase project. Apply `supabase/schema.sql` and the files in `supabase/migrations/` in order, then set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in your `.env` (see `.env.example`). The app still works fully offline without it.

## Scripts

```bash
npm run start    # Metro with dev client
npm run android  # build and run on Android
npm run ios      # build and run on iOS
npm run lint     # ESLint
npm run test     # Jest
npm run apk      # build a release arm64 APK into dist/
npx tsc --noEmit # type check
```

## Design notes

- **Offline-first:** every feature works without a network; sync is optional and runs in the background when signed in.
- **Money handling:** amounts are stored as integers in minor units (paisas) to avoid floating-point errors; currency switching changes formatting only. Expenses are stored as negative amounts.
- **Theming:** screens read colours through `useTheme()`; shared components (cards, rows, chips, summary card, skeletons) keep spacing and gutters consistent across screens.
- **Skeletons:** each screen has a loading skeleton built from shared primitives that mirrors its real layout.
- **Safety:** deletes are soft and undoable; sync uses tombstones so deletions propagate correctly.
