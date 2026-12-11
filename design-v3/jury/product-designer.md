# Jury: Senior product designer
Lens: does the layout serve daily expense + udhaar for 2-5 trusted users, WhatsApp, live share, sync.

## Scores (1-10)
| | Layout | Distinct | Usability | Colour | Type | Build |
|---|---|---|---|---|---|---|
| A | 7 | 4 | 7 | 7 | 7 | 8 |
| B | 8 | 9 | 5 | 7 | 8 | 6 |
| C | 8 | 6 | 9 | 7 | 7 | 8 |

A: Layout 7 - Home is one hero card with 4 round actions, clear, but the udhaar cards sit below as an afterthought. Distinct 4 - it is the reference clone (round keypad, pill chips, round quick actions), so it reads as a generic fintech template. Usability 7 - Person detail has 5 unlabelled-by-colour round actions (Gave/Got/Settle/Remind/Share); live link is buried in Share. Colour 7 - ink actives keep lime to one spot. Type 7 - tabular Inter, but the centred amounts are the usual template. Build 8 - closest to current components.
B: Layout 8 - one numeral per screen gives the strongest hierarchy (Home 42,300; Person 5,000). Distinct 9 - the floating ink pill with changing lime action and underline segments are not template. Usability 5 - Add expense has a big dead gap between the note rows and the keypad; no category icons; the nav pill overlaps content (Person detail, last row "Bike repair" is cut off behind the bar); Account is removed from the nav; no WhatsApp reminder on rows; the person page has no live link action. Colour 7 - red amount while typing an expense is alarming. Type 8 - best scale. Build 6 - custom pill nav, no row icons, new patterns.
C: Layout 8 - Home answers "who owes me" (You will get 84,500, you will give 12,300), then rows. Distinct 6 - tinted green/red tiles and outline pills are conventional, but the content structure is its own. Usability 9 - one-screen Add with Save reading "Save Rs 1,250 - Food" (2 taps), a WhatsApp button on every owed row, Remind as the primary action on Person, big targets. Colour 7 - tinted tiles carry arrow + words, not colour alone. Type 7 - clear, less drama. Build 8 - standard tabs + FAB.

## Debate
- For A: it is the owner's own reference, lowest risk, and the single hero card unifies spend plus actions. Rebuttal: the owner asked for something that does not look AI-made; A is the thing a model produces from that image. Its Home leads with spend, but a khata user checks who owes them.
- For B: the most memorable and calmest, a real brand voice. Rebuttal: it optimises for reading, not for doing. WhatsApp reminder and live link are demoted or absent, there is no persistent Add on People/Person except by label swap, and the floating bar hides content. It is also a risk for a shopkeeper user base who like obvious buttons.
- For C: practical and the only one that makes WhatsApp the hero action. Rebuttal (from the other side): it is the plainest and has the most boxes. I accept that and fix it by borrowing B's typography and flat ledger rows.

## Vote: C as the base, with B's type and flat-list discipline.
Borrow, per screen:
- Home (C): keep You will get/give tiles and Who owes you. From B: drop the card border on the rows (hairlines), put the greeting small, and add one plain-words line "Rs 2,450 spent today" with a link to spend (C has it only as a Quick add label). From A: sync chip style. Cut the search bar from Home (it takes the prime slot; keep it on People).
- Add expense (C): single screen, Save reads "Save Rs 1,250 - Food". From A: amount presets row (Rs 100/250/500). From B: keypad without key boxes to free height, and the large amount numeral. Keep the category as a 6-tile grid but icons stay line-style.
- People (C): They owe / I owe segments with subtotals and WhatsApp on owed rows. From B: the headline sentence "You will receive Rs 84,500" and the "owes you / you owe" word label. Keep A's filter "Settled" only if a settled state exists in data.
- Person detail (C): Remind on WhatsApp primary, I gave / I got. From B: the month-grouped ledger with a running balance under each entry (it is genuinely useful for khata disputes). From A: avatar plus the Gave/Got total chips. Keep live link and Share statement together as one Share row (C), not red text.
- Reports (C): one month total and udhaar Given vs Received. From B: the 30-bar daily strip and Spending/Udhaar segment. Percentages beside bars (A, B).
- Sign-in (C layout): left-aligned, no panel. From A: ink brand panel is optional; if you want distinct, use B's wordmark plus the big "Sign in". Drop the tagline unless the owner approves it.
- Bottom nav: C's 4 tabs plus lime centre Add. From B: only one lime element at a time, and text labels kept. No floating pill (it hides content).

## Colour, font, shape
- Colour: keep canvas #F4F4EF-ish, ink #0E100F, one lime #D2F35E as fill with ink text. Changes: (1) red expense amount while typing (B) is out, keep the amount ink. (2) Outline buttons with red label text (C "I got", "Share statement", "Live link") are out: use ink text; red/green belong only to money. (3) Green tint tiles: keep, but make the border 1px #1F7A4D at 40% opacity and the text #14633F (about 7:1 on the tint). Do not add a fourth accent; the category bar colours stay a muted blue/ochre/teal/grey.
- Font: Inter only is fine. For an identity jump add one display face for numerals and headings only: @expo-google-fonts/bricolage-grotesque (600/700). Keep Inter for body, rows and keypad. If the owner wants zero risk, stay Inter with tabular figures and a tighter 56px/-2% tracking on the hero amount.
- Icons: 1.75px stroke line icons, rounded caps, 22px; no filled icons, no icon in a coloured circle (A's pink/green circles).
- Radius: 16 on cards, 14 on buttons and chips (not pill 999) except the lime Add button and avatars. A's radius 24 and fully round keys feel like the reference.
- Remove for non-AI feel: the pink/mint circle avatars with arrow, the pill-everything keypad, the "Synced" dot chip with green dot (use a quiet text line), gradient-free but soft drop shadow on the FAB, the "Roz ka hisaab, udhaar ka khata" slogans, centred hero amounts with tiny captions, and the rounded search bar on Home.

## Flags
- Sign/direction conflict in all three: on Person detail the balance is "+Rs 57,000 owes you" but the entries you gave are "- Rs 42,000" in red. Users will read minus as reducing what they are owed. Label entries "You gave Rs 42,000" and use direction words, with the sign only on the balance.
- B: the floating bar overlaps the last entry (Bike repair clipped); a large empty block on Add expense; Shop chip truncated is acceptable only as a scroll cue.
- A/B: Person actions Settle/Remind/Share as round icons are 48-56 but the labels are 12px; add a text label in B's pills.
- Invented or unconfirmed: Quick add chips, They owe/I owe segments, Settled filter, amount presets, Trends tab, Synced wording, Urdu taglines, Account missing from B's nav, "5G 86%" mock status bar (harmless).
- "00" key in C is useful for rupee amounts; keep it. Dark mode (C) lime FAB with ink glyph is fine; the green tile text on dark needs a recheck for 4.5:1.
- Cut: Home search, Reports Trends tab, Scan on the Home hero (move to the camera icon in Add), Settled filter.
