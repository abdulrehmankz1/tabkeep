# TabKeep shared ledger viewer

A single static page (`index.html` + `config.js`). No build step, no dependencies, no external requests except to your Supabase project. People open `https://YOUR-HOST/#t=<48-char token>` (the token is in the URL fragment so it never reaches the host's access logs or link-preview fetchers; the older `?t=` form still works) and see their account live, read-only.

## 1. Fill in config.js

Open `config.js` and replace the placeholders:

- `SUPABASE_URL`: your project URL, e.g. `https://abcd1234.supabase.co`
- `SUPABASE_KEY`: the **publishable (anon) key** (safe to be public; never put the service-role/secret key here)
- `CURRENCY`: prefix shown before amounts (default `Rs`)

The page calls `POST {SUPABASE_URL}/rest/v1/rpc/get_shared_ledger` with `{"p_token": "..."}`.

## 2. Host on GitHub Pages

1. Create a new GitHub repository (public is fine; it contains no secrets).
2. Upload `index.html` and `config.js` (not the `_dev/` folder; it is only for local testing).
3. In the repo go to Settings > Pages. Under "Build and deployment" choose "Deploy from a branch", branch `main`, folder `/ (root)`, and Save.
4. After a minute your site is live at `https://USERNAME.github.io/REPO/`.
5. Share links as `https://USERNAME.github.io/REPO/#t=THE_TOKEN` (for example over WhatsApp).

Netlify, Cloudflare Pages or Vercel work the same: just serve the two files.

## Notes

- Polls every 6 seconds while the tab is visible (20 seconds after a network error), pauses when hidden. Each poll doubles as the "viewing" heartbeat.
- Language (English / Roman Urdu) and "new since last visit" markers are kept in the browser's localStorage.
- The page is `noindex`, sends no referrer, and renders all data with `textContent`.
- Download PDF / Print uses the browser print dialog (choose "Save as PDF").

## Security notes

- A strict Content-Security-Policy meta tag is in `index.html`. The inline script is pinned by SHA-256 hash: after ANY edit to the inline script recompute the SHA-256 (base64) of the text between `<script>` and `</script>` and replace the `sha256-...` value in the CSP meta tag, otherwise the page will refuse to run. `connect-src` allows `https://*.supabase.co` plus localhost for testing; if you use a custom Supabase domain, add it there.
- The anon key in `config.js` is meant to be public. The token is the only secret: never log or paste share links publicly.
- If your host lets you set headers (Netlify/Cloudflare `_headers`), add `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, and `X-Robots-Tag: noindex`. GitHub Pages cannot set headers; the meta tags cover most of it.
- Run `supabase/migrations/004_share_links_fixes.sql` after 002.

## Local testing

`node _dev/mock-server.js 8123`, then open `http://localhost:8123/#t=` followed by 48 repeats of `a` (ok), `b` (revoked), `c` (removed), `d` (grows live), `e` (edge cases), `z` (empty). Anything else is not_found.
