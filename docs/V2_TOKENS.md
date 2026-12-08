# TabKeep V2 tokens: Bahi ledger, Carbon Copy palette, Clerk type

Source: `design-v2/v2-c-ledger.html` (palette `carbon`, font `clerk`). Import everything from `src/theme`.
Never hardcode hex values, font names or raw radii in screens.

## Colours (`useTheme()`)

| Token | Design var | Dark | Light | Use |
|---|---|---|---|---|
| bgPrimary / paper | --paper | #121118 | #F1F0F4 | Screen and sheet background |
| bgSurface / bgElevated / surface | --surface | #1B1A24 | #FAFAFC | Cards, tab bar, dialogs, inputs |
| bgSurfaceAlt / raised | --raised | #262532 | #E5E3EC | Search field, segmented track, stub row, pressed rows, fn keys |
| textPrimary | --ink | #EEEDF7 | #17152B | Main text |
| textSecondary | --ink-2 | #B1AFC4 | #4A4760 | Supporting text |
| textTertiary | --ink-3 | #9694AB | #5B5870 | Meta, inactive tabs, dotted leaders |
| border / rule | --rule | #353347 | #D2CFDD | Card borders, grab handle |
| borderSoft / ruleSoft | --rule-2 | #2A2838 | #E2E0EA | Ruled lines between rows |
| brand / stamp | --brand | #B9ABFF | #40308F | Primary action, active tab, the coin, stamp, links |
| onBrand | --on-brand | #15122B | #F6F4FF | Text/icons on brand |
| accentSoft / brandSoft | --brand-soft | #2B2750 | #E1DCF5 | Avatar fill, soft brand chips |
| accent / onAccent | --ink / --paper | ink / paper | ink / paper | `=` key, max-emphasis inverse buttons |
| foil / warning | --foil | #F0B254 | #8A4700 | Focus ring, operator keys, offline pill, badges |
| foilSoft | --foil-soft | #3A2D14 | #F5E3C8 | Operator key fill, hero note gradient end |
| moneyIn / moneyInSoft | --in / --in-soft | #7AD3AE / #17322A | #17694D / #D8ECE2 | Money received ("got") |
| moneyOut / moneyOutSoft | --out / --out-soft | #FF939A / #3C1D22 | #B0242C / #F7DADB | Money given/spent, destructive |
| info | --k0 | #8DB4F2 | #2B5FA8 | Informational |
| onCategory | --on-cat | #17121A | #FFFDF8 | Icon/text on a category ink fill |
| ledgerMargin | --margin | out @ 40% | out @ 40% | 3px vertical margin rule before amount column |
| key / keyEdge / keyHighlight | --key / --key-edge / --key-hi | | | Keypad keys and 3D button edge |
| pressEdge | | rgba(0,0,0,.28) | rgba(0,0,0,.25) | Hard 3-4px bottom edge under brand buttons and the coin |
| shadow | --lift | rgba(0,0,0,.7) | rgba(31,26,36,.28) | Soft lift shadow colour |
| overlay | --scrim | rgba(0,0,0,.62) | rgba(23,21,43,.45) | Modal/sheet scrim |

Category inks (`chartPalette` dark, `chartPaletteLight` light, index = ink k0..k7):
dark `#8DB4F2 #A8A6BE #EBB04E #5FCBB4 #D99AEA #F090B5 #F0966A #C3CB6A`,
light `#2B5FA8 #62607A #A3620B #17786A #8A3FA0 #B0305C #A6481F #5E6B12`.
Defaults: Food k2, Rent k0, Bills k3, Transport k4, Other k1 (`CATEGORY_META`, `CATEGORY_META_LIGHT`).
Category chips/icons: ink fill + `onCategory` icon. Never signal category by colour alone (always name + icon).

Contrast: every text token is AA (4.5:1) on paper, surface and raised. Lowest: light out on outSoft 5.11, dark ink-3 on raised 5.11, light ink-3 on raised 5.38. Inks meet 3:1 as fills.

## Type (`fontFamily`, `textStyles`, `fontFor(role, weight)`)

- **Heading, Space Grotesk** (`fontFamily.heading*`): screen titles, section headers, sheet/dialog titles, avatar initials. Use `textStyles.display | screenTitle | title | sheetTitle`.
- **Body, Inter** (`fontFamily.body*`, legacy `regular/medium/semiBold/bold`): everything readable: row names, notes, buttons, labels, captions. Use `textStyles.body | bodyStrong | listItem | caption | label | button`.
- **Mono, IBM Plex Mono** (`fontFamily.mono*`): every amount, number, date/time meta, percentages, chart values, keypad digits, the stamp. Use `textStyles.heroAmount | numericLarge | numeric | numericSmall | meta | stamp`. These already include tabular, lining figures.
- Currency prefix ("Rs."): mono 500, half the amount size, `textTertiary`, small right gap (`textStyles.currencyPrefix` + your fontSize).
- Section labels: `textStyles.label` (Inter 600, 11px, uppercase, 1px tracking, `textTertiary`).
- Always set `fontFamily` explicitly. Never rely on `fontWeight`: React 19 ignores `Text.defaultProps`, so the global default does not apply and `fontWeight` on Android will not pick the right file. Need a weight dynamically? `fontFor('mono', '600')`.

Font names: `Inter_400Regular/500Medium/600SemiBold/700Bold`, `SpaceGrotesk_400Regular/500Medium/600SemiBold/700Bold`, `IBMPlexMono_400Regular/500Medium/600SemiBold`.

## Spacing, radius, borders, motion

- `spacing`: xs 4, sm 8, md 16, lg 24, xl 32, xxl 40. Screen padding 16 horizontal. Section gap 24.
- `radius`: sm 8 (icon tiles), md 12 (buttons, inputs, keys, segmented), lg 16 (cards, tiles), xl 24 (sheet tops), chip 10 (category icon chip), stamp 6, full (pills, avatars, coin). Legacy `card` 16, `button` 12 kept.
- `borderWidth`: hairline 1 (cards, rows), strong 1.5 (dashed coin ring, badges), stamp 2, margin 3 (ledger margin rule).
- Touch targets ≥ 44 (`minTouchTarget`). Rows 44 (ledger), 52 (settings), 60 (entries). Buttons 48, primary CTA 52.
- `motion.easing` = cubic-bezier(.2,.8,.2,1); sheet 360ms, push 340, stamp 320, fade 280, press 70.

## Motifs

- **Ruled ledger rows**: rows separated by `borderSoft` hairline, last row none; amount column right-aligned, mono, with a 3px `ledgerMargin` left border (use `borderLeftWidth: 3` solid; RN has no double border).
- **Dotted leader** between name and amount: 1px dotted `textTertiary` at 60% opacity.
- **Stub/total row**: `raised` fill with dashed `textTertiary` top and bottom borders, mono 600 total.
- **Tactile buttons**: primary = `brand` fill, `onBrand` text, `boxShadow: 0 3px 0 pressEdge`, press = translateY 3 and no shadow. Secondary = `surface` + `border` + `0 2px 0 keyEdge`. In/out buttons = soft fill + coloured text, no border.
- **Stamp** (save confirmation/toast): `surface` bg, 2px `stamp` border, radius 6, mono 600 12 uppercase, tracking 1, rotated -4deg, pops from scale 1.5 to 1 in 320ms.
- **Coin FAB** and tab bar live in `app/(tabs)/_layout.tsx`; do not re-implement.
- Icons: lucide via `src/components/icons.tsx`, `strokeWidth={1.6}`, 20 in rows, 22 in tab bar.

## Do / don't

- Do use `useTheme()` tokens and `textStyles`; spread then override colour only.
- Do put every number in mono, every title in Space Grotesk.
- Don't use pure #FFFFFF/#000000 text; use onBrand/onCategory/textPrimary.
- Don't use brand for money; money is moneyIn/moneyOut only.
- Don't add gradients/glows beyond the hero note (surface to foilSoft, 135deg).
