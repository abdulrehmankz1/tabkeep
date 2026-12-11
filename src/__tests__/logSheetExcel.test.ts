import * as XLSX from 'xlsx';
import { emptyLogRow, LogSheet } from '../lib/logSheet';
import { addCustomColumn, DEFAULT_COLUMNS } from '../lib/logSheetColumns';
import { logSheetsToWorkbook, logSheetToWorkbook } from '../lib/logSheetExcel';
import { columnName, excelDateSerial, uniqueSheetName } from '../lib/xlsxWriter';

const columns = addCustomColumn(DEFAULT_COLUMNS, 'Oil', 'number');
const oilId = columns.custom[0].id;

const sheet: LogSheet = {
  id: 's1',
  title: 'Gen A',
  month: '2026-03',
  createdAt: 0,
  updatedAt: 0,
  columns,
  rows: [
    { ...emptyLogRow('2026-03-05'), rhPresent: 44525.92, rhDiff: 0.1, kwhPresent: 4460.5, diesel: 0.1, remarks: 'oil & <top up>', extra: { [oilId]: 1.25 } },
    { ...emptyLogRow('2026-03-06'), rhDiff: 0.2, diesel: 0.2, cost: 4460.5, extra: { [oilId]: 2 } },
  ],
};

const read = (bytes: Uint8Array) => XLSX.read(bytes, { type: 'array', cellDates: false, cellStyles: true });
const rowsOf = (ws: XLSX.WorkSheet) => XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null });

describe('logSheetExcel', () => {
  it('writes a single tab with labels, exact numbers, dates and totals', () => {
    const wb = read(logSheetToWorkbook(sheet));
    expect(wb.SheetNames).toEqual(['Gen A Mar 2026']);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = rowsOf(ws);
    expect(rows[0]).toEqual(['Date', 'Present R/H', 'Previous R/H', 'Difference', 'Present amount', 'Previous amount', 'Difference', 'Benefit', 'Maintenance', 'Cost', 'Remarks', 'Oil']);
    expect(rows[1].slice(1)).toEqual([44525.92, null, 0.1, 4460.5, null, null, 0.1, null, null, 'oil & <top up>', 1.25]);
    expect(ws.A2.t).toBe('n');
    expect(ws.A2.v).toBe(46086);
    expect(ws.A2.z).toBe('dd\\-mm\\-yy');
    expect(XLSX.SSF.format(ws.A2.z as string, ws.A2.v as number)).toBe('05-03-26');
    // Totals: readings are not summed; differences, amounts and custom numbers are.
    expect(rows[3]).toEqual(['Total', null, null, 0.3, null, null, 0, 0.3, 0, 4460.5, null, 3.25]);
    expect(ws.D4.f).toBe('SUM(D2:D3)');
    expect(ws['!cols']?.length).toBe(12);
  });

  it('exports all sheets with a combined tab and unique tab names', () => {
    const other: LogSheet = { ...sheet, id: 's2', title: 'Gen A', rows: [{ ...emptyLogRow('2026-03-07'), cost: 10 }] };
    const wb = read(logSheetsToWorkbook([sheet, other]));
    expect(wb.SheetNames).toEqual(['All', 'Gen A Mar 2026', 'Gen A Mar 2026 (2)']);
    const all = rowsOf(wb.Sheets.All);
    expect(all[0].slice(0, 3)).toEqual(['Sheet', 'Month', 'Date']);
    expect(all[3].slice(0, 2)).toEqual(['Gen A', 'March 2026']);
    expect(all[4][0]).toBe('Total');
    expect(all[4][11]).toBe(4470.5);
  });

  it('sanitizes sheet names and helpers', () => {
    const taken = new Set<string>();
    expect(uniqueSheetName('a/b:c*?[x]', taken)).toBe('a b c x');
    expect(uniqueSheetName('x'.repeat(40), taken)).toHaveLength(31);
    expect(uniqueSheetName('x'.repeat(40), taken)).toBe(`${'x'.repeat(27)} (2)`);
    expect(columnName(0)).toBe('A');
    expect(columnName(27)).toBe('AB');
    expect(excelDateSerial('1900-03-01')).toBe(61);
    expect(excelDateSerial('bad')).toBeNull();
  });
});
