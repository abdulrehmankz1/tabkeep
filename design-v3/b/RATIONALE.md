# Direction B: Editorial, type-led minimal

Shared rules: one 56px numeral per screen states the answer; hairlines + whitespace replace cards; no icons in rows; 24px gutters, 4/8 grid; lime appears once per screen (the primary action) as a fill with ink text; every amount has +/- and an arrow; Inter only, min 12, body 15.
Tokens: docs/BRAND_V3.md. Type: docs/TYPE_SCALE.md. Shared CSS: base.css.

## Navigation (all tab screens)
Old: 5-slot tab bar with a centre coin FAB. New: one floating ink pill with three text-only destinations (Home, People, Reports) plus the lime action, which changes meaning per screen (+ Expense / + Person). Account moves out of the bar (reached via the header; not mocked). Less chrome, one obvious action.

## 01 Home (and 07 dark)
Old: header, two action buttons, Today stub card, Recent list. New: the statement "Rs 42,300 spent in April" with Rs/day and vs-last-month in plain words. Today/Week/Month is an inline underline segment, not a card. List is grouped by day with day totals in the header; rows are title + tiny "Category · time" + signed amount. Dark is the same layout on tokens only.

## 02 Add expense
Old: form screen with fields and keypad inside the stack. New: full-screen composer. The amount is the 64px hero, category is one chip row (Food, Fuel, Bills...), note/date are two hairline lines, plain-digit keypad (no key boxes), one lime Save. The existing fields are kept (amount, category, note, date and time).

## 03 People
Old: list with search and summary cards. New: headline "You will receive Rs 38,500" with "you owe Rs 6,200 to 2" below. All / Owe you / You owe is an inline segment. Rows: name, "last entry" meta, and a right-aligned "owes you / you owe" label over the signed amount. Direction is readable in words, not only colour.

## 04 Person detail
Old: balance card plus entries list. New: a sentence-led hero, "Bilal owes you Rs 5,000", with gave/got-back totals. Send reminder, Statement and Settle up are text pills. Khata is a ledger grouped by month with a running balance under every entry. The floating bar becomes You got / You gave (gave is lime). Gave = out, red, up arrow. Got = in, green, down arrow. The balance line is separate and in words ("Owes Rs 5,000").

## 05 Reports
Old: stacked cards with a donut and tiles. New: the month total as hero, a 30-bar daily strip (peak day inked), then Per day / Biggest / Entries on one line. Spending/Udhaar is an inline segment. Categories are label + % + amount with a 4px blue hairline bar, never lime. Month switcher is the "‹ April 2026 ›" header. The Udhaar tab (Given, Received back, Outstanding) is not mocked.

## 06 Sign in
Old: centred card form. New: left-aligned editorial. Wordmark, a 40px "Sign in", underline-only fields with small labels, "Show" for the password toggle, lime button pinned to the bottom within thumb reach, Create account as a text link.

## Caveats
Sample data is illustrative. Status bar is a mock. Account, the Udhaar report tab and empty states are not drawn.
