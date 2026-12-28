import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { MockExpense } from '../data/mockExpenses';

const CSV_HEADER = ['Date', 'Time', 'Note', 'Category', 'Amount', 'Source'];

export function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function formatCsvAmount(paisas: number): string {
  const abs = Math.abs(Math.round(paisas));
  const sign = paisas < 0 && abs > 0 ? '-' : '';
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function csvRow(fields: string[]): string {
  return fields.map(escapeCsvField).join(',');
}

export function expensesToCsv(expenses: MockExpense[]): string {
  const rows = expenses
    .filter((e) => !e.deletedAt)
    .map((e) => [
      e.date,
      e.time,
      neutralizeFormula(e.note ?? ''),
      neutralizeFormula(e.category),
      formatCsvAmount(e.amount),
      e.source ?? 'manual',
    ]);

  return [CSV_HEADER, ...rows].map(csvRow).join('\n');
}

export const CSV_BOM = '﻿';

export function expensesToCsvFileContent(expenses: MockExpense[]): string {
  return CSV_BOM + expensesToCsv(expenses);
}

export async function exportExpensesCsv(expenses: MockExpense[]): Promise<void> {
  const file = new File(Paths.cache, 'tabkeep-expenses.csv');
  file.create({ overwrite: true });
  file.write(expensesToCsvFileContent(expenses));

  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
}
