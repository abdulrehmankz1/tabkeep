# Direction C - Practical Ledger Utility (layout redesign)
Tokens: Calm Ink + Lime (BRAND_V3), Inter, min 12 / body 15. Lime is fill-only, one element per screen. Money always has sign + arrow (down arrow / "+" = comes to you, up arrow / "-" = you pay).
Source: mockups are static HTML (style.css shared); 390x844; PNGs rendered with Edge headless; contact.png = montage.

01-home  Was: spending-first hero card + donut/list. Now: search always on top, two tappable numbers "You will get / You will give" as the hero
         (tint + border + arrow + words, not colour alone), then "Who owes you" rows with a 52dp WhatsApp reminder, then Quick add chips (recent categories).
         Why: a shopkeeper opens the app to see who owes him; today's spend is one line, not the hero.
02-add-expense  Was: form with picker + note + date sheets. Now: amount, category tiles, date chip, optional note, keypad and Save on ONE screen.
         Today pre-selected, recent categories first, Save shows "Rs 1,250 - Food" so the user confirms by reading one line. 2 taps: category, Save.
03-people-list  Was: one list with search. Now: search + All / They owe / I owe segments, grouped sections with subtotals, plain words "owes you / you owe"
         under the signed amount, reminder button only where money is owed to you (the existing WhatsApp reminder, reachable without opening the person).
04-person-detail  Was: hero card + several action buttons. Now: balance sentence ("Areesh owes you") + 40px signed amount, one primary action (Remind on WhatsApp),
         then I gave / I got as equal big buttons, entries as a plain ledger list, share statement and live link demoted to outline buttons.
05-reports  Was: 800-line tabbed dashboard. Now: month switcher, total, udhaar given vs received back, categories as labelled bars with Rs and %.
         Chart colours from chartPaletteLight; every bar has a number, so no colour dependence.
06-sign-in  Was: generic auth form. Now: left-aligned brand mark, one short line, 52dp fields with icons and show-password, 60dp lime Sign in, forgot link in a 52dp row.
07-home-dark  Same layout on the dark tokens; money-in/out use the lighter dark-mode greens/reds, lime FAB keeps ink glyph (15:1).
Navigation (all tab screens): 4 labelled tabs (Home, People, Reports, Account) + a centred raised lime Add button (the one lime element). Tab targets 60dp tall.
Cards are used only to group: the two balances, a person list, a form. Everything else sits on the canvas.
Notes: Fuel appears as a category chip, as in the brief; the app's built-ins are Food, Rent, Bills, Transport, Other plus custom categories (Fuel is custom).
Tagline "Hisaab saaf, rishta saaf." and the "Synced" chip wording are proposals; "Quick add" chips and the They owe / I owe segments are new UI on existing data.
