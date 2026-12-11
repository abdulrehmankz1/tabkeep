# TabKeep identity options A / B / C

Three complete identities for the same product. Each has its own Color Hunt palette, font pairing, icon family, chart style and component treatment. Shared foundations live in `src/previews/`:

- `themes.ts`: `THEMES`, `THEMES_DARK`, `previewTheme(id, dark)`
- `fonts.ts`: `usePreviewFonts()`, `FONTS`, `TYPE` (type scale per option), `URDU_TEXT`
- `icons.ts`: `ICONS.A | B | C` with identical keys, `ICON_DEFAULTS`
- `charts.tsx`: `DailyBars`, `CategoryBars`, `Donut`, `Sparkline`, `formatRs`

Rules common to all three: no gradients, no purple or blue, no neon, no glow, no glassmorphism, no emoji. One accent per option. Green and red appear only as `receive` (money coming to you) and `pay` (money you owe). Nothing under 12px, body 15, buttons and inputs 16. All text tokens pass WCAG AA (4.5:1), computed numerically.

---

## Option A: Quiet paper

**Concept:** a well-kept paper ledger, forest ink on warm paper, calm enough to open every day.

**Palette:** https://colorhunt.co/palette/1e3b2f7f8c6ac8b48af5f0e6 (`#1E3B2F` forest, `#7F8C6A` sage, `#C8B48A` sand, `#F5F0E6` paper). Why: deep forest reads as money and trust without bank blue, and the paper and sand keep the screen warm and unhurried.

How the four colours are used: paper = page, forest = accent and buttons (and the base of ink), sage = chart bars, sand = dark-mode accent and the last step of the category ramp.

| Token | Light | Dark |
|---|---|---|
| page | `#F5F0E6` | `#111A15` |
| card | `#FFFFFF` | `#1A251F` |
| hairline | `#E3DBCB` | `#2D3B32` |
| ink | `#17241D` | `#F5F0E6` |
| inkSecondary | `#55604F` | `#B9BDA9` |
| inkTertiary | `#656D59` | `#939A84` |
| accent | `#1E3B2F` | `#C8B48A` |
| accentInk | `#FFFFFF` | `#17241D` |
| accentText | `#1E3B2F` | `#D3C29C` |
| accentSoft | `#E6EADB` | `#2A3328` |
| panel | `#FFFFFF` | `#1A251F` |
| panelInk | `#17241D` | `#F5F0E6` |
| panelMuted | `#55604F` | `#B9BDA9` |
| bar | `#7F8C6A` | `#7F8C6A` |
| barTrack | `#EDE6D6` | `#26332B` |
| receive | `#2C6A4A` | `#86C29A` |
| pay | `#A33B2E` | `#EA9280` |
| receiveSoft | `#E1ECE2` | `#1E3B2F` |
| paySoft | `#F6E4DF` | `#43231D` |

Category ramp (light): `#1E3B2F` `#4F6A52` `#7F8C6A` `#A9A47E` `#C8B48A`. Radii: card 16, input 12, button 14.

Contrast:

| Pair | Light | Dark |
|---|---|---|
| ink on page | 14.15 | 15.64 |
| inkSecondary on page | 5.83 | 9.23 |
| inkTertiary on page | 4.76 | 6.09 |
| inkTertiary on card | 5.41 | 5.42 |
| accentInk on accent | 12.20 | 7.92 |
| accentText on page | 10.74 | 10.12 |
| panelInk on panel | 16.07 | 13.92 |
| panelMuted on panel | 6.62 | 8.22 |
| receive on page | 5.66 | 8.62 |
| pay on page | 5.74 | 7.55 |
| receive on receiveSoft | 5.29 | 5.92 |
| pay on paySoft | 5.30 | 5.96 |
| bar on chart surface (3:1) | 3.58 | 4.41 |

**Fonts:** Newsreader (display, 500/600) + Figtree (text and numerals, 400/500/600/700, has tabular figures). Hero amount is set in Newsreader 500, row amounts in Figtree 600 tabular.

| Role | Font | Size / line |
|---|---|---|
| display | Newsreader 500 | 40 / 46 |
| heroAmount | Newsreader 500, tabular | 40 / 46 |
| screenTitle | Newsreader 600 | 26 / 32 |
| sheetTitle | Newsreader 600 | 21 / 28 |
| title | Figtree 600 | 18 / 25 |
| body / bodyMedium / bodyStrong | Figtree 400 / 500 / 600 | 15 / 22 |
| label, caption | Figtree 600 / 400 | 13 / 18 |
| meta, stamp, tabLabel | Figtree 500 / 600 | 12 / 16-17 |
| button, input | Figtree 600 / 400 | 16 / 22 |
| numeric (rows) | Figtree 600 tabular | 16 / 22 |
| numericMedium / numericLarge | Figtree 600 / Newsreader 500 | 20 / 26, 28 / 34 |

**Icons:** Phosphor (`phosphor-react-native`), weight `regular`, 24px; active tab uses weight `fill`. Soft terminals suit the serif.

**Charts:** daily = slim fully rounded bars, each on a soft full-height track; today in forest, selected in ink, the rest sage. Categories = one row per category with a 6px rounded progress line. Donut = thin 12px ring with round caps and gaps, total in the centre. Sparkline = 1.75px line with an end dot.

**Components:** white cards on paper with a hairline border and no shadow; 16 radius; filled forest primary button; bottom sheets with a paper background; segmented controls as underlines. Motion: 180-220ms ease-out fades and slides with Reanimated, light haptic on save.

**Why it does not look AI-made:** a serif for titles and the hero amount, an earthy single-hue palette, no gradient hero card, no coloured icon tiles, flat surfaces with hairlines.

---

## Option B: Ink panel

**Concept:** a dark espresso summary panel with amber figures on a cream page, like a cash book under a desk lamp.

**Palette:** https://colorhunt.co/palette/fef3e2f4ae52d4621a2a1a0e (`#FEF3E2` cream, `#F4AE52` amber, `#D4621A` burnt orange, `#2A1A0E` espresso). Why: espresso and amber give weight and warmth, the feel of a premium notebook, with no blue, purple or neon anywhere.

How the four colours are used: cream = page, espresso = ink and the hero panel, amber = the single accent (fills and figures on the panel), burnt orange = darkened for accent text on light surfaces and the middle of the category ramp.

| Token | Light | Dark |
|---|---|---|
| page | `#FEF3E2` | `#170E07` |
| card | `#FFFFFF` | `#2A1A0E` |
| hairline | `#EFDFC6` | `#44301E` |
| ink | `#2A1A0E` | `#FEF3E2` |
| inkSecondary | `#6B5846` | `#CDB89C` |
| inkTertiary | `#7C6854` | `#A8927A` |
| accent | `#F4AE52` | `#F4AE52` |
| accentInk | `#2A1A0E` | `#2A1A0E` |
| accentText | `#A2470F` | `#F4AE52` |
| accentSoft | `#FCE4BF` | `#4A3319` |
| panel | `#2A1A0E` | `#38240F` |
| panelInk | `#FEF3E2` | `#FEF3E2` |
| panelMuted | `#C2AB8E` | `#C9B397` |
| bar | `#8A6A3E` | `#9A7848` |
| barTrack | `#F3E5CE` | `#3A2917` |
| receive | `#2A7449` | `#7CC596` |
| pay | `#B23A1E` | `#F0906A` |
| receiveSoft | `#DFEEDF` | `#1E3A29` |
| paySoft | `#FBE0D2` | `#4A2114` |

Category ramp (light): `#2A1A0E` `#8A4A14` `#D4621A` `#F4AE52` `#F9D7A6`. Radii: card 20, input 14, button 16.

Contrast:

| Pair | Light | Dark |
|---|---|---|
| ink on page | 15.27 | 17.36 |
| inkSecondary on page | 6.15 | 9.92 |
| inkTertiary on page | 4.83 | 6.40 |
| inkTertiary on card | 5.30 | 5.63 |
| accentInk on accent | 8.80 | 8.80 |
| accentText on page | 5.55 | 10.00 |
| panelInk on panel | 15.27 | 13.40 |
| panelMuted on panel | 7.59 | 7.27 |
| receive on page | 5.18 | 9.33 |
| pay on page | 5.44 | 8.08 |
| receive on receiveSoft | 4.72 | 6.08 |
| pay on paySoft | 4.75 | 5.86 |
| bar on chart surface (3:1) | 3.36 | 3.61 |

Note: amber `accent` is a fill colour. On the cream page it is only 1.74:1, so never use it for text or thin icons on light surfaces; use `accentText` (`#A2470F`, 5.55:1) there. Amber buttons carry espresso labels (8.80:1). On the panel amber is 8.80:1 and can be text.

**Fonts:** Bricolage Grotesque (display, 600/700) + IBM Plex Sans (text, 400/500/600) + IBM Plex Mono (all amounts, dates and stamps). The Google build of Plex Sans has no tabular feature, so every amount uses Plex Mono.

| Role | Font | Size / line |
|---|---|---|
| display | Bricolage Grotesque 700 | 40 / 44 |
| heroAmount | IBM Plex Mono 600 | 36 / 44 |
| screenTitle | Bricolage Grotesque 700 | 24 / 30 |
| sheetTitle, title | Bricolage Grotesque 600 | 20 / 26, 18 / 24 |
| body / bodyMedium / bodyStrong | IBM Plex Sans 400 / 500 / 600 | 15 / 22 |
| label, caption | IBM Plex Sans 600 / 400 | 13 / 18 |
| meta, stamp | IBM Plex Mono 500 | 12 / 16-17 |
| tabLabel | IBM Plex Sans 600 | 12 / 16 |
| button, input | IBM Plex Sans 600 / 400 | 16 / 22 |
| numericSmall / numeric | IBM Plex Mono 500 | 13 / 18, 16 / 22 |
| numericMedium / numericLarge | IBM Plex Mono 500 / 600 | 20 / 26, 26 / 32 |

**Icons:** Tabler (`@tabler/icons-react-native`), 24px, stroke 2; active tab stroke 2.5. Sturdy and geometric, matches the grotesque.

**Charts:** drawn on the dark panel. Daily = solid bars with 2px corners in dim bronze, dashed guide lines, the selected (or today's) bar in amber with a value pill above it. Categories = one stacked horizontal bar in the espresso-to-amber ramp with a mono legend (share and amount). Donut = thick 22px segmented ring with small gaps. Sparkline = mini bars with the last one in amber.

**Components:** one dark panel per screen as the anchor (balance, month total, person total), white cards on cream below it, 20 radius, amber primary button with espresso label, mono figures right aligned. Motion: panel numbers count up (existing `useCountUp`), pill slides between bars with a Reanimated spring, medium haptic on confirm.

**Why it does not look AI-made:** the dark block is flat espresso, not a gradient; figures are in a real mono face; the display face has visible character; amber is used sparingly as a signal rather than as decoration.

---

## Option C: Editorial minimal

**Concept:** a printed statement: white page, black ink, hairline rules, large serif figures and one clay accent.

**Palette:** https://colorhunt.co/palette/607456eee0ccba6a4c7b2525 (`#607456` sage, `#EEE0CC` cream, `#BA6A4C` clay, `#7B2525` oxblood). Why: it supplies exactly the three signals a ledger needs (clay accent, sage for money in, oxblood for money owed) in muted print-like tones, leaving everything else black on white.

How the four colours are used: clay = accent (darkened to `#A8573A` so white labels pass 4.5:1), sage = `receive` (darkened to `#566A4D`), oxblood = `pay` as is, cream = hairlines, tracks and soft tints.

| Token | Light | Dark |
|---|---|---|
| page | `#FFFFFF` | `#141110` |
| card | `#FFFFFF` | `#141110` |
| hairline | `#E8DCCB` | `#35302B` |
| ink | `#1A1614` | `#F4EDE3` |
| inkSecondary | `#5A524A` | `#B9AEA1` |
| inkTertiary | `#756C62` | `#94897D` |
| accent | `#A8573A` | `#D48B6C` |
| accentInk | `#FFFFFF` | `#1A1614` |
| accentText | `#A8573A` | `#DE9879` |
| accentSoft | `#FAF4EA` | `#2E211B` |
| panel | `#FFFFFF` | `#1D1917` |
| panelInk | `#1A1614` | `#F4EDE3` |
| panelMuted | `#5A524A` | `#B9AEA1` |
| bar | `#9A8F80` | `#857B6F` |
| barTrack | `#F3EADC` | `#27221F` |
| receive | `#566A4D` | `#A3BC97` |
| pay | `#7B2525` | `#E58F88` |
| receiveSoft | `#E9EEE5` | `#232C20` |
| paySoft | `#F3E1DE` | `#3A1B1B` |

Category ramp (light): `#1A1614` `#A8573A` `#607456` `#9A8F80` `#D9CDBB`. Radii: card 0, input 4, button 999 (pill).

Contrast:

| Pair | Light | Dark |
|---|---|---|
| ink on page | 17.97 | 16.17 |
| inkSecondary on page | 7.66 | 8.62 |
| inkTertiary on page | 5.15 | 5.49 |
| inkTertiary on card | 5.15 | 5.49 |
| accentInk on accent | 5.14 | 6.60 |
| accentText on page | 5.14 | 7.94 |
| panelInk on panel | 17.97 | 15.01 |
| panelMuted on panel | 7.66 | 8.00 |
| receive on page | 5.89 | 9.13 |
| pay on page | 9.84 | 7.71 |
| receive on receiveSoft | 5.00 | 7.02 |
| pay on paySoft | 7.80 | 6.37 |
| bar on chart surface (3:1) | 3.17 | 4.53 |

**Fonts:** Instrument Serif (display and hero figures, regular + italic; one weight, so size carries hierarchy) + Instrument Sans (text and row amounts, 400/500/600, tabular figures) + Geist Mono (uppercase labels, dates, index numbers).

| Role | Font | Size / line |
|---|---|---|
| display | Instrument Serif 400 | 44 / 48 |
| heroAmount | Instrument Serif 400 | 48 / 52 |
| screenTitle | Instrument Serif 400 | 30 / 34 |
| sheetTitle | Instrument Serif 400 | 24 / 28 |
| title | Instrument Sans 600 | 17 / 24 |
| body / bodyMedium / bodyStrong | Instrument Sans 400 / 500 / 600 | 15 / 23 |
| label, stamp | Geist Mono 500, uppercase, +0.8 tracking | 12 / 16 |
| caption | Instrument Sans 400 | 13 / 19 |
| meta | Geist Mono 400 | 12 / 17 |
| tabLabel | Instrument Sans 500 | 12 / 16 |
| button, input | Instrument Sans 600 / 400 | 16 / 22 |
| numeric (rows) | Instrument Sans 500 tabular | 16 / 22 |
| numericMedium / numericLarge | Instrument Sans 500 / Instrument Serif 400 | 20 / 26, 32 / 36 |

**Icons:** Iconoir (`iconoir-react-native`), 22px, stroke 1.25; active tab stroke 1.75. Thin lines match the hairline rules.

**Charts:** daily = 1px hairline stems with a dot on top over an ink baseline; today's dot in clay, selected dot ringed. Categories = numbered rows (01, 02 ...) between hairlines, each with a 2px rule whose length is the share. Donut = 3px hairline ring in ink with the largest slice in clay. Sparkline = 1px ink line with a clay end dot.

**Components:** no cards at all: sections are separated by hairlines and white space; square corners; pill buttons (clay filled for primary, ink outline for secondary); inputs are underlined fields; lists look like a statement table. Motion: almost none, 150ms opacity only; selection haptic only.

**Why it does not look AI-made:** no cards, no shadows, no rounded tiles, no icon backgrounds; hierarchy comes from type size and rules the way print does.

---

## Shared decisions

- **Urdu:** Roman Urdu uses each option's Latin text face. Urdu script uses Noto Nastaliq Urdu in all options (`URDU_TEXT`: 16px with 36 line height, Nastaliq needs the room).
- **Component kit:** keep the existing `src/components/ui` kit and restyle it from tokens (`Card`, `Row`, `ListRow`, `TextField`, `ActionButton`, `BottomSheet`, `SegmentedUnderline`, `Chip`, `AmountText`, `HeroNumber`). No new UI library.
- **Motion and haptics:** `react-native-reanimated` 4.5 and `expo-haptics`, both already in the dev-client APK. No Moti.
- **Not added, on purpose:** `@gorhom/bottom-sheet` and `@shopify/flash-list` are not installed and not needed (the existing `BottomSheet` and `FlatList` are enough); `@shopify/react-native-skia` is not installed and would need a rebuild.
- **Charts:** custom `react-native-svg` components in `src/previews/charts.tsx`. `react-native-gifted-charts` stays installed for the current app, but the three styles above need exact control of tracks, pills and stems, which is simpler in plain SVG.
- **No rebuild needed:** everything added is JS or font assets. Fonts load at runtime through `expo-font` (already native); icons render through `react-native-svg` 15.15.4 (already native).
- **Bundle care:** `icons.ts` imports Phosphor and Tabler per icon file, so only the 41 used icons are bundled. Iconoir only exposes a root entry, so its whole set is bundled for option C.

## Icon name map

`ICONS.A.home`, `ICONS.B.home`, `ICONS.C.home` all take `{ size, color, active }`. Keys: home, people, reports, account, add, search, back, chevronLeft, chevronRight, chevronDown, close, calendar, edit, delete, share, receipt, addPerson, eye, eyeOff, backspace, check, settings, bell, receive, pay, history, more, filter, camera, wallet, cloud, lock, info, warning, signOut, language, theme, download, phone, tag, note.

## Comparison

| | A Quiet paper | B Ink panel | C Editorial minimal |
|---|---|---|---|
| Mood | calm, warm, homely | confident, rich, dense | austere, print-like |
| Page / accent | paper `#F5F0E6` / forest `#1E3B2F` | cream `#FEF3E2` / amber `#F4AE52` | white `#FFFFFF` / clay `#A8573A` |
| Display font | Newsreader | Bricolage Grotesque | Instrument Serif |
| Text font | Figtree | IBM Plex Sans | Instrument Sans |
| Amounts | Figtree tabular | IBM Plex Mono | Instrument Sans tabular, serif for hero |
| Icons | Phosphor regular / fill | Tabler stroke 2 | Iconoir stroke 1.25 |
| Daily chart | rounded bars on track | bars + amber highlight + pill | hairline stems with dots |
| Surfaces | white cards, hairline, r16 | dark panel + white cards, r20 | no cards, rules, r0 |
| Sunlight legibility | very good | best (heavy weights, strong contrast) | good, thin strokes are the weak spot |
| Older users | best | good | weakest (thin icons, single-weight serif) |
| Risk | least distinctive | warm page is the strongest flavour | may feel sparse for a utility app |

## Recommendation

Option A, Quiet paper.
It is the most legible for the widest range of users (older people, outdoors, long Roman Urdu words) and its forest-on-paper palette says "trustworthy money" without any fintech cliche.
Take one idea from B: IBM Plex Mono or the value pill are easy to borrow later, but A is the safest base to build the whole app on.
