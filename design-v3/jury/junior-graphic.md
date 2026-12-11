# Jury: Junior graphic designer (contrast, alignment, small-size readability, cheap/off)

Viewed: all three contact sheets, RATIONALE.md x3, home / add-expense / person-detail PNGs for A, B, C, and ref.jpg.

## Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build | Total |
|---|---|---|---|---|---|---|---|
| A | 7 | 4 | 7 | 7 | 6 | 8 | 39 |
| B | 8 | 8 | 5 | 7 | 8 | 6 | 42 |
| C | 7 | 6 | 9 | 6 | 6 | 8 | 42 |

Reasons
- A layout 7: Home has one clear focal card, but it packs amount, bar, legend and 4 actions into one box; 12px legend and 12px action labels are small. A distinct 4: it is the reference image re-skinned (pill keypad, round action row, preset chips, raised FAB), exactly the template look the owner called AI-like. A colour 7: ink primary + one lime is disciplined, but the 4-colour category bar (blue/ochre/teal/grey) on Home adds noise.
- B layout 8: Home hero "Rs 42,300" with underline Today/Week/Month is the only screen with real hierarchy and air. B distinct 8: hairlines, no icons in rows, floating ink pill; nothing resembles a template. B usability 5: Account has no home (not mocked), no Udhaar on Home, no search, Add-expense keypad has no key boxes so touch zones are invisible, a lone "Shop" chip is cut off at the right (reads as a bug), and amount is red before saving (alarming). B type 8: 56-64px numeral against 12px grey meta is a strong scale contrast.
- C usability 9: Home answers "who owes me", WhatsApp button per row, Add expense is one screen with "Save Rs 1,250 - Food" confirmation, I gave / I got are equal 56px buttons (Person detail). C colour 6: the big mint and pink tinted boxes with borders on Home/People/Person look heavy, like a stock banking kit; red text on "Share statement" and "I got" (red arrow) clashes with the rule that "got" is green. C type 6: everything is bold-ish 15px; hierarchy depends on boxes, not type.

## Debate
- For A: most familiar, the owner's own reference, safest to build. Rebuttal: familiarity is the problem; the owner said "not AI-looking" and A is the reference with the numbers changed. Keep only its good parts (one-row actions, Reports udhaar block).
- For B: bravest, genuinely editorial, best type and one-answer-per-screen. Rebuttal: removing Account from nav, row icons and card affordances hurts users who read poorly or in sunlight, and hairline-only rows give weak touch cues. "Viewing" and WhatsApp remind are lost.
- For C: it solves the real job (who owes whom, remind in one tap). Rebuttal: visually it is a plain utility skin; tinted boxes and outline buttons feel stock. Needs B's typographic confidence to look designed.

## Vote
Base = C (structure, nav, flows) with B's visual language layered on (type scale, hairlines, underline segments, no tinted boxes). Final score C+B beats either alone.

Borrow list
- Home (C base): keep who-owes-whom hero but make it type-led like B: two big numerals "You will get Rs 84,500 / give Rs 12,300", divided by a hairline, no tinted filled boxes; add B's one-line "Rs 1,410 a day, 8% less than March" and A's single-line Today spend. Keep C's search and WhatsApp row buttons.
- Add expense (C base): C's one-screen category tiles + dynamic "Save Rs 1,250 - Food" label; take B's large amount at 64px (ink, not red) and hairline Note/When rows; keep visible keypad key shapes (A/C), not B's bare digits. Drop A's preset chips unless real data drives them.
- People: C's search + All / They owe / I owe, but as B's underline segment; B's "owes you / you owe" word under the amount; A's receive/pay proportion bar is nice, keep as a 4px bar under the totals only.
- Person detail: C's sentence + signed amount + Remind on WhatsApp (lime, the single lime); B's running balance per entry and Gave/Got-back line; A's five-icon row is too many targets, use C's two big I gave / I got instead. Move Share statement / Live link into one overflow or neutral outline (ink text, not red).
- Reports: B's 30-bar daily strip + Per day / Biggest / Entries, A's separate Udhaar block (Given / Received back / Outstanding), C's labelled bars with Rs and %.
- Sign-in: C/B left-aligned layout with 52dp fields and show-password; C's tagline "Hisaab saaf, rishta saaf." (warm, local); skip A's ink panel (small grey wordmark text on near-black is low contrast, and the panel is a fintech cliché).
- Bottom nav: C's four labelled tabs + centre lime Add (Account must remain reachable; B's pill drops it). Take B's idea of the pill only if Account moves to the Home header avatar, which I would not risk.

## Verdicts
- Colours: keep canvas (#F4F4EF-ish) + ink + one lime. Changes: (1) remove the tinted mint/pink fills in C; use white or canvas with a coloured numeral. (2) Category bars: use one ink-blue plus neutral steps, not 4 hues (B's blue hairline is right). (3) Money red/green must pass 4.5:1 on canvas at 15px: use green #1B6B3F (about 6.3:1) and red #B3261E (about 6:1); do not use red for the amount being typed. (4) Lime stays fill-only with ink text (about 15:1).
- Font: Inter is fine for body, but Inter-only is the biggest reason it looks generic. Add one display face for numerals and screen titles only: @expo-google-fonts/bricolage-grotesque (600/700), Inter for everything under 20px.
- Icons: 1.75px outline, 22px, rounded caps, in 40px soft circles only in nav and list leading slots; use few icons in rows (B's restraint).
- Radius: 12 for rows/fields/cards, 999 only for chips and primary buttons; stop using 24-radius cards and pill keypad keys (use 16-radius squarish keys).
- REMOVE: tinted green/pink boxes, round action row, pill keypad, preset amount chips, stacked multi-colour bars, soft shadow under the FAB, outlined buttons in red text, "Synced" green dot chip drawn as a bordered pill (make it plain text/dot).

## Flags
- B: "Shop" chip clipped on Add expense (reads as error unless a scroll fade is added); last row hidden behind pill on Home and Person detail (needs bottom padding/fade); 12px grey meta (#6B6B6B-ish on canvas) is borderline contrast; no Account entry; amount in red while typing.
- C: "I got" button uses red arrow/text although received money is green elsewhere; Share statement / Live link text is red; header icons (share, edit) look about 24px with little padding (<44px target); 5G/86% status bar is mock only.
- A: Gave/Got/Settle/Remind/Share are 12px labels under 56px circles, five targets in one row at 390 width leave ~16px gaps; ink-on-ink Gave vs light grey Got is the only direction cue; "Viewing" eye label is tiny; Scan appears on Home and in Add expense header (duplicate).
- Invented items to confirm with owner: Quick add chips, preset amounts, They owe / I owe segments, filters, "Viewing" tag, the 8% vs last month figure, tagline, Settled filter, Reports Trends tab (not mocked).
