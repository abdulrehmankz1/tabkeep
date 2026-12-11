# Jury verdict: Mid-level UI designer (buildability, consistency, component count)

## Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build |
|---|---|---|---|---|---|---|
| A | 7 | 4 | 7 | 6 | 7 | 7 |
| B | 8 | 8 | 5 | 8 | 8 | 5 |
| C | 8 | 6 | 9 | 7 | 7 | 8 |

### A
- Layout 7: Home (01) has one clear hero card, but hero + 4 round actions + 2 balance cards + Recent is a stack of 3 cards. Reads as the reference with the labels swapped.
- Distinct 4: 01 and 04 are close to the ref (centred amount, round actions, pill keypad). Reads as a template.
- Usability 7: 04 gives 5 equal round icons (Gave/Got/Settle/Remind/Share). Settle and Remind are not primary. Good: Home shows udhaar totals.
- Colour 6: 01 category bar is blue/brown/teal/grey, so four hues inside lime+ink. The pink and green avatar tints on 04/03 add more.
- Type 7: tabular 48px amount works. "Rs" is small and grey, which is fine.
- Build 7: mostly known parts (card, chip, round button). Needs new bar, preset chips and pill keypad.

### B
- Layout 8: 01 has one 56px numeral and hairlines. Strongest hierarchy of the three.
- Distinct 8: floating ink pill with a changing lime action, plus underline segments. Clearly not a template.
- Usability 5: Account is removed from the nav (not mocked). The nav action changes per screen. 04 hides the shop-owner jobs (reminder) behind small text pills. Mixed touch targets: 04 pills ~36px high, 02 keypad has no key boxes.
- Colour 8: restrained. Red amount on 02 is bold but is a loud spend colour.
- Type 8: huge numerals with small labels. Row meta in 11-12px grey is tight.
- Build 5: a new nav pill, text-only keypad, running-balance rows, bar-strip chart. Every piece is custom. Most new components of the three.

### C
- Layout 8: 01 leads with who-owes-whom (two tinted cards), then rows with WhatsApp, then Quick add. Search on top costs vertical space.
- Distinct 6: the green and red tinted cards and the WhatsApp circle give a real product identity. Bare cards and round pills still look generic.
- Usability 9: 02 puts category, date, note, keypad and Save on one screen, and Save reads "Save Rs 1,250 - Food". 04 has one primary action (Remind), then I gave/I got equal buttons, and 52-60dp targets.
- Colour 7: tinted cards on 01 and 04 carry meaning with words, not colour alone. Red text on neutral actions (Share statement, Live link, I got on 04) is wrong.
- Type 7: 40px signed amount on 04 is good. Home total is only 32px, so less drama than B.
- Build 8: reuses cards, list rows, chips, one tab bar, one primary button. Fewest new components.

## Debate
- For A: it is closest to the owner's reference, so lowest rejection risk. Rebuttal: the owner rejected a reskin. A's layout is the ref's, so the AI-template feel stays. Its hero also hides udhaar, the app's real job.
- For B: the most distinctive, with the best type hierarchy. Rebuttal: hairline-only rows have no tap affordance, Account is orphaned, and the nav pill changes meaning per screen. That is risky for low-literacy shopkeepers and costs about 6 bespoke components.
- For C: the best task fit. Rebuttal to myself: it is the plainest and risks looking generic. That is fixable with B's type scale and a few A details.

## Vote: C as base.
Borrow per screen:
- Home: C structure. From B: the 56px hero numeral and the "Rs/day, vs last month" line as a one-line spend strip under the cards, so spend is not lost. Drop the search bar or make it an icon.
- Add expense: C as is (one screen, confirm-read Save label). From A: preset amount chips (Rs 100/250/500). Keep B's idea of tinting the amount only if the colour stays ink.
- People: C segments, grouped sections with subtotals and the WhatsApp circle on owed rows. From B: underline segments instead of the pill track. From A: the receive/pay proportion bar in the summary, if the owner wants it.
- Person detail: C (Remind primary, I gave/I got equal). From B: month-grouped ledger with a running balance on each entry. From A: Settle as a third small action.
- Reports: B's hero numeral and 30-bar daily strip, with the Spending/Udhaar segment. C's category bars with Rs and %. A's Udhaar block (Given, Received back, Outstanding).
- Sign-in: B's left-aligned editorial form with a bottom-pinned lime button. C's 52dp fields with a visible eye icon (B's "Show" text is fine too). Skip A's ink panel (extra component).
- Bottom nav: C's 4 tabs plus the centre lime Add. B's pill is too custom and drops Account.

## Colour verdict
Keep canvas #F5F5F0 (approx), ink #0E1110, one lime #D2F55F fill with ink text. Changes:
- Replace the red used as text for neutral actions (Share statement, Live link, I got) with ink. Red/green only for money.
- Money text: green #12683D-ish and red #B3261E-ish pass 4.5:1 on the canvas. Keep them, and keep the dark variants #5FD59C / #FF8C84 on #0E1110 (about 9:1+).
- Limit category bar hues to 4 desaturated ones (the blue, brown and teal in A/C are fine). No new hues for avatars: use neutral grey avatars (C), not pink and green tints.
- Lime stays fill-only. A uses lime text for "View all" in dark; avoid it (lime on canvas fails) unless dark only.

## Font
Inter only. One display face adds a font load and a second set of metrics for little gain. If the owner insists, use `@expo-google-fonts/space-grotesk` for numerals only (do not take this unless asked). Raise numeral weight (600-700) and size contrast, tabular-nums on, instead.

## Icon, radius, removals
- Icons: one outline set, 1.75px stroke, 24px (as in the mockups). Do not mix filled and outline.
- Radius: 16 for cards, 12 for chips and inputs, full pill for buttons only. A's 24 on every card looks template-like.
- Remove: the "Synced" chip's green dot-pill look (use plain text or icon), the grey round-icon circles on every row, shadowed FAB glow (C), tinted avatar circles, double cards stacked on Home, redundant "Expense" label under every amount (A).

## Flags
- A 01/04: amounts ending in "Expense" repeat on every row. "Viewing" tag is tiny (11px).
- A 04: Live share is hidden inside Share (a feature move, needs owner confirm).
- B 04: the bottom pill covers the last ledger row (Bike repair is cut off), so it needs bottom padding. B 02 category chip row clips "Shop" at the edge (fine as a scroll hint, but must be real). B 03: row meta 11px grey.
- B 02: the amount is red, so a user may read it as an error.
- C 02: no preset chips and no note emphasis. The "00" key is new. The "Fuel" category is custom, not built in, per its own note.
- C 01: spending vanishes from Home (only the "Today Rs 2,450" link). Owner may object.
- C 04: "I got" is red-text with a green arrow, which contradicts the sign colours. "Live link" and "Share statement" are red text.
- All: invented copy ("Hisaab saaf, rishta saaf", "Quick add", "Synced", "Viewing") needs owner sign-off. Account and empty states are not drawn.
