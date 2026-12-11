# Direction A - Reference-faithful fintech (390x844, Calm Ink + Lime)

Global: bottom nav keeps 4 tabs + raised lime centre FAB (the ONLY lime on every screen). Primary quick-action and active chips are INK fills so R1 (one lime) holds. Round-pill quick actions with labels replace full-width buttons. Cards are white, radius 24, flat; lists sit on canvas with day dividers.

01 Home
- Before: month title, banknote hero, 2 grey buttons, category ledger, "today stub", recent. Six stacked blocks, no focal point.
- Now: greeting + sync chip, ONE hero card: centred "Spent in December" amount, today total, a single stacked category bar, and 4 round actions (Add, Scan, Gave, Got) inside the card.
- Udhaar position (receive / pay) is now visible on Home as two small cards; before it lived only in People/Reports. Recent keeps day groups, round category avatars, signed amounts.
- Better: one glance answers "how much did I spend, what do I owe/am I owed", and the 4 frequent actions are one thumb tap, no FAB sheet needed. (Gave/Got need a person-picker step; Scan/Add unchanged.)

02 Add expense
- Before: keypad-first sheet with category grid below. Now: amount-first card (big amount, "Enter amount", preset chips), category as one scrolling chip row, note + date on one line, flat pill keypad, single lime Save. Preset chips are new UI (values would be user-frequent); category/note/date/time are existing fields.

03 People
- Before: two-column ledger strip, search, flat list, ghost add button. Now: summary card with a receive/pay proportion bar and net, filter chips (All / Owe you / You owe / Settled), list grouped into OWE YOU and YOU OWE with green/red avatars, +/- and arrows. Live-share "Viewing" tag stays on the row. Add person = FAB (as today). Search collapses to a header icon.
- Better: the list is already sorted by what matters (who owes whom), less scanning. Filters are a new affordance; grouping alone also works if filters are cut.

04 Person detail
- Before: hero, then 2 rows of 4 grey buttons, then entries. Now: centred avatar/name/phone, big signed balance + "Bilal owes you", Gave/Got totals chips, ONE row of 5 round actions (Gave, Got, Settle, Remind, Share), entries with All/Gave/Got filter. Edit/bin collapse into a header edit + overflow menu.
- Live share is assumed to move inside Share (statement PDF/image + live link) to keep 5 actions; confirm with owner.

05 Reports
- Before: month nav row, hero, ledger-like tiles. Now: month switcher pill in header, one summary card (total, daily average, biggest), category bars with icon, amount, percent, then Udhaar (Given / Received back / Outstanding) as its own section with signs.
- Better: clear order: total -> where it went -> udhaar. Bars carry percent text, so colour is never the only cue.

06 Sign in
- Before: plain form on canvas. Now: ink brand panel (mark, wordmark, one Roman Urdu line) with a white rounded sheet overlapping; filled pill fields with leading icons and password toggle; lime Sign in. The tagline is copy to confirm; no new functionality.

07 Home dark: same layout, dark tokens; lime text only for "View all" (allowed on dark), money uses #5FD59C / #FF8C84.

Type: Inter, min 12, body 15, amounts tabular 600; spacing on 4/8 grid; min touch 48 (quick-action circles 56).
