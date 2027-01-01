/** @jest-environment node */
declare const __dirname: string;

const { createHash } = require('crypto');
const { readFileSync } = require('fs');
const { join } = require('path');
const { JSDOM } = require('jsdom');

const html: string = readFileSync(join(__dirname, '../../share-web/index.html'), 'utf8').replace(/\r\n/g, '\n');
const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/)![1];
const TOKEN = 'ab'.repeat(24);
const row = {
  ok: true, request_id: 'r', owner_name: 'Ahmed', status: 'pending', amount: 1250050, direction: 'gave',
  note: 'Food', occurred_at: 1_700_000_000_000, is_owner: false,
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const windows: any[] = [];
async function open(hash: string, respond: (name: string, body: any) => unknown) {
  const fetchMock = jest.fn(async (url: string, init: any) => {
    const data = await respond(url.split('/').pop()!, JSON.parse(init.body));
    return { ok: data !== null, status: data === null ? 500 : 200, json: async () => data };
  });
  const dom = new JSDOM(html, {
    url: `https://share.test/${hash}`,
    runScripts: 'dangerously',
    beforeParse(window: any) {
      window.TABKEEP_CONFIG = { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k', CURRENCY: 'Rs' };
      window.fetch = fetchMock;
      Object.defineProperty(window.document, 'hidden', { value: false });
    },
  });
  windows.push(dom.window);
  await settle();
  const $ = (id: string) => dom.window.document.getElementById(id);
  const click = async (id: string) => {
    $(id).click();
    await settle();
  };
  const returnToTab = async () => {
    dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange'));
    await settle();
  };
  return { $, click, returnToTab, fetchMock, window: dom.window };
}
afterEach(() => windows.splice(0).forEach((w) => w.close()));

it('pins the inline script with the right CSP hash and never writes markup', () => {
  const hash = createHash('sha256').update(inlineScript).digest('base64');
  expect(html).toContain(`'sha256-${hash}'`);
  expect(inlineScript).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
});

it('shows what the sender gave as money the recipient owes', async () => {
  const { $, fetchMock } = await open(`#r=${TOKEN}`, () => row);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe('https://db.test/rest/v1/rpc/get_entry_request');
  expect($('requestView').hidden).toBe(false);
  expect($('ledger').hidden).toBe(true);
  expect($('reqWho').textContent).toBe('On this entry, you owe Ahmed');
  expect($('reqAmount').textContent.replace(/\s/g, ' ')).toBe('Rs 12,500.50');
  expect($('reqNote').textContent).toBe('Food');
  expect($('reqOpenApp').getAttribute('href')).toBe(`tabkeep://entry-request?token=${TOKEN}`);
});

it('shows what the sender received as money owed to the recipient, in both languages', async () => {
  const { $, click } = await open(`#r=${TOKEN}`, () => ({ ...row, direction: 'received', note: null, owner_name: null }));
  expect($('reqWho').textContent).toBe('On this entry, The owner owes you');
  expect($('reqNote').hidden).toBe(true);
  await click('langUr');
  expect($('reqWho').textContent).toBe('Is entry mein Maalik ne aap ko dene hain');
  expect($('reqAccept').textContent).toBe('Accept karein');
});

it('warns only when the request replaces an accepted one', async () => {
  const plain = await open(`#r=${TOKEN}`, () => row);
  expect(plain.$('reqReplaces').hidden).toBe(true);
  const revised = await open(`#r=${TOKEN}`, () => ({ ...row, replaces_accepted: true }));
  expect(revised.$('reqReplaces').hidden).toBe(false);
  expect(revised.$('reqReplaces').textContent).toContain('counted twice');
});

it.each([
  ['replaced', 'those were accepted', 'woh accept ho chuki hai'],
  ['replacement_pending', 'waiting for an answer', 'jawab ka intezar'],
])('explains an accepted request that is %s', async (flag, english, urdu) => {
  const plain = await open(`#r=${TOKEN}`, () => ({ ...row, status: 'accepted', replaced: false, replacement_pending: false }));
  expect(plain.$('reqNewer').hidden).toBe(true);
  expect(plain.$('reqOpenApp').hidden).toBe(false);
  const { $, click } = await open(`#r=${TOKEN}`, () => ({ ...row, status: 'accepted', replaces_accepted: true, [flag]: true }));
  expect($('reqResult').textContent).toBe('This entry was accepted.');
  expect($('reqNewer').hidden).toBe(false);
  expect($('reqNewer').textContent).toContain('The sender has since sent new figures');
  expect($('reqNewer').textContent).toContain(english);
  const replaced = flag === 'replaced';
  expect($('reqOpenApp').hidden).toBe(replaced);
  expect($('reqHint').hidden).toBe(replaced);
  expect($('reqReplaces').hidden).toBe(replaced);
  await click('langUr');
  expect($('reqNewer').textContent).toContain(urdu);
});

it('stops offering the old entry when newer figures are accepted while the page is open', async () => {
  let replaced = false;
  const { $, returnToTab } = await open(`#r=${TOKEN}`, () => ({ ...row, status: 'accepted', replaced }));
  expect($('reqOpenApp').hidden).toBe(false);
  replaced = true;
  await returnToTab();
  expect($('reqOpenApp').hidden).toBe(true);
  expect($('reqNewer').hidden).toBe(false);
});

it('sends one answer and shows the result', async () => {
  const { $, click, fetchMock } = await open(`#r=${TOKEN}`, (name, body) =>
    name === 'respond_entry_request' ? { ...row, status: body.p_accept ? 'accepted' : 'rejected' } : row,
  );
  $('reqAccept').click();
  $('reqAccept').click();
  expect($('reqReject').disabled).toBe(true);
  await click('reqReject');
  const answers = fetchMock.mock.calls.filter(([url]) => url.endsWith('respond_entry_request'));
  expect(answers.map(([, init]) => JSON.parse(init.body))).toEqual([{ p_token: TOKEN, p_accept: true }]);
  expect($('reqActions').hidden).toBe(true);
  expect($('reqResult').textContent).toBe('This entry was accepted.');
  expect($('reqOpenApp').hidden).toBe(false);
});

it('shows the existing answer when someone answered first', async () => {
  const { $, click } = await open(`#r=${TOKEN}`, (name) => (name === 'respond_entry_request' ? { ...row, status: 'rejected' } : row));
  await click('reqAccept');
  expect($('reqResult').textContent).toBe('This entry was rejected.');
  expect($('reqOpenApp').hidden).toBe(true);
});

it('lets the recipient try again when the answer was not sent', async () => {
  let online = false;
  const { $, click } = await open(`#r=${TOKEN}`, (name) =>
    name === 'get_entry_request' ? row : online ? { ...row, status: 'rejected' } : null,
  );
  await click('reqReject');
  expect($('reqResult').textContent).toContain("wasn't sent");
  expect($('reqReject').disabled).toBe(false);
  online = true;
  await click('reqReject');
  expect($('reqResult').textContent).toBe('This entry was rejected.');
});

it.each([
  [{ ...row, status: 'cancelled' }, 'This request is no longer available'],
  [{ ...row, status: 'expired' }, 'This request has expired'],
  [{ ok: true, status: 'cancelled' }, 'This request is no longer available'],
  [{ ok: true, status: 'expired' }, 'This request has expired'],
  [{ ok: false, reason: 'not_found' }, 'This link does not work'],
])('explains an unusable request', async (data, title) => {
  const { $ } = await open(`#r=${TOKEN}`, () => data);
  expect($('errTitle').textContent).toBe(title);
  expect($('requestView').hidden).toBe(true);
});

it('offers a retry when loading fails, and renders markup as text', async () => {
  let online = false;
  const { $, click } = await open(`#r=${TOKEN}`, () => (online ? { ...row, note: '<img src=x>', owner_name: '<b>A</b>' } : null));
  expect($('loadRetryWrap').hidden).toBe(false);
  online = true;
  await click('loadRetry');
  expect($('reqNote').textContent).toBe('<img src=x>');
  expect($('requestView').querySelector('img, b')).toBeNull();
});

it('rejects a malformed token without calling the server', async () => {
  const { $, fetchMock } = await open('#r=nope', () => row);
  expect(fetchMock).not.toHaveBeenCalled();
  expect($('errTitle').textContent).toBe('This link does not work');
});

it('still serves the shared ledger', async () => {
  const entries = [{ id: '1', amount: 500, direction: 'gave', note: null, occurred_at: 1, created_at: 1 }];
  const { $, fetchMock } = await open(`#t=${TOKEN}`, () => ({ ok: true, owner_name: 'Ahmed', person_name: 'X', balance: 500, entries }));
  expect(fetchMock.mock.calls[0][0]).toContain('get_shared_ledger');
  expect($('ledger').hidden).toBe(false);
  expect($('requestView').hidden).toBe(true);
  expect($('balLabel').textContent).toBe('You owe Ahmed');
});

it.each([
  ['an empty object', {}],
  ['no direction', { ...row, direction: undefined }],
  ['a bad amount', { ...row, amount: 'abc' }],
  ['a zero amount', { ...row, amount: 0 }],
  ['no status', { ...row, status: undefined }],
  ['an unknown status', { ...row, status: 'maybe' }],
])('never shows an entry or an answer button for a response with %s', async (_case, data) => {
  const { $ } = await open(`#r=${TOKEN}`, () => data);
  expect($('requestView').hidden).toBe(true);
});

it('lets the recipient answer again when the reply to the first answer was malformed', async () => {
  let broken = true;
  const { $, click } = await open(`#r=${TOKEN}`, (name) =>
    name === 'get_entry_request' ? row : broken ? { ...row, amount: null } : { ...row, status: 'accepted' },
  );
  await click('reqAccept');
  expect($('reqResult').textContent).toContain("wasn't sent");
  broken = false;
  await click('reqAccept');
  expect($('reqResult').textContent).toBe('This entry was accepted.');
});

it('explains a request that ended while the page was open', async () => {
  const { $, click } = await open(`#r=${TOKEN}`, (name) => (name === 'get_entry_request' ? row : { ...row, status: 'cancelled' }));
  await click('reqAccept');
  expect($('errTitle').textContent).toBe('This request is no longer available');
  expect($('requestView').hidden).toBe(true);
});

it.each([
  ['accepted', 'reqResult', 'Yeh entry accept ho chuki hai.'],
  ['rejected', 'reqResult', 'Yeh entry reject ho chuki hai.'],
  ['cancelled', 'errTitle', 'Yeh request ab maujood nahi'],
  ['expired', 'errTitle', 'Is request ka waqt khatam ho gaya'],
])('explains a %s request in Roman Urdu', async (status, id, words) => {
  const { $, click } = await open(`#r=${TOKEN}`, () => ({ ...row, status }));
  await click('langUr');
  expect($(id).textContent).toBe(words);
});

it.each([
  ['reqAccept', 'accepted'],
  ['reqReject', 'rejected'],
])('shows the recorded answer on return after the reply to %s was lost', async (button, status) => {
  let current = 'pending';
  const { $, click, returnToTab } = await open(`#r=${TOKEN}`, (name) => {
    if (name === 'get_entry_request') return { ...row, status: current };
    current = status;
    return null;
  });
  await click(button);
  expect($('reqResult').textContent).toContain("wasn't sent");
  await returnToTab();
  expect($('reqResult').textContent).toBe(`This entry was ${status}.`);
  expect($('reqActions').hidden).toBe(true);
});

it('keeps the failure message on return while the request is still unanswered', async () => {
  const { $, click, returnToTab } = await open(`#r=${TOKEN}`, (name) => (name === 'get_entry_request' ? row : null));
  await click('reqAccept');
  await returnToTab();
  expect($('reqResult').textContent).toContain("wasn't sent");
  expect($('reqActions').hidden).toBe(false);
});

it('ignores a refresh that started before the answer and arrives after it', async () => {
  let release = (): void => undefined;
  let loads = 0;
  const { $, click, returnToTab } = await open(`#r=${TOKEN}`, (name) => {
    if (name === 'respond_entry_request') return { ...row, status: 'rejected' };
    loads += 1;
    return loads === 1 ? row : new Promise((resolve) => (release = () => resolve(row)));
  });
  await returnToTab();
  await click('reqReject');
  expect($('reqResult').textContent).toBe('This entry was rejected.');
  release();
  await settle();
  expect($('reqResult').textContent).toBe('This entry was rejected.');
  expect($('reqActions').hidden).toBe(true);
});
