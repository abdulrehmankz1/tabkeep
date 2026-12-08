import AsyncStorage from '@react-native-async-storage/async-storage';
import { MOCK_EXPENSES } from '../data/mockExpenses';
import { MOCK_PEOPLE } from '../data/mockPeople';
import { fetchAllExpenses, permanentlyDeleteExpense } from './repositories/expenses';
import { fetchAllPeople, permanentlyDeletePerson } from './repositories/people';

const DEMO_REMOVED_KEY = 'tabkeep-demo-data-removed';

const amountsKey = (amounts: number[]) => [...amounts].sort((a, b) => a - b).join(',');

// Older builds seeded the full demo set on first launch; remove it once, and only when every demo row is still present.
export async function removeDemoData(): Promise<void> {
  try {
    if (await AsyncStorage.getItem(DEMO_REMOVED_KEY)) return;
  } catch {
    return;
  }

  const expenses = await fetchAllExpenses();
  const expenseKey = (e: { note: string; category: string; amount: number }) => `${e.note}|${e.category}|${e.amount}`;
  const expenseMatches = new Map<string, string>();
  for (const e of expenses) {
    if (e.deletedAt === undefined && !expenseMatches.has(expenseKey(e))) expenseMatches.set(expenseKey(e), e.id);
  }
  const demoExpenseKeys = MOCK_EXPENSES.map(expenseKey);
  if (demoExpenseKeys.every((k) => expenseMatches.has(k))) {
    for (const k of demoExpenseKeys) await permanentlyDeleteExpense(expenseMatches.get(k)!);
  }

  const people = await fetchAllPeople();
  const personMatches = new Map<string, string>();
  for (const p of people) {
    if (p.deletedAt === undefined && !personMatches.has(p.name)) personMatches.set(p.name, p.id);
  }
  const demoPeople = MOCK_PEOPLE.filter((m) => {
    const id = personMatches.get(m.name);
    const p = people.find((x) => x.id === id);
    return !!p && amountsKey(p.entries.map((x) => x.amount)) === amountsKey(m.entries.map((x) => x.amount));
  });
  if (demoPeople.length === MOCK_PEOPLE.length) {
    for (const m of demoPeople) await permanentlyDeletePerson(personMatches.get(m.name)!);
  }

  try {
    await AsyncStorage.setItem(DEMO_REMOVED_KEY, '1');
  } catch {}
}
