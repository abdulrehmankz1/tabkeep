# Creative Director verdict (distinctiveness and brand identity)

Viewed: ref.jpg, all three contact sheets and RATIONALEs, plus home, add-expense and person-detail PNGs for A, B and C.

## 1. Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build |
|---|---|---|---|---|---|---|
| A | 7 | 4 | 7 | 6 | 6 | 8 |
| B | 8 | 9 | 5 | 8 | 9 | 6 |
| C | 8 | 7 | 9 | 7 | 7 | 8 |

A
- Layout 7: the Home hero card (amount, category bar, 4 round actions) has a clear focal point. The udhaar cards below it feel like an afterthought.
- Distinct 4: it is a near-clone of ref.jpg (round action row, lime pill, white rounded cards). Swap "Rs" for "$" and it is any fintech template. Person-detail's 5-circle row is the ref's Send/Request/Exchange row.
- Usability 7: Gave/Got on Home needs a person picker, so it is not really one tap. Add-expense has preset amount chips, which is a good idea.
- Colour 6: the Home category bar uses blue/amber/teal/grey, which is off-brand next to ink + lime.
- Type 6: Inter at one weight pattern, no voice. Legend text is 12px.
- Build 8: the existing components map directly.

B
- Layout 8: one 56px numeral per screen (Home "Rs 42,300", Person "Rs 5,000") gives instant hierarchy with no cards.
- Distinct 9: the floating ink pill with a lime action that changes meaning (+ Expense / + Person / You gave), hairline ledgers, a running-balance column and the 30-bar daily strip with an inked peak day. None of it looks templated.
- Usability 5:
  - Account has no entry point.
  - Today/Week/Month and All/Owe you tabs are text-only, about 30px tall.
  - The pill overlaps the last row (Home "TUE 7 APR", Person "Bike repair" clipped).
  - Sign-in password shows only "Show".
- Colour 8: the best restraint. Lime appears once, and it is the action.
- Type 9: scale contrast, tabular figures and small caps day headers do all the work.
- Build 6: custom floating nav, a new bar chart and a running-balance computation.

C
- Layout 8: Home leads with "You will get Rs 84,500 / You will give Rs 12,300", a real insight for a shopkeeper. The Person page has one clear primary action.
- Distinct 7: the WhatsApp reminder on every owed row is a Pakistan-specific point of view. The tinted green/red cards and outline buttons are still stock UI.
- Usability 9: Add-expense shows category tiles, time, note, keypad and a "Save Rs 1,250 · Food" button on one screen, so it takes two taps. Touch targets are big.
- Colour 7: the tinted green/red cards are loud. Red text on the Person "Share statement" and "Live link" buttons and on "I got" misuses the red/green money semantics.
- Type 7: solid, but it has fewer big-numeral moments than B.
- Build 8: standard tab bar and cards.

## 2. Debate
- For A: it is the safest to build and matches the owner's reference. Rebuttal: the owner rejected "changed colours and fonts" because it felt generic, and a faithful ref clone is generic by definition. It also drops the udhaar-first reality of the app.
- For B: the strongest identity, and the money-as-sentence approach ("Bilal owes you") reads in words. Rebuttal: the identity comes at the cost of the daily tasks (no Account, tiny tabs, clipped rows). A bold mood is not worth a lost tab.
- For C: it is the only one designed around what Pakistani users actually do (chase udhaar, remind on WhatsApp). Rebuttal: it drifts toward utility-template. The coloured cards, outline buttons and rounded-box keypad lack B's typographic confidence. That is fixable by borrowing from B.

## 3. VOTE: C as base, with B's typography and surfaces layered on
Borrow list:
- Home: C structure (search, who-owes-whom pair, "Who owes you" with WhatsApp, Quick add). Replace the tinted cards with B's numeral treatment: two big numerals on the canvas separated by a hairline, no fill. Add one line "Spent in December Rs 48,250" from A/B so spending is not lost.
- Add expense: C screen (tiles, "Save Rs 1,250 · Food"). From A: preset amount chips (Rs 100/250/500). From B: the plain keypad without boxed keys, and the big amount numeral.
- People: C segments and sections. From B: the "owes you / you owe" word label and the hairline rows. From A: the proportion bar in the summary and "Settled" filter.
- Person detail: C order (balance sentence, Remind on WhatsApp, I gave / I got). From B: the 56px numeral with no card, and the Khata ledger with month headers and running balance. From A: the Gave/Got total chips. Put Share statement and Live link in an overflow or secondary row in ink, not red.
- Reports: B (hero numeral, daily bar strip with inked peak day, one-line stats). Add C's Udhaar block. Keep the A-style category icons out.
- Sign-in: B's left-aligned editorial layout plus C's tagline "Hisaab saaf, rishta saaf." and lock/eye icons. Use A's ink brand panel only for onboarding, not sign-in.
- Bottom nav: C's 4 tabs + centre lime Add (keeps Account reachable). Take B's idea that the lime action changes meaning: on People the centre button becomes "+ Person" and on Person it becomes "I gave".

## 4. Colour, font, shape
- Colour: keep neutral canvas + ink + one lime. Lime #D2F55F-ish stays fill-only with ink text (about 15:1).
- Tweaks:
  - Drop the tinted green/red card fills.
  - Money text: green #14663B on #F4F4EF is about 6.4:1, red #B3261E about 6:1. Keep them.
  - Dark: #5FD59C and #FF8C84 on #0E100F stay above 8:1.
  - Category bars: use ink-tone ramp (ink, #4B5563, #9CA3AF) plus one blue #2F5D8C, not a rainbow.
- Font: Inter is fine for body. Add one display face for numerals and headings only: `@expo-google-fonts/bricolage-grotesque` (700 for the big amounts, "Hisaab saaf" lines and screen titles). Keep Inter for everything under 20px. It gives the app a voice that Inter alone cannot. Use Inter tabular figures for list amounts.
- Icons: 1.75px outline, rounded caps, one family. Remove icons from rows (B). Keep them only in nav, tiles and the keypad actions.
- Radius: 12 for controls and tiles, 16 for sheets and groups, full pill only for the nav and the lime CTA. Drop the 24px cards and the round keypad keys.
- Remove for the AI-template feel: tinted summary cards, a card around everything, round-circle action rows (A), six-colour category bars, centre-aligned hero blocks, "Synced" chip styled as a pill on every screen (make it a dot on the avatar), duplicated Add (A Home), taglines used as filler, outline buttons in red.

## 5. Flags
- B: nav pill hides the last row (Home, Person "Bike repair" is cut off). Amount typed in red looks like an error state. Account is unreachable. Tab targets under 44px.
- C: red text for non-money actions ("Share statement", "Live link", "I got") breaks the green/red = money rule. The "I got" button is outlined and looks disabled next to the filled "I gave". The status bar shows "5G 86%" as a mock detail only.
- A: the "Gave/Got" circles on Home need a person-picker step that is not shown. The legend is 12px with low-contrast grey.
- All: Fuel, Groceries and Transport chips are not built-in categories (C says so itself). Tagline copy, "Synced" wording, "Quick add", the proportion bar and amount presets are invented UI and need owner sign-off. The A person page assumes live share moves inside Share. B's Udhaar report tab is not mocked. Check Roman Urdu line breaks at large text sizes.
