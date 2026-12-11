# Jury verdict: Mid-level UX (navigation, discoverability, thumb reach, expense/udhaar consistency)

## Vote: base = C (practical ledger), with targeted borrows from A and B.

## Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build |
|---|---|---|---|---|---|---|
| A | 7 | 4 | 7 | 7 | 7 | 8 |
| B | 8 | 9 | 5 | 8 | 9 | 5 |
| C | 8 | 6 | 9 | 6 | 7 | 8 |

Reasons
- A layout 7: Home hero card holds spend bar + 4 round actions + receive/pay, so udhaar is finally visible (01-home). But it is almost the reference image re-skinned (round pills, centred amount, lime FAB), and "Add" (ink circle) duplicates the lime FAB.
- A distinct 4: centred hero numeral + circle action row + chip row is the generic fintech template the owner called AI-looking. Person page 5 unlabeled-by-meaning arrow circles (Gave/Got differ only by arrow direction) is weak discoverability.
- A usability 7: Add expense has preset amount chips (nice) but category row is a horizontal scroll (Groceries clipped) and keypad fills 40% of screen; Save is reachable.
- B layout 8 / type 9: 04-person-detail "Bilal owes you / Rs 5,000" sentence hero and running-balance ledger are the best reading experience of the three; whitespace is confident.
- B usability 5: floating pill hides content (01-home last row and 04-person-detail "Bike repair" amount are cut under the bar). Account removed from nav (unmocked, undiscoverable). Lime action changes meaning per tab (+Expense / +Person / You gave), which breaks muscle memory. Underline-only tiny controls ("Search", "Edit", "Full report" at ~12px, top corners) are out of thumb reach and under 44px. Add-expense numeral is red, which reads as an error state.
- B build 5: custom pill nav, bar chart strip, no card primitives to reuse; Udhaar report tab not drawn.
- C usability 9: Home answers "who owes me" first, WhatsApp 52dp button on the row (01-home), Add expense is one screen with Save "Rs 1,250 - Food" (02), person page has one primary action then equal I gave / I got (04). All primary actions sit in the lower 60% of the screen.
- C colour 6: tinted green/red cards with borders plus red text on both "I got" and "Share statement" muddy the colour semantics (see risks). C distinct 6: card-on-canvas look is still conventional, but who-owes-whom hero and WhatsApp-first rows are product-specific.

## Debate
- For A: familiar pattern, lowest learning cost, owner's reference match. Rebut: familiarity comes from banking apps where the hero is a balance; TabKeep's job is "who owes me", and A hides udhaar below a spend card and puts Gave/Got in a circle row identical in weight to Scan.
- For B: strongest identity; one number per screen is genuinely calm. Rebut: it trades away reach and discoverability (text-only nav, hidden Account, tiny top-corner links, content under floating pill) and its contextual lime button means "+" does three different things. Real Pakistani shopkeepers need an obvious fixed Add.
- For C: (my pick) strongest rebuttal against myself is that it is the least visually brave. Counter: borrow B's typography/ledger treatments so the look is distinct while the model stays safe.

## Borrow list (on C base)
- Home: keep C. Borrow from B the Today/Week/Month underline segment and day headers with day total for a "Recent" block under Quick add; keep spend as a single line "Today Rs 2,450" plus A's thin category bar only if space allows.
- Add expense: keep C one-screen (tiles + date chip + Save line). Borrow A's preset amount chips (Rs 100/250/500/1,000) above keypad; borrow B's hairline note row only if tiles shrink. Amount numeral stays ink (not red).
- People: C segments + grouped subtotals + WhatsApp on owed rows. Borrow A's summary proportion bar (receive vs pay) and B's "owes you / you owe" word under the amount (C already has it).
- Person detail: C structure. Borrow B's running balance under each entry and month grouping; borrow A's coloured round entry icons only for gave/got shape cue; fix colours (below).
- Reports: B hero numeral + 30-day bar strip + inline Spending/Udhaar segment as the overview, C's labelled bars with Rs and %. A's Udhaar summary (Given / Received back / Outstanding) must be included, since B did not draw it.
- Sign-in: A's ink brand panel is the most memorable; but C's tagline "Hisaab saaf, rishta saaf." and left-aligned form is more buildable. Use C layout, B's 40px heading, and A's password eye toggle (C has it).
- Bottom nav: C (4 labelled tabs + centre lime Add, 60dp). The centre Add must open one chooser (Expense / Udhaar entry) on Home and People, or be context-neutral; do not copy B's morphing label.

## Colour verdict
- Keep neutral canvas + ink + single lime fill with ink text. No new accent. Do not add a second brand hue; red/green stay semantic only.
- Fix: red/green must not be used for neutral actions. "I got" is a positive (green) action but is drawn in red (04-person-detail C); Share statement / Live link are red text on outline. Make secondary buttons ink text on neutral outline, and I gave = ink fill, I got = ink outline, with direction shown by arrow, not hue.
- Contrast: confirm semantic red text >= 4.5:1 on its pale tint (the C Home red card tint is the weakest pair); lime #D4F55A-ish with ink text is ~14:1 and fine. B's pale grey meta text (~12px) should be darkened one step.
- Reduce tinted full-card fills on Home; use tint only on the amount chip, otherwise it reads dashboard-template.

## Font, icon, radius
- Font: Inter only. Distinction comes from weight contrast (700 numerals vs 500 meta) with tabular figures, not a second face. If the owner insists, one display face for hero numerals only: @expo-google-fonts/space-grotesk (not recommended; Rs digits get less legible).
- Icons: 1.75px outline, rounded joins, one set (Lucide-style); round arrow glyphs only for gave/got; WhatsApp glyph is the one brand icon.
- Radius: 16 for cards and tiles, 14 for inputs, full pill for buttons and chips; drop 24 cards (A) which feel bubbly/template.

## Remove to avoid AI feel
- Centred hero numeral + circle action row (A); gradient-free is fine but drop soft drop shadow under the lime FAB; drop green/red pastel gradient-like tinted twin cards; drop decorative sparkline strips that carry no number; drop synthetic copy like "8% less than March" unless computed; avoid identical round avatars with letter for every row (use letter only, no colour-coded A/U circles unless meaningful).

## Flags and risks
- B: content clipped under floating nav pill (01-home bottom row; 04-person-detail "Bike repair" amount covered). Category chip row cut ("Shop") is acceptable as scroll affordance but needs fade.
- B: Account tab removed with no mock, Udhaar report tab unmocked.
- C: "I got" red + red down arrow contradicts its own rule (down arrow = money to you = green). Statement/Live link red text implies destructive.
- C Home total "You will get 84,500 from 7 people" shows 3 rows (fine) but person page Areesh shows Rs 57,000 vs Home Rs 42,000: inconsistent sample data; fix before handoff, or devs will copy it.
- C Person detail: Remind on WhatsApp is lime and the biggest button, but on a zero or settled balance it must hide or disable; also Settle up is demoted to a 12px link (low target, destructive-adjacent).
- A: Invented preset amount chips and "Viewing" tag (live-share) need owner sign-off; Scan icon in Add header is 24px target near X.
- All: sign-in tagline and Synced wording are invented copy; status bars are mock; touch targets under 44px: B top-right "Search/Edit/Full report", A header icons if left at 24px.
