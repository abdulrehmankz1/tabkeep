# Jury verdict: Junior UI designer (fresh eyes)

## First impressions
- A: instantly reads as "a fintech app", because it is the reference with the nouns swapped. Safe, but I have seen this screen 100 times.
- B: the only one I would screenshot. One huge number, then quiet. Feels like a magazine, but a money app for a shopkeeper needs more than a number.
- C: first thing I notice is two coloured boxes (green / red) and WhatsApp buttons. It is clear within one second. Less pretty, most useful.

## Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build |
|---|---|---|---|---|---|---|
| A | 7 | 4 | 7 | 7 | 7 | 8 |
| B | 8 | 9 | 5 | 7 | 8 | 6 |
| C | 8 | 6 | 9 | 6 | 7 | 8 |

- A layout 7: Home hero card holds amount, category bar and 4 round actions, so one focal point. Distinct 4: round actions + lime centre FAB + pill keypad match ref.jpg almost 1:1. Usability 7: Person detail 5 identical grey circles (Settle, Remind, Share look the same, 02/04 screens) are labelled but not ranked.
- B layout 8: 01-home numeral then underline segments then day-grouped list is very clean. Distinct 9: floating ink pill nav and no row icons are unlike the ref. Usability 5: Add expense (02) has a big empty gap and a bare keypad with no key shapes; Account tab has no home; the nav pill covers the last row on Home and Person detail (Bike repair amount is clipped under "You got / You gave").
- C layout 8: Home tells "who owes me" in the first third. Usability 9: Add expense (02) puts category tiles, date, note, keypad and "Save Rs 1,250 - Food" on one screen; WhatsApp button sits in each row. Colour 6: green and red tinted boxes plus red text on outline buttons gives more colours on screen than the others. Distinct 6: the grid of tiles and rounded boxes is still a standard kit, but the content is distinctive.
- Type: all Inter, so 7 each; B gets 8 only because 56-64px numerals are the type.

## Debate
- For A: it is proven, and the owner supplied that reference. Rebuttal: the owner asked for "not AI-looking"; copying the reference makes it look like a template. The 4-action hero is nice, but Gave/Got inside a spend card mixes expense and udhaar.
- For B: strongest identity, the number is the answer. Rebuttal: a new user in Pakistan with 11 people needs to message someone fast; B has text-only pills and no avatars or WhatsApp on rows. "Hide Account behind the header" is not mocked, so that is an invented hole.
- For C: strongest usability. Rebuttal: it is the most "utility", a bit plain; the green/red tint boxes on Home feel like an alert banner. Fix with borders and ink, not fills.

## Vote: C as base.
Borrow per screen:
- Home: C structure, but swap the tinted boxes for B-style big numerals on canvas with a hairline between get and give; keep A's today-spend line as one muted row.
- Add expense: C (one-screen, Save label showing "Rs 1,250 - Food"); take B's red amount numeral and A's preset amount chips (Rs 100 / 250 / 500) in place of the empty gap. Drop the "00" key.
- People: C grouped sections with subtotals and WhatsApp on owed rows; B's "owes you / you owe" word under the amount (already in C).
- Person detail: C (Remind primary, I gave / I got big); add B's running balance under each entry and A's Gave/Got totals chips. Use C for actions; do not use 5 equal circles.
- Reports: B (30-bar daily strip with peak inked, category hairline bars, Spending/Udhaar underline segment); A's Udhaar section (Given / Received back / Outstanding).
- Sign-in: C's left-aligned layout + A's ink panel? No, pick C with B's underline-free pill fields removed. Keep C tagline. Add "Show" text toggle from B (bigger than the eye icon).
- Bottom nav: C's 4 labelled tabs + centre lime Add. Reject B's pill as the main nav (Account has no home, covers content).

## Colours, font, shape
- Colours: keep canvas + ink + one lime. Change: C's green/red tint fills (Home) become white cards with 1px border and tinted text only. Money green stays about #167A3E (A/B/C use around #1B6B3A, ~6:1 on #F4F4EF); red about #B3261E (~6:1). Do not add blue/brown/purple category bars in Reports C (4 colours is "rainbow chart"); use ink tints plus numbers.
- Font: Inter only, but use weight and size as the hierarchy; if the owner insists on a second face, add @expo-google-fonts/space-grotesk for the big numerals only. I prefer no second face.
- Icons: 1.75px outline, rounded caps (Lucide style), no filled icon chips per row.
- Radius: 16 cards, 12 inputs, full pill only for buttons/chips. A's 24 and 28 radius feels bubbly.
- REMOVE: tinted pastel fills behind avatars/rows, shadow under FAB, grey circle buttons in a row, the fake "Synced" green dot chip on every screen (show only if pending), gradient-looking category bar on Home A, pill keypad keys (A/C) in favour of flat keys, taglines that add no value.

## Flags
- C Home vs Person: Areesh shows Rs 42,000 on Home/People but Rs 57,000 on Person detail. Data mismatch, fix before dev.
- C Person: "I got" and "Share statement"/"Live link" text in red; red means money out, so "I got" in red is wrong (money in is green).
- B Person detail 04: pill hides last entry, amount clipped (red "-Rs" cut at bottom). B "Shop" chip clipped (acceptable as scroll hint on chips, but not on Home).
- B inactive nav labels (grey on ink) look under 4.5:1; B small "owes you" 11px text is under the 12 minimum.
- A Person: 5 circles are 56px but labels are 12px grey; the "Viewing" tag is tiny and unclear.
- Invented features to confirm: A preset chips, A People filters, B Account relocated, C Quick add chips, "Synced" chip wording, taglines, "Live link" button.
- Roman-Urdu A tagline "Roz ka hisaab, udhaar ka khata" is fun but untested; C's tagline is nicer.
