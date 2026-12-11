# TabKeep Type Scale (Direction C: Calm Ink + Lime)

Source of truth: `src/theme/typography.ts` (`fontFamily`, `textStyles`, `maxFontScale`, `typeRole`, `fontFor`). Fonts are loaded in `app/_layout.tsx`. Visual reference: `design-v3/c/`.

## Families

| Role | Family | Used for |
|---|---|---|
| heading | Inter 600 / 700 | display, screen and sheet titles, row headings |
| body | Inter 400 / 500 / 600 | body copy, list items, buttons, inputs, labels |
| numeric | Inter 500 / 600, tabular + lining numerals | every amount, hero total, counts |
| urdu | Noto Nastaliq Urdu 400 / 600 | Urdu script text (needs extra line height, always wraps) |

Inter is the only Latin family. No serif, no monospace, no uppercase letter-spaced labels: the editorial (Instrument Serif / Instrument Sans / Geist Mono) pass is retired. The `heading`, `mono` and `amount` keys in `fontFamily` are aliases that resolve to Inter weights.

## Final table

| Role | Weight | Size | Line | Letter spacing | maxFontSizeMultiplier |
|---|---|---|---|---|---|
| display | 700 | 40 | 46 | -0.6 | 1.1 |
| heroAmount | 600, tabular | 38 | 46 | -0.5 | 1.15 |
| screenTitle | 700 | 24 | 32 | -0.3 | 1.2 |
| sheetTitle | 600 | 20 | 28 | -0.1 | 1.25 |
| title | 600 | 18 | 25 | 0 | 1.3 |
| subtitle | 600 | 17 | 24 | 0 | 1.3 |
| bodyLarge | 400 | 17 | 24 | 0 | 1.3 |
| body | 400 | 15 | 22 | 0 | 1.35 |
| bodyMedium / listItem | 500 | 15 | 22 | 0 | 1.35 |
| bodyStrong | 600 | 15 | 22 | 0 | 1.35 |
| label | 600, normal case | 13 | 18 | 0.1 | 1.3 |
| caption | 400 | 13 | 18 | 0 | 1.3 |
| meta | 500 | 12 | 17 | 0 | 1.25 |
| stamp (badges) | 600 | 12 | 16 | 0.2 | 1.15 |
| tabLabel | 600 | 12 | 16 | 0.1 | 1.15 |
| button | 600 | 16 | 22 | 0 | 1.25 |
| input | 400 | 16 | 22 | 0 | 1.3 |
| numericSmall | 500, tabular | 13 | 18 | 0 | 1.3 |
| numeric | 500, tabular | 16 | 22 | 0 | 1.3 |
| numericMedium | 600, tabular | 20 | 26 | -0.2 | 1.2 |
| numericLarge | 600, tabular | 26 | 32 | -0.4 | 1.15 |
| currencyPrefix | 500, tabular | inherits | inherits | 0 | 1.2 |

Rules: nothing below 12; 11 and 10 are banned. Body is 15. Money always uses a numeric role or heroAmount (tabular + lining numerals) and always carries a sign and arrow (down arrow and "+" comes to you in moneyIn, up arrow and "-" you pay in moneyOut). Labels are sentence case. Amounts are at least one step larger than their surrounding label. Urdu script uses the urdu family with roomier line height; Roman Urdu and Urdu text must wrap, never truncate.

## Large font scale (1.3x)

Apply `maxFontSizeMultiplier={maxFontScale[role]}` (or `typeRole(role)`) on Text/TextInput. Body text scales up to 1.35 (readability first, wraps freely, use `numberOfLines` only on single-line list titles and give rows `minHeight` not fixed `height`). Fixed-chrome roles (tabLabel, stamp, heroAmount, display, numericLarge) cap at 1.1-1.15 so the tab bar, badges and the hero keep their geometry. Buttons cap at 1.25; use `minHeight` 48 with padding, not fixed heights. Long Roman Urdu words: allow wrapping, use `adjustsFontSizeToFit` with `minimumFontScale 0.85` only for amounts.

## Old hard-coded value to role (for sweepers)

| Old fontSize | New role | Notes |
|---|---|---|
| 8-11 | meta (12) | never smaller than 12; badges use stamp |
| 12 | meta or tabLabel / stamp | timestamps, tab labels, badges |
| 13 | caption (secondary text), label (field labels) or numericSmall | |
| 14 | body (15) | collapse up; if the text is clearly secondary use caption |
| 15 | body / bodyMedium / listItem (by weight) | |
| 16 | button (buttons), input (TextInput), numeric (amounts in rows) | otherwise body |
| 17 | subtitle (semibold) or bodyLarge (regular) | |
| 18-19 | title | |
| 20-22 | sheetTitle (20) or numericMedium (amounts) | |
| 23-26 | screenTitle (24) or numericLarge (amounts) | |
| 28-38 | heroAmount (38) if an amount, else display | |
| 40+ | display (40) | |

If a Text already spreads `textStyles.*`, delete its local fontSize/lineHeight/fontFamily override. Weight overrides go through `fontFor` / the role, not a new size.

## Sweeper workload

Hard-coded `fontSize:` values are ratcheted by UI contract 2b and hard-coded `fontFamily` strings by contract 9a (`npx jest src/__tests__/uiContract`). Also check `fontSize=` JSX props and inline `style={{ fontSize }}`.
