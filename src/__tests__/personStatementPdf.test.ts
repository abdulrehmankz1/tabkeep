import { MockPerson, PersonEntry } from '../data/mockPeople';
import { calculateBalance } from '../lib/balance';
import { buildStatementHtml, MAX_STATEMENT_ROWS, sharePersonStatementPdf } from '../lib/personStatementPdf';

const mockPrint = jest.fn();
const mockShare = jest.fn();

jest.mock('expo-print', () => ({ printToFileAsync: (...a: unknown[]) => mockPrint(...a) }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: (...a: unknown[]) => mockShare(...a),
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    exists = false;
    constructor(...parts: unknown[]) {
      this.uri = parts.join('/');
    }
    copy() {}
    delete() {}
  },
}));


const fmt = (p: number) => `R${p}`;
const opts = { generatedOn: '1 Jan 2026', currencyLabelFormatter: fmt };

function entry(id: string, amount: number, direction: 'gave' | 'received', occurredAt: number, note?: string): PersonEntry {
  return { id, amount, direction, note, date: `D${id}`, time: `T${id}`, occurredAt };
}

function person(entries: PersonEntry[], extra: Partial<MockPerson> = {}): MockPerson {
  return { id: 'p', name: 'Basit', phone: '0300', entries, ...extra };
}

describe('buildStatementHtml', () => {
  it('computes running balance in paisas including 0.01', () => {
    const html = buildStatementHtml(person([entry('1', 1, 'gave', 1), entry('2', 2, 'gave', 2), entry('3', 1, 'received', 3)]), opts);
    expect(html).toContain('R1</td>');
    expect(html).toContain('R3</td>');
    expect(html).toContain('R2</td>');
  });

  it('final running balance equals calculateBalance', () => {
    const entries = [entry('1', 12345, 'gave', 1), entry('2', 99, 'received', 2), entry('3', 5000, 'received', 3)];
    const html = buildStatementHtml(person(entries), opts);
    const balances = [...html.matchAll(/<td class="num (?:positive|negative|settled)">([^<]*)<\/td>/g)].map((m) => m[1]);
    expect(balances[balances.length - 1]).toBe(fmt(calculateBalance(entries)));
    expect(html).toContain(`has to pay ${fmt(calculateBalance(entries))}`);
  });

  it('shows owe text when negative', () => {
    const html = buildStatementHtml(person([entry('1', 500, 'received', 1)]), opts);
    expect(html).toContain('will receive R500');
  });

  it('shows Settled when balanced', () => {
    const html = buildStatementHtml(person([entry('1', 500, 'received', 1), entry('2', 500, 'gave', 2)]), opts);
    expect(html).toContain('Settled');
    expect(html).not.toContain('will receive');
    expect(html).not.toContain('has to pay');
  });

  it('escapes HTML in names and notes', () => {
    const html = buildStatementHtml(person([entry('1', 1, 'gave', 1, '<script>alert(1)</script>')], { name: '<script>x</script>' }), opts);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });

  it('carries the reminder and owner name, escaped', () => {
    const html = buildStatementHtml(person([entry('1', 1, 'gave', 1)]), { ...opts, ownerName: 'A<b>', message: 'Pay <now>' });
    expect(html).toContain('Account with A&lt;b&gt;');
    expect(html).toContain('Pay &lt;now&gt;');
  });

  it('handles empty entries', () => {
    const html = buildStatementHtml(person([]), opts);
    expect(html).toContain('No entries yet');
    expect(html).toContain('Settled');
  });

  it('excludes deleted entries', () => {
    const deleted = { ...entry('2', 700, 'gave', 2, 'gone'), deletedAt: 5 } as PersonEntry;
    const html = buildStatementHtml(person([entry('1', 100, 'gave', 1), deleted]), opts);
    expect(html).not.toContain('gone');
    expect(html).not.toContain('R700');
    expect(html).toContain('has to pay R100');
  });

  it('sorts oldest to newest', () => {
    const html = buildStatementHtml(person([entry('c', 1, 'gave', 30, 'third'), entry('a', 1, 'gave', 10, 'first'), entry('b', 1, 'gave', 20, 'second')]), opts);
    expect(html.indexOf('first')).toBeLessThan(html.indexOf('second'));
    expect(html.indexOf('second')).toBeLessThan(html.indexOf('third'));
  });

  it('uses dash for missing notes and dir=auto for text cells', () => {
    const html = buildStatementHtml(person([entry('1', 1, 'gave', 1), entry('2', 1, 'gave', 2, 'سلام')]), opts);
    expect(html).toContain('<td dir="auto">&mdash;</td>');
    expect(html).toContain('<td dir="auto">سلام</td>');
  });
});

describe('statement row cap', () => {
  it('keeps latest rows but totals and balance cover all entries', () => {
    const count = MAX_STATEMENT_ROWS + 3;
    const entries = Array.from({ length: count }, (_, i) => entry(String(i), 1, 'gave', i + 1, `n${i}`));
    const html = buildStatementHtml(person(entries), opts);
    expect(html).not.toContain('>n0<');
    expect(html).toContain(`n${count - 1}`);
    expect(html).toContain(`Latest ${MAX_STATEMENT_ROWS} of ${count} entries shown`);
    expect(html).toContain(`has to pay ${fmt(count)}`);
  });
});

describe('sharePersonStatementPdf', () => {
  it('prints and shares a pdf', async () => {
    mockPrint.mockResolvedValue({ uri: 'file:///tmp/x.pdf' });
    await sharePersonStatementPdf(person([entry('1', 100, 'gave', 1)]));
    expect(mockPrint).toHaveBeenCalledWith({ html: expect.stringContaining('Account statement') });
    expect(mockShare).toHaveBeenCalledWith(
      expect.stringContaining('.pdf'),
      expect.objectContaining({ mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }),
    );
  });
});
