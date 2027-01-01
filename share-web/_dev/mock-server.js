// DEV ONLY mock. node _dev/mock-server.js [port]
// Serves ../index.html, a dev config.js, and the get_shared_ledger, get_entry_request and respond_entry_request RPCs.
// Tokens: aaaa.. = ok, bbbb.. = revoked, cccc.. = removed, dddd.. = ok and grows on 2nd request,
// eeee.. = edge cases (huge numbers, long notes, RTL), anything else = not_found.
// Request tokens (#r=): aaaa.. = pending, they gave, bbbb.. = pending, you gave, cccc.. = cancelled, dddd.. = accepted,
// eeee.. = expired, ffff.. = loads but answering fails with HTTP 500, 1111.. = rejected, 2222.. = markup and long text,
// 3333.. = pending, replaces an accepted one, 4444.. = accepted, later replaced by accepted figures,
// 5555.. = accepted, newer figures are waiting for an answer.
// Answers are kept until the server restarts.
const http = require('http'), fs = require('fs'), path = require('path');
const port = +process.argv[2] || 8123;
const root = path.join(__dirname, '..');
const H = 3600e3, D = 24 * H, now = () => Date.now();
const mk = (i, amount, direction, note, ago) => ({ id: 'e' + i, amount, direction, note, occurred_at: now() - ago, created_at: now() - ago });
let main = [
  mk(1, 500000, 'gave', 'Shop rent advance', 40 * D),
  mk(2, 120050, 'received', 'Cash payment', 33 * D),
  mk(3, 25000, 'gave', null, 20 * D),
  mk(4, 1, 'gave', 'One paisa test', 15 * D),
  mk(5, 150000, 'received', 'Bank transfer for flour and sugar bags, a very long note to check that wrapping works nicely on small phones', 9 * D),
  mk(6, 8000, 'gave', 'Tea', 5 * D),
  mk(7, 1250050, 'gave', 'Wedding order', 3 * D),
  mk(8, 300000, 'received', null, 2 * D),
  mk(9, 4500, 'gave', 'Rickshaw', 30 * H),
  mk(10, 100000, 'received', 'Part payment', 26 * H),
  mk(11, 7500, 'gave', 'Lunch', 6 * H),
  mk(12, 20000, 'gave', 'Mobile load', 4 * H),
  mk(13, 50000, 'received', 'Cash', 2 * H),
  mk(14, 99, 'gave', null, 40 * 60e3),
  mk(15, 250000, 'gave', 'Groceries', 10 * 60e3),
];
const bal = es => es.reduce((s, e) => s + (e.direction === 'gave' ? 1 : -1) * e.amount, 0);
let dCount = 0;
const edge = [
  mk(1, 90071992547409920099, 'gave', 'Huge number', 3 * D),
  mk(2, 1, 'received', 'اس نوٹ کا تجربہ عربی متن <b>x</b>', 2 * D),
  mk(3, 123456789012, 'gave', 'Averyveryverylongunbrokenwordwithoutanyspacesatalltotestoverflowwrappingonnarrowscreens1234567890', 1 * D),
];
function respond(token) {
  const c = token[0];
  if (c === 'b') return { ok: false, reason: 'revoked' };
  if (c === 'c') return { ok: false, reason: 'removed' };
  if (c === 'a' || c === 'd') {
    let es = main.slice();
    if (c === 'd') { dCount++; if (dCount >= 2) es.push({ id: 'new1', amount: 33300, direction: 'gave', note: 'Just added live', occurred_at: now(), created_at: now() }); }
    return { ok: true, owner_name: 'Ahmed', person_name: 'Abdul', balance: bal(es), updated_at: now(), entries: es };
  }
  if (c === 'e') return { ok: true, owner_name: 'Ahmed', person_name: 'Abdul', balance: String(bal(edge)), updated_at: now(), entries: edge.map(e => ({ ...e, amount: String(BigInt(Math.trunc(e.amount))) })) };
  if (c === 'z') return { ok: true, owner_name: null, person_name: 'Abdul', balance: 0, updated_at: now(), entries: [] };
  return { ok: false, reason: 'not_found' };
}
const answers = {};
const REQUESTS = {
  a: {}, b: { direction: 'received', note: null }, c: { status: 'cancelled' }, d: { status: 'accepted' },
  e: { status: 'expired' }, f: {}, 1: { status: 'rejected' }, 3: { replaces_accepted: true },
  4: { status: 'accepted', replaced: true }, 5: { status: 'accepted', replacement_pending: true },
  2: { owner_name: '<img src=x onerror=alert(1)>', note: '<b>x</b> ' + 'Averyverylongword'.repeat(20), amount: 9007199254740991 },
};
function entryRequest(token) {
  const preset = REQUESTS[token[0]];
  if (!preset) return { ok: false, reason: 'not_found' };
  if (preset.status === 'cancelled' || preset.status === 'expired') return { ok: true, status: preset.status };
  return {
    ok: true, request_id: '00000000-0000-4000-8000-000000000001', owner_name: 'Ahmed', status: 'pending', amount: 50000,
    direction: 'gave', note: 'Food', occurred_at: now() - 2 * H, is_owner: false, replaces_accepted: false,
    replaced: false, replacement_pending: false, ...preset,
    ...(answers[token] ? { status: answers[token] } : {}),
  };
}
function answerRequest(token, accept) {
  const current = entryRequest(token);
  if (current.status === 'pending') answers[token] = accept ? 'accepted' : 'rejected';
  return entryRequest(token);
}
const RPCS = {
  '/rest/v1/rpc/get_shared_ledger': b => respond(b.p_token || ''),
  '/rest/v1/rpc/get_entry_request': b => entryRequest(b.p_token || ''),
  '/rest/v1/rpc/respond_entry_request': b => (/^f/.test(b.p_token) ? null : answerRequest(b.p_token || '', b.p_accept)),
};
http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  const u = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (RPCS[u.pathname]) {
    let b = ''; req.on('data', d => b += d); req.on('end', () => {
      let args = {}; try { args = JSON.parse(b) || {}; } catch (e) {}
      const out = RPCS[u.pathname](args);
      res.writeHead(out ? 200 : 500, { ...cors, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out));
    }); return;
  }
  if (u.pathname === '/_dev/add') {
    main.push({ id: 'm' + main.length, amount: +(u.searchParams.get('amount') || 10000), direction: u.searchParams.get('dir') || 'gave', note: u.searchParams.get('note') || 'Added', occurred_at: now(), created_at: now() });
    res.writeHead(200, cors); return res.end('ok');
  }
  if (u.pathname === '/config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end(`window.TABKEEP_CONFIG={SUPABASE_URL:'http://localhost:${port}',SUPABASE_KEY:'dev-key',CURRENCY:'Rs'};`);
  }
  const f = path.join(root, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html' : 'text/plain' });
  res.end(fs.readFileSync(f));
}).listen(port, () => console.log('mock on ' + port));
