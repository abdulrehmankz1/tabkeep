# Jury verdict: Senior graphic/brand designer

Viewed: ref.jpg, contact.png and RATIONALE.md of A/B/C, plus home, add-expense and person-detail PNGs of each.

## Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build | 
|---|---|---|---|---|---|---|
| A | 7 | 4 | 7 | 7 | 7 | 8 |
| B | 8 | 8 | 5 | 6 | 8 | 6 |
| C | 8 | 7 | 9 | 7 | 7 | 8 |

### A (reference-faithful fintech)
- Layout 7: Home hero card with centred Rs 48,250, category bar, 4 round actions is a clear focal point, but it is the reference's template re-skinned.
- Distinct 4: round action row + centre FAB + pill keypad + "Enter amount" preset chips are near copies of ref.jpg. The first thing a friend would say is "that is the template".
- Usability 7: Person detail has 5 round actions (Gave/Got/Settle/Remind/Share); five 56px circles with 12px labels is equal-weight, so no primary action. Add-expense is good.
- Colour 7: lime appears once. The Home category bar adds blue/brown/teal/grey, so 4 extra hues in the hero.
- Type 7: centred amounts are standard fintech; small "Expense" captions on every row are redundant.
- Build 8: closest to the current app.
### B (editorial)
- Layout 8: Home (one 56px numeral, hairline day groups, underline Today/Week/Month) has the strongest hierarchy and the least chrome.
- Distinct 8: it is the only one that does not look like a fintech template. The floating ink pill with a lime "+ Expense" is ownable.
- Usability 5: Add-expense has a big dead gap between Note/When and the keypad, and the amount is RED before saving (reads as an error). Person-detail running balance ("Owes Rs 7,000" under each entry) is clever but the rows are dense. Account is lost from the nav. No WhatsApp reminder on rows. Text-only nav and tiny 12px labels on a sunlit phone are risky.
- Colour 6: calmest, but blue hairline bars add a hue and the red amount is wrong semantics.
- Type 8: best scale contrast, tabular figures, proper "Rs" small + numeral big.
- Build 6: floating pill that changes action per screen, no account tab, and a 30-bar chart are all new work.
### C (practical ledger)
- Layout 8: Home "You will get / You will give" then who-owes-you rows gives the real task first. A bit cardy (two tinted tiles plus a grouped list) and the lower third of Home is empty.
- Distinct 7: the WhatsApp round buttons and the sentence-led balance are product-specific; tinted green/red tiles are slightly generic.
- Usability 9: Add-expense shows category tiles, keypad and "Save Rs 1,250 - Food" on one screen. Person-detail has one primary action (lime Remind) then big I gave / I got.
- Colour 7: tinted green/red tiles carry a lot of colour; lime appears twice on Person detail (Remind plus none else, OK) but the green hero card and lime button sit adjacent and compete.
- Type 7: solid, but "+ Rs 57,000" with spaced plus looks stiff, many bold weights.
- Build 8: standard tab bar, existing data.

## Debate
- For A: lowest risk, matches the owner's reference, familiar to users. Rebuttal: the owner asked for something that does not look AI/template; A is the template. Round action rows are replaceable by C's rows.
- For B: only direction with a point of view, the best type. Rebuttal: it removes what a Pakistani shopkeeper uses (reminder, account tab, tap targets) and the red input amount and empty keypad gap are bugs. Use its type, not its structure.
- For C: best for the real job. Rebuttal I accept in part: it is the most usable, but it is the least beautiful, so it needs B's type and restraint.

## Vote: C as base, with B's typography and nav discipline.

## Borrow list
- Home: C structure; B's big single numeral for today's spend line ("Rs 1,850 today") and B's day-group headers with day totals in Recent. Drop C's tinted tiles for outlined tiles with arrow plus words.
- Add expense: C's one-screen layout and Save label; B's 64px amount (ink, not red) and flat digit keypad without key boxes, or keep pills at lower contrast.
- People: C grouped sections with subtotals; B's right-aligned "owes you / you owe" word label; A's Owe you / You owe filter count chips.
- Person detail: C (one primary action); A's Gave/Got totals chips; B's running balance per entry (optional, month-grouped). Keep Settle up as text link.
- Reports: B's month total plus daily bars strip with peak inked; A's category rows with icon, Rs and percent; udhaar block from C/A.
- Sign-in: A's ink brand panel is the strongest identity moment; C's "Hisaab saaf, rishta saaf." line and 52dp fields. Drop B's blank page.
- Bottom nav: C's 4 labelled tabs + raised lime Add (A and C identical). Do not adopt B's pill (hides Account).

## Verdicts
- Colour: keep neutral canvas + ink + one lime. Changes: (1) category/chart hues limited to ink ramp + 1 blue (#2F5D8C) + moneyIn/Out, remove brown/purple/teal; (2) never colour the entry amount red; (3) lime #CFF560 stays (ink on it is ~15:1); tinted tile fills only at 8% opacity of moneyIn/Out with 1px border; no hex swaps needed.
- Font: Inter only. Tabular numerals; weights 400/500/600/700 only; no second display face (distinctiveness comes from scale, not family).
- Icons: 1.75px outline, rounded joins, 20/24px, no filled or duotone, none in B-style list rows.
- Radius: 24 cards/sheets, pill buttons and chips, 16 inputs; stop mixing 12/16/20.
- Remove for AI feel: centred hero card with a 4-circle action row, preset amount chips, tinted gradient-like tiles, "Enter amount" helper text, multi-colour category bars, identical row captions ("Expense"), emoji/stock illustration, shadows on non-floating things.

## Risks and errors in the mockups
- C Person: "I got" and "Share statement"/"Live link" use red text; red means money out. Make them ink.
- B Add: red pre-save amount, 150px dead gap; B Person: floating bar covers last row ("Bike repair" amount clipped).
- B Home: bottom list row clipped under the pill (intended scroll, but no fade).
- A Person: 12px labels under 56px circles, Settle/Remind/Share ambiguous without text; "Viewing" tag crowds the phone line.
- A Home sync chip and C status bar fake ("5G 86%") are fine, but tagline and Quick add chips, preset chips, They owe/I owe, filters are NEW features, not existing.
- Dark mode in all three is correct; C dark tiles are low in contrast at the green border.
- Fuel is a custom category, not a built-in; do not hard-code it in the quick row.
