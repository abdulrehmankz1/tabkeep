# Jury verdict: Senior UX designer/researcher

Viewed: reference, contact sheets, RATIONALE x3, and home / add-expense / person-detail PNGs of A, B, C.

## 1. Scores (1-10)
| Criterion | A fintech | B editorial | C ledger |
|---|---|---|---|
| Layout/hierarchy | 7 | 8 | 8 |
| Brand distinctiveness | 4 | 8 | 6 |
| Usability, real tasks | 6 | 5 | 9 |
| Colour use | 7 | 8 | 7 |
| Typography | 6 | 9 | 7 |
| Buildability | 8 | 5 | 8 |

A
- Layout 7: Home has one hero card, but it packs total, bar, 4 round actions and 2 udhaar cards (01-home), so the eye has no single answer. Distinct 4: it is the reference re-skinned (round actions, centre FAB, ring-of-grey chips), which is the "generic fintech" look.
- Usability 6: 5 identical grey circles on person detail (04) with 12px labels, "Gave/Got/Settle/Remind/Share", all equal weight. Remind is a small icon among five, and Settle is a bare tick. Add expense (02) is solid but the preset chips (Rs 100/250...) are invented clutter.
- Colour 7: ink as primary fill, lime only on the FAB (R1 held). Typography 6: Inter everywhere, nothing stands out. Build 8: closest to existing components.

B
- Layout 8 / Type 9: the 56px numeral and hairline day groups (01-home) is the only direction that looks designed. Distinct 8.
- Usability 5: Home has no udhaar at all. Remind is one text pill, never on a row. Account is removed from the nav and not drawn. Search is gone. The floating pill covers the last list row (01, 04: "Bike repair" amount is clipped under the bar). On 04 the bar is "You got" (ink) and "You gave" (lime), so the two equal actions get unequal weight.
- Build 5: floating pill, running balance, 30-bar strip and a lime action that changes meaning per tab are all custom work. The main risk is the contextual action (a user cannot predict it).

C
- Usability 9: 02-add-expense puts amount, six category tiles, date, note, keypad and "Save Rs 1,250 - Food" on one screen, so it is 2 taps from Home Quick-add. 04: "Areesh owes you Rs 57,000", then one huge "Remind on WhatsApp", then equal I gave / I got. Remind is 1 tap from the Home row (WhatsApp button, 52dp).
- Distinct 6: the two tinted green/red tiles, bordered cards and outlined buttons look like a normal utility app, but the who-owes-whom framing is a product idea, not a skin. Colour 7: tint + arrow + words, not colour alone. Type 7: sound but flat. Build 8: plain lists, cards, and chips on existing data.

## 2. Debate
- Case for A: the owner gave a reference, so A is the safest match and the 5-action row puts every udhaar verb in one place. Rebuttal: five equal circles is the opposite of a priority. For a shopkeeper the verb order is Remind, then Gave/Got, then the rest. Equal weight costs a read and a decision on every visit.
- Case for B: it is the only direction that escapes the AI look, and one number per screen is the clearest information design. Rebuttal: it hides tasks (no udhaar on Home, no per-row remind, no account, no search) and the nav pill hides content. It trades job-to-be-done for style. Good for Reports and the Home spend headline only.
- Case for C: fastest tasks and Home matches why people open the app. Rebuttal to myself: Home drops daily spend entirely, the tinted card pair is heavy, and the look is least memorable. Fixable with B's type and A's slim spend line.

## 3. Vote: base = C (ledger utility), with B's typography/ledger rules and a slim A spend strip
Borrow list, per screen
- Home: C layout. Add a one-line "Spent in December Rs 48,250 - Today Rs 1,850" row (A's stacked category bar optional) between search and balances. Use B's 56px numeral treatment for You will get/give. Quick-add chips stay.
- Add expense: C as is (one screen, Save shows amount + category). Keep A's date chip; skip preset amount chips. Make the note field part of the same chip row.
- People: C (segments, grouped sections with subtotals, WhatsApp only on owed-you rows). Borrow B's right-aligned "owes you / you owe" word under the amount (C already does).
- Person detail: C order. Borrow B's running balance line under every entry, B's month grouping, and A's Gave/Got total chips. Move Share statement / Live link into one "Share" button (A's idea) to cut button count. Settle up becomes a proper 48dp button, not a link.
- Reports: B (hero total, 30-bar daily strip, per day / biggest / entries, one-hue hairline bars) plus C's Udhaar Given / Received back block. Drop the 3-tab segment.
- Sign-in: A's ink panel with C's line "Hisaab saaf, rishta saaf." (the only memorable brand moment in the set), C's 52dp fields.
- Bottom nav: C (4 labelled tabs + centre lime Add). Centre Add must open a 3-way sheet: Expense / I gave / I got, otherwise recording udhaar is 4+ taps (People, person, I gave, amount).

## 4. Colour, font, shape
- Colours: keep canvas #F4F5F1, ink #0E1210, lime #CFF560 (fill only), moneyIn #136C3A, moneyOut #B3261E. No hex change needed. Tints must stay light: in #E3F1E8, out #FBE5E3 (text on them is about 5.5:1 and 6:1). Reports bars: use one hue (B) or at most 3 muted ones; the blue/brown/grey/purple set in C reads as default chart colours.
- Font: Inter for UI, but Inter as sole face is the most AI-looking choice. Add ONE display face for hero numerals and screen titles only: @expo-google-fonts/bricolage-grotesque (SemiBold). Check its digits are tabular and Rs aligns before shipping; fallback is Inter 700 with tight tracking.
- Icons: 1.75px outline, rounded caps, one set, 22-24px. Radius: cards 16, buttons/chips/keypad pill, inputs 14; do not mix 24 cards with 12 inputs.
- Remove: grey circle icon avatars on every row, the tinted green/red card pair as a permanent hero (keep tint on the person balance only), lime FAB drop-shadow glow, greeting "Assalam o Alaikum, Name" as the largest Home title, filled grey circles for all actions, 5-action rows, bordered cards inside cards, decorative status chips, three-tab segments in Reports.

## 5. Flags
- C 04: "I got" and Share statement/Live link use red text/icon. Red means money out or danger; "I got" is money in (should be green or ink). Fix.
- C 04: "Settle up" is a small underlined link, under 48dp. Home: Areesh owes Rs 42,000, person page says Rs 57,000 (data mismatch in mockups).
- B 01/04: the floating pill clips list rows; B 02 colours the amount red before saving; B 04 You got/You gave unequal weight. B nav labels 12px on dark with no label for Account.
- A 01-home: 12px labels under the round actions, thin 400 grey secondary text. "Gave/Got" wording is ambiguous; use "I gave / I got" (C) or Roman Urdu equivalents.
- Invented: A preset amount chips, A/C filter chips, C Quick add chips and tagline, C "Today Rs 2,450" link. Each needs an owner decision. A's Remind/Share/Settle row implies live share moved into Share (confirm).
- No error, empty or offline states drawn in any set. Needed: no people yet, no expenses today, WhatsApp not installed, sign-in error, sync failed.
