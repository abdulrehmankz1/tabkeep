# TabKeep Brand V3 - "Calm Ink + Lime"

> Superseded: the visual identity is now Option C: Editorial minimal (`docs/OPTIONS_ABC.md`, tokens in `src/theme/colors.ts`). The lime/ink palette and Inter wordmark below are historical only.

Trigger: a friend said the app feels "too much AI" (purple, gold foil, 3 fonts, stamp/ledger gimmicks, soft gradients).
Reference: neutral canvas, near-black ink, ONE lime accent, pill shapes, one sans.
Scope: design decision only. No app source was changed. Contrast ratios below were computed with a python script (WCAG 2.x).

## 1. Debate summary

| Role | Proposed | Attacked | Vote |
|---|---|---|---|
| Senior brand designer | Ink + one lime; brand = restraint, not ornament | Foil + purple = "generic AI fintech" | Ink + lime |
| Product designer | Fewer surfaces; lists on canvas, cards only for hero balance | Stamp/ledger metaphors add noise | Ink + lime |
| UI designer | 1 family, pill buttons/chips, flat fills, hairline borders | 3D keypad keys, gradients, heavy shadows | Ink + lime |
| UX researcher | Colour only where it carries meaning (money in/out, primary CTA) | Decorative colour dilutes the signals | Ink + lime |
| Graphic/identity designer | Wordmark "tabkeep" lowercase + a "tab" mark (bookmark/notch) in ink on lime | Gold foil/stamp as logo language | Ink + lime |
| Creative director | Lime is the single ownable thing; everything else neutral | 3+ accent hues, mascot-ish decoration | Ink + lime |
| Accessibility specialist | Lime is never text colour; lime = fill with ink text (15:1). Money never by colour alone (sign + arrow) | Lime text on white (1.24:1) | Ink + lime (conditional, adopted) |
| Pakistan fintech advocate | High contrast for sunlight, large tap targets (>=48dp), no thin weights, Latin/Roman Urdu readable at 15px, tabular digits; avoid pale pastel text | Light-grey-on-white tertiary text, 400-weight amounts | Ink + lime (min weight 500 for amounts) |
| Sceptic (defends purple) | Purple differentiates from bank apps; lime may look "crypto/neon" | Argued lime on white is weak, and green-lime vs money-in green may clash | Voted NO, then accepted after fixes: lime only as fill, money-in is a deeper bluish green, lime used on <=1 element per screen |

Final vote: 8 for, 1 against (sceptic, concerns recorded as rules R1/R2 below).

Key resolutions:
- Max colours: neutrals (ink ramp) + 1 accent (lime) + 2 semantic (in/out) + 2 utility (warning/info, rare). Total hue count on a screen: 3 at most.
- Money-in green (#136C3A light / #5FD59C dark) is deliberately darker/bluer than lime (#CFF560 / #D4F66A). In/out are also distinguished by sign (+/-) and arrow icon, so colour-blind users are covered. Red vs green luminance contrast is equal in light, so the sign is mandatory, not optional.
- Font: ONE family (Inter). Rejected Plus Jakarta/DM Sans/Urbanist: tnum support uncertain on RN Android, and Inter is already installed (no new dependency, no load-time regression on low-end phones). Identity comes from wordmark, lime and shape, not from a quirky typeface.
- Removed: gold foil, stamp, ledger margin line, all gradients, 3D keypad keys and edges, heavy shadows, emoji-like decoration, uppercase tracked labels as decoration.

## 2. FINAL decision

1. Neutral off-white canvas (slightly warm-green grey) with white surfaces, near-black ink. Dark theme is a true near-black with a faint green cast (not purple).
2. One accent: lime (#CFF560 light, #D4F66A dark). Used as FILL only (primary CTA, active chip, FAB, selected tab indicator). Text on lime is ink.
3. Text-safe "brand" colour is ink in light, lime in dark (lime is text-safe only on dark).
4. Money: in = green, out = red, always with sign and arrow.
5. Single family Inter, weights 400/500/600/700. Amounts use 600 with tabular + lining numerals.
6. Pills for buttons/chips/keypad keys; 20-24 radius for cards/sheets; flat; hairline borders; shadows only on floating layers.

Rules:
- R1: lime on at most one prominent element per screen (primary action or hero highlight).
- R2: never put lime as text/icon on a light background (1.24:1). Use `brand`.
- R3: never rely on colour alone for in/out.

## 3. Token table

Same key names as `darkColors` / `lightColors` in `src/theme/colors.ts`.

| Key | Dark | Light | Note |
|---|---|---|---|
| bgPrimary | #0C0F0D | #F4F5F1 | canvas |
| bgSurface | #151916 | #FFFFFF | cards |
| bgElevated | #1B201C | #FFFFFF | sheets/modals |
| bgSurfaceAlt | #1E231F | #E9EBE6 | inputs, chips idle, keypad keys |
| textPrimary | #F2F4EF | #0E1210 | |
| textSecondary | #B6BCB5 | #454B46 | |
| textTertiary | #98A097 | #5C635D | AA on all surfaces |
| border | #2E352F | #D5D9D2 | decorative divider |
| borderSoft | #222823 | #E4E7E0 | |
| moneyIn | #5FD59C | #136C3A | |
| moneyOut | #FF8C84 | #B3261E | |
| accent | #D4F66A | #CFF560 | FILL only (both themes) |
| onAccent | #0E1210 | #0E1210 | ink on lime, 15.2-15.5:1 |
| brand | #D4F66A | #0E1210 | text/icon safe |
| onBrand | #0E1210 | #F4F5F1 | |
| accentSoft | #232B12 | #EAF9BE | selected row tint |
| moneyInSoft | #143323 | #DDEFE3 | |
| moneyOutSoft | #3A1D1B | #F8E1DF | |
| warning | #F0B254 | #8A4B00 | |
| info | #8DB4F2 | #1F5A9E | |
| overlay | rgba(0,0,0,0.65) | rgba(14,18,16,0.45) | |
| paper | #0C0F0D | #F4F5F1 | = bgPrimary |
| surface | #151916 | #FFFFFF | = bgSurface |
| raised | #1E231F | #E9EBE6 | = bgSurfaceAlt |
| rule | #2E352F | #D5D9D2 | = border |
| ruleSoft | #222823 | #E4E7E0 | = borderSoft |
| brandSoft | #232B12 | #EAF9BE | = accentSoft |
| foil | #98A097 | #5C635D | neutral (= textTertiary), no gold |
| foilSoft | #1E231F | #E9EBE6 | neutral |
| onCategory | #0C0F0D | #FFFFFF | text on chart-coloured fills |
| ledgerMargin | transparent | transparent | line removed |
| key | #1E231F | #EDEFE9 | flat pill key |
| keyEdge | transparent | transparent | no 3D edge |
| keyHighlight | transparent | transparent | |
| pressEdge | rgba(255,255,255,0.06) | rgba(14,18,16,0.06) | pressed overlay only |
| shadow | rgba(0,0,0,0.5) | rgba(14,18,16,0.10) | floating layers only |
| stamp | #D4F66A | #0E1210 | = brand, stamp component should be removed |

Note: `key` light #EDEFE9 sits on a #FFFFFF card; on a #F4F5F1 canvas use bgSurfaceAlt (#E9EBE6). Keypad lives on the surface card.
Note: input/control outlines that must meet 3:1 use #8C938D (light) / #6A726B (dark); neither is a theme key. Prefer filled inputs (bgSurfaceAlt) so no outline is needed, or add `borderStrong` later.

### Verified contrast (WCAG)

Light: textPrimary/bg 17.24, /surface 18.87; textSecondary 8.17/8.94; textTertiary 5.64 (bg), 6.18 (surface), 5.15 (alt);
moneyIn 5.93 (bg), 6.49 (surface), 5.42 (soft); moneyOut 5.97, 6.54, 5.24 (soft); onAccent on lime 15.17; onBrand on ink 17.24;
warning 6.80; info 6.97; UI outline #8C938D on white 3.15.
Dark: textPrimary 17.40 (bg), 16.04 (surface); textSecondary 9.17; textTertiary 6.60 (surface), 5.94 (alt);
moneyIn 10.54, 9.71, 7.52 (soft); moneyOut 8.57, 7.90, 6.81 (soft); onAccent on lime 15.45; lime vs bg 15.77;
warning 9.47; info 8.41; UI outline #6A726B on surface 3.58.
Known weak point: lime vs light canvas is 1.14:1, so lime shapes on light need an ink label inside or an ink outline when standing alone (R2).

### chartPalette (dark, muted, 8, on #151916 all >= 8.0:1)

`['#8FB3E0','#A9B0A8','#E3B35E','#69CDB7','#C79BDA','#EE97AE','#EDA27A','#BFCB6C']`

### chartPaletteLight (all >= 4.74:1 vs white, so white onCategory labels pass)

`['#2F5D8A','#5E655F','#9A6212','#1F7A6B','#7A4E8C','#A8445F','#B5532A','#6B7A1E']`

Chart rule: first slice/series uses blue; never use lime in charts. Always add labels/percentages, not colour alone.

## 4. Font decision

- Package: `@expo-google-fonts/inter` (already in package.json, ^0.4.2). REMOVE `@expo-google-fonts/space-grotesk` and `@expo-google-fonts/ibm-plex-mono` (and their `useFonts` imports).
- Exported names: `Inter_400Regular`, `Inter_500Medium`, `Inter_600SemiBold`, `Inter_700Bold`.
- Numerals: Inter ships `tnum` and `lnum`; keep `fontVariant: ['tabular-nums','lining-nums']` on all amounts. Hero amount: 600 weight, letterSpacing -0.5.
- Urdu/Roman Urdu: Roman Urdu is Latin, so Inter reads well at 15px+ with x-height; keep body >= 15, caption >= 12, no weight 300 or lighter. If Urdu script is added later, pair with `@expo-google-fonts/noto-nastaliq-urdu` for Urdu strings only (separate role, not now).

`src/theme/typography.ts` mapping (keep every token name):

```
regular/body/monoRegular/headingRegular        -> 'Inter_400Regular'
medium/bodyMedium/mono/monoMedium/headingMedium -> 'Inter_500Medium'
semiBold/bodySemiBold/monoSemiBold/headingSemiBold -> 'Inter_600SemiBold'
bold/bodyBold/heading/headingBold              -> 'Inter_700Bold'
```

Type adjustments (no new tokens): display and screenTitle use headingBold (Inter 700) with letterSpacing -0.6/-0.3 (Inter needs less negative tracking than Space Grotesk); `label` drops `textTransform: 'uppercase'` and letterSpacing 1 becomes 0.2 (sentence case, 12/600); `stamp` style mapped to `label`, then deleted when its last consumer is gone.

## 5. UI rules

- Radius scale: 8 (small tags), 12 (inputs), 20 (cards), 28 (sheets top corners), 999 (pills: buttons, chips, keypad keys, FAB, avatars). No other values.
- Shadow policy: none on cards, rows, buttons, keypad. Hairline border (borderSoft) or fill contrast defines surfaces. Shadow allowed ONLY on bottom sheets, menus, toasts: offsetY 8, radius 24, colour `shadow`. Elevation on Android: 0 except those.
- Gradients: none anywhere (splash, cards, share card, buttons).
- Primary button: pill, 52dp high, fill `accent`, label `onAccent` 600/15. Pressed: opacity 0.85 (no scale bounce needed).
- Secondary button: pill, fill `bgSurfaceAlt`, label `textPrimary`. Destructive: fill `moneyOutSoft`, label `moneyOut`.
- Chips: pill, 36dp; idle fill `bgSurfaceAlt` + `textSecondary`; active fill `accent` + `onAccent` (as in reference). Quick-amount chips same.
- Keypad keys: flat pill-ish (radius 999, or 28 for 56dp keys), fill `key`, digit 24/500 tabular, no edge, no highlight, no press-down offset; pressed = `pressEdge` overlay. Backspace icon, not text. Min 56dp height, 8dp gap.
- Amount display: large 600 Inter, currency prefix "Rs" in textSecondary at 60% size, sign always shown on lists (+ in moneyIn, - in moneyOut) with a small up-right/down-left arrow in the avatar/row.
- Cards: radius 20, fill bgSurface, padding 16-20. Lists sit directly on canvas with `borderSoft` hairline between rows. Max one hero card per screen.
- Icons: Lucide-style outline, 24dp, stroke 1.75, round caps/joins, colour `textPrimary` (active) / `textTertiary` (idle). Tab bar: active = ink icon + label; centre add button = lime circle FAB 56dp with ink plus. No filled/duotone/emoji icons; categories use a neutral avatar (initial or outline glyph in bgSurfaceAlt), not coloured emoji.
- Remove: stamp component, ledger margin line, foil badges, paper textures, uppercase tracked section headers (use sentence case 13/600 textSecondary).
- Min touch target 48dp, body text >= 15, no text below 12, no text colour lighter than textTertiary.
- Motion: 150-220ms ease-out fades/slides only; no bounce; respect reduce-motion.

## 6. Logo, icon, splash

- Wordmark: lowercase "tabkeep" in Inter 700, letterSpacing -0.5, ink (#0E1210) on light, #F2F4EF on dark. The "t" crossbar is the only custom touch (optional).
- Mark: a rounded-square (radius 28% of side) in ink #0E1210 with a lime #CFF560 bookmark tab notch/ribbon cut into the top-right; reads as "tab" + "keep". Single flat shape, no gradient, no gloss, no purple.
- App icon (icon.png, 1024): background #CFF560 full-bleed, mark in ink #0E1210 centred, mark ~56% of canvas. Alt option if lime-on-store looks too loud: ink #0E1210 background with lime mark. Decision: LIME background (it is the ownable colour, and stands out among white/blue bank icons).
- Android adaptive icon: `android-icon-background.png` = solid #CFF560; `android-icon-foreground.png` = ink #0E1210 mark inside the 66% safe zone (transparent bg); `android-icon-monochrome.png` = same mark, black on transparent. `app.json` adaptiveIcon.backgroundColor = "#CFF560".
- Splash: background #F4F5F1 (light) and #0C0F0D (dark); centre = ink mark (light) / lime mark (dark) at 160dp with wordmark below at 28/700; no animation beyond a 200ms fade. `app.json` expo-splash-screen: `backgroundColor` "#F4F5F1", `dark.backgroundColor` "#0C0F0D"; `splash-icon.png` = ink mark, `splash-icon-light.png` (used for the dark variant) = lime mark. Replace the existing red/green/lavender coin animation in `AnimatedSplash.tsx` (constants INK #121118, RED, GREEN, LAVENDER) with the static mark + fade, or at most one lime circle scaling in.
- Share cards (PDF/image/WhatsApp): white background, ink text, lime used only on the header pill and total chip; wordmark bottom-left in textTertiary. No foil, no stamp.

## Migration checklist (for the implementer)

1. Replace values in `src/theme/colors.ts` per section 3 (keys unchanged).
2. Re-map `typography.ts` per section 4; uninstall the two unused font packages and update `useFonts`.
3. Grep and fix hard-coded colours: `AnimatedSplash.tsx` (INK, RED, GREEN, LAVENDER, #C4727A), `app.json` (#121118 x3).
4. Audit any use of `colors.accent` as text/icon colour on light backgrounds; switch to `colors.brand`.
5. Flatten keypad (`add-expense.tsx`), remove stamp/ledger/foil consumers, drop shadows and gradients on cards.
6. Regenerate icon/splash assets per section 6.
