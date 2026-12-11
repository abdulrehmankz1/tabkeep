# Jury verdict: Senior UI designer

Viewed: contact + RATIONALE for A/B/C; 01-home, 02-add-expense, 04-person-detail of each; ref.jpg.

## 1. Scores (1-10)
| | Layout/hier. | Distinct. | Usability | Colour | Type | Build |
|---|---|---|---|---|---|---|
| A | 8 | 4 | 7 | 8 | 7 | 8 |
| B | 8 | 9 | 5 | 7 | 9 | 6 |
| C | 7 | 7 | 9 | 6 | 7 | 8 |

A: Home hero card (one number, stacked category bar, 4 round actions) has the cleanest focal point; Person detail's 5 round actions are tidy. But it is the ref image re-skinned (round chips, preset chips, lime FAB), so it reads as template. Lime is correctly single (FAB); active states inked.
B: Home "Rs 42,300" at 56px with underline segment is the only mockup with real typographic voice; Person detail's running balance per entry is genuine bookkeeping craft. But 3 text-only nav items are small targets, no Account tab, hairline rows lack avatars, and Add-expense leaves a dead void between Note/When and keypad.
C: Home answers "who owes me" in one glance; Add-expense (category tiles + "Save Rs 1,250 . Food") is the best real task design; Person detail has a clear primary (Remind). Colour is the weak spot: tinted green/red boxes with borders on Home/Person/Reports are loud, and red outline text on Share statement / Live link / "I got" is wrong.

## 2. Debate
- For A (best): most polished, closest to the owner's reference, lowest risk. Rebuttal: the owner rejected "AI-looking"; a ref clone with Scan/Gave/Got generic icons is exactly that. A also hides udhaar behind two small cards on a spend-first home.
- For B (best): only one with a point of view; fewer elements = less to maintain. Rebuttal: from a craft view it trades usability for look: tiny tap zones, no icons/avatars to scan 50 rows, a bar that covers content, nav action that mutates. Great for 2 screens, fragile at 11 people and 86 entries.
- For C (best): task-led, big targets, WhatsApp reminder is a real Pakistani behaviour. Rebuttal (mine): its visuals are the least refined: pastel tinted cards + borders + outline buttons + lime button stack on Person detail = 4 competing styles.

## 3. Vote: C as structural base, finished with A's craft and B's type
- Home: C structure (get/give hero, Who owes you rows with WhatsApp, Quick add) but flatten the two tinted boxes into A's white cards; show B's single big numeral idea by making "Rs 84,500" 40px+, and add A's one-line "Spent in December Rs 48,250 / Today" strip so spend is not lost.
- Add expense: C (tiles, Save label), plus A's amount presets row replacing the 00 key row only if height allows; fix the 6 tiles to not show Fuel/Rent as built-ins (owner said Fuel is custom).
- People: C (grouped sections with subtotals, WhatsApp on owed rows) with B's right-aligned "owes you / you owe" word and A's coloured initials avoided (keep neutral avatars).
- Person detail: B's sentence hero + running balance ledger, C's Remind primary, A's round Gave/Got/Settle/Share row replacing the big I gave / I got pair if width allows; no tinted box.
- Reports: B's 30-bar daily strip + inline Spending/Udhaar segment, A's category rows with icon+%.
- Sign-in: A's ink panel or B's left-aligned form; I pick B layout with C's 52dp fields and show-password icon.
- Bottom nav: C (4 labelled tabs + centre lime Add). Reject B's pill (no Account, small targets).

## 4. Verdicts
- Colours: keep canvas #F4F5F1 + ink #0E1210 + one lime #CFF560 (ink on lime 15:1). Change: nothing in lime. Drop tinted card fills (#DDEFE3 / #F9DEDC) and use white cards with moneyIn #136C3A / moneyOut #B3261E text (both pass AA on white, 6.3:1 / 6.4:1). Category bars use one hue (ink-blue #2F5D8A) with % text, not 4 hues; B's red hero numeral in Add-expense is wrong (red = out only in lists), make it ink.
- Font: Inter only is correct for build, but identity is thin. Optional: add Inter-compatible display via @expo-google-fonts/instrument-sans? No: keep Inter; get character from size contrast (48-56px numerals at weight 600, tight -2% tracking, tabular figures). If the owner insists on a second face, use @expo-google-fonts/bricolage-grotesque for numerals/titles only.
- Icons: 1.75px stroke outline, 20/24px, one set (Lucide-like), no filled/duotone; arrows only on money.
- Radius: 16 cards, 14 inputs, full pill for buttons/chips/nav; drop 24 on cards (A) which feels bubbly. Keypad keys 16, not pills.
- REMOVE for non-AI feel: tinted-box+border combos, outlined red buttons, repeated rounded pill chips for everything, decorative Quick-add chips, pastel avatars per row, the "Roz ka hisaab, udhaar ka khata" style tagline on hero panels, shadows on the FAB halo, "Synced" chip with dot on every screen (show only when pending/offline), uniform 1px borders on every container.

## 5. Flags
- Invented features: A preset amount chips and filter chips; B Today/Week/Month segment on Home and 30-bar strip need data/queries; C Quick add chips, They owe/I owe segments, tagline "Hisaab saaf, rishta saaf", footer "Data stays on your phone first. Sync is optional" (false if cloud sync is on).
- Data inconsistency: C Home says Areesh Rs 42,000, Person page says Rs 57,000; B People says "All 6" but "from 4 people"; C Home gets 84,500 from 7 people but lists only 3 (fine) but Quick add Today Rs 2,450 vs Add expense 1,250.
- Colour/semantics: C "I got" and Share/Live link rendered in red (red = outflow only); B "You gave" is lime, "You got" is ink, so lime means out. A "Viewing" eye tag is tiny (12px under 48dp row, fine, but not tappable).
- Clipped/hidden: B Person detail last ledger row sits under floating bar with no bottom padding; B Add-expense category row cut at "Shop" (ok as scroll, but no fade); A Add-expense chips cut at "Groceries" similarly.
- Targets: B nav labels about 12px text with ~24px hit height; C WhatsApp 52dp ok; A Settle/Remind labels at 12px.
- Contrast: B tertiary meta (#8a8f8a-ish "Last entry 2 days ago" at 11-12px) looks under 4.5:1; A dark Home "View all" lime text is OK only on dark.
