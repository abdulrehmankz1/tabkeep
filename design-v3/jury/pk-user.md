# Jury verdict: Pakistani shopkeeper / daily-wage user (pk-user)

## 1. Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build | Total |
|---|---|---|---|---|---|---|---|
| A | 7 | 4 | 6 | 7 | 7 | 8 | 39 |
| B | 6 | 8 | 4 | 6 | 8 | 6 | 38 |
| C | 9 | 7 | 10 | 8 | 7 | 8 | 49 |

A: Home leads with "Spent in December Rs 48,250"; who owes whom is two small cards below the fold of the hero (01-home). It is the reference copied: round buttons, pill keypad, lime FAB. Looks like every fintech app. Person page has 5 tiny round icon actions with 12px labels (04). Buildable, familiar.
B: Beautiful but a shopkeeper in sunlight gets thin grey 12px meta text and no cards (01-home). Hairline rows have no avatars or icons, so scanning is slow. Nav pill has Home/People/Reports as small text, Account is gone. Add expense (02) leaves a big empty gap above the keypad, the keypad has no key shapes, and the category chip row clips ("Shop"). Red amount while typing is wrong: a typed number should not look like an error.
C: Home (01) answers "kaun kitna dega" in two seconds: green "You will get Rs 84,500" and red "You will give Rs 12,300" with arrows and words. WhatsApp round button sits on each debtor row. Add expense (02) shows amount, 6 category tiles, date, keypad and "Save Rs 1,250 - Food" on one screen: 2 taps. Person (04): the balance sentence, then one big lime "Remind on WhatsApp", then I gave / I got as equal wide buttons. This is how a dukaan owner thinks.

## 2. Debate
For A: familiar to the owner's reference, hero card is polished, quick actions Add/Scan/Gave/Got are good. Rebuttal: the hero says spending, but my daily question is who owes me. Gave/Got are tiny circles on a grey card, and the 4-tab nav is the same as C anyway.
For B: the single huge numeral is the clearest statement, and the running balance in Khata (04) is real accounting value. Rebuttal: with no cards and no icons it looks like a magazine, not a khata. Hard to tap in bright light. Floating pill loses Account. Take only the running balance idea.
For C: (self-check) it is busier, and the green/red tinted boxes are a bit "dashboard". Still the only one built around my tasks.

## 3. Vote: C as base
Borrow:
- Home: keep C. Add A's spent-this-month as ONE quiet line under the two balance boxes ("Is mahine kharch Rs 48,250"), not a card. Keep the Synced chip.
- Add expense: keep C. Take A's preset amount chips (Rs 100 / 500 / 1,000) above the keypad only if the tiles still fit. Keep the 00 key. Remove the camera Scan from here, put it in the + sheet.
- People: keep C (grouped, subtotals, WhatsApp on rows). Add A's coloured initials avatars and an "All / Owe you / You owe / Settled" filter with counts.
- Person detail: keep C. Add B's running balance ("Owes Rs 5,000") under each entry. Add A's Settle and Share as outline buttons near the end. Make Share statement / Live link text ink, not red.
- Reports: use C's layout, but A's month pill and A's Udhaar summary (Given / Received back / Outstanding). Use B's 30-day bar strip only if the bars can be tapped. Every bar keeps its Rs number.
- Sign-in: C's left-aligned layout with its "Hisaab saaf, rishta saaf." line, plus A's ink top panel only if it keeps the form above the keyboard. Prefer C (no panel) for 2-second load.
- Nav: C's 4 labelled tabs plus centre lime Add. Reject B's pill. People should be tab 2 and may be the opening tab for udhaar-heavy users.

## 4. Colour, font, shape verdict
- Colours: keep canvas #F4F4EF-ish, ink #0E1110-ish, one lime #D4F55F-ish (ink text on it is 14:1+). Change one thing: money text. Use green #0F6B3C (7:1 on white, strong in sun) and red #B3261E (6.5:1), NOT lighter tints. Tinted card fills (C home boxes) must keep a 1.5px coloured border as drawn. Grey meta text (#6B6B66 and lighter) must go to at least #55554F (7:1) for sunlight. Dark mode: keep #5FD59C / #FF8C84.
- Font: Inter only is fine for English digits. Add one Urdu-safe option: keep Inter, and add Noto Nastaliq Urdu (@expo-google-fonts/noto-nastaliq-urdu) only when the app language is Urdu; no display face needed. Use weight 700 for amounts, tabular figures, min 13px for meta.
- Icons: outlined 1.75px, rounded caps (as C, A). Avoid thin 1px.
- Radius: 16 for cards and tiles, 14 for keys, full pill only for primary buttons and chips. A's radius 24 plus pill keys looks like a template.
- Remove to avoid the AI look: round-pill keypad keys (use rectangular 14r keys), "Spent in" hero cards on Home, stacked colour-bar legends with 4 dots, floating lime FAB with drop shadow (flat, ring of canvas colour instead), generic "Assalam o Alaikum, Name" greeting block taking 2 lines, the "Roz ka hisaab" slogan panel, perfect round numbers in sample data, green/red tinted double boxes with chevrons repeated on every screen.

## 5. Flags
- C home: bottom half is empty under Quick add (01), whereas a user with 40 debtors needs a longer list: show 5 rows then "All people".
- C person: "I got" is outline with red text while a green arrow means money in. Colour mismatch. Make text ink, arrow green. "+ Rs 57,000" with a space after the plus reads oddly.
- C add-expense: Save text 15px on a 52dp button ok. Category tiles show only 6 and no way to add: needs "Other" to open a picker, with custom Fuel/Groceries.
- C: sign shows "Given" in red with minus while the balance is green plus: add one legend line to avoid confusion.
- A: "Gave/Got" circle labels are 12px, circles are 56 (ok), but grey-on-grey icon circles have weak contrast in sun. Scan on Home is invented prominence.
- A People: the filter chip "Settled" and the search icon are fine, but the receive/pay bar has no labels on segments.
- B: clipped "Shop" chip, running-balance 11px text, nav targets about 40px tall, Account missing, invented Week segment and "8% less than March" delta.
- Invented in all: "Synced" chip wording, tagline copy, Quick add chips, preset amount chips, They owe/I owe filters, Share inside Person: owner to confirm.
- Mock status bars differ (5G/86% in C): cosmetic only.
