import { createElement } from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import ExportReport from '../../app/export-report';
import { SpendHero } from '../components/home/SpendHero';
import type { MockExpense } from '../data/mockExpenses';
import type { IncomeItem } from '../lib/incomeTotals';
import { useExpensesStore } from '../store/useExpensesStore';
import { useIncomeStore } from '../store/useIncomeStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { useSettingsStore } from '../store/useSettingsStore';

let mockParams: Record<string, string> = {};
const mockEnable = jest.fn(async () => true);
const mockShare = jest.fn(async (..._args: unknown[]) => undefined);

jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({ safeBack: jest.fn(), safePush: jest.fn() }));
jest.mock('../lib/monthlyReminder', () => ({
  enableMonthlyReminder: () => mockEnable(),
  disableMonthlyReminder: jest.fn(),
}));
jest.mock('../lib/financeReportExport', () => ({
  shareReport: (...args: unknown[]) => mockShare(...args),
  downloadReport: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/DatePickerSheet', () => ({ DatePickerSheet: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => false,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

function render(el: React.ReactElement): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

const node = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string')[0];

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 28, 12));
  mockParams = {};
  mockShare.mockClear();
  mockEnable.mockClear();
  useSettingsStore.setState({
    reportPeople: false,
    reportIncome: false,
    monthlyReminder: null,
    language: 'en',
  });
  usePeopleStore.setState({ people: [] });
  useExpensesStore.setState({
    expenses: [{ id: 'e', date: '2026-11-05', amount: -50_000, category: 'Food', note: '' }] as MockExpense[],
  });
  useIncomeStore.setState({
    incomes: [{ id: 'i', date: '2026-11-01', amount: 20_000, category: 'Salary' }] as IncomeItem[],
  });
});

afterEach(() => {
  jest.useRealTimers();
});

it('opens on last month from the reminder and shows the loss once income is on', () => {
  mockParams = { preset: 'lastMonth' };
  const r = render(createElement(ExportReport));
  expect(mockEnable).toHaveBeenCalledTimes(1);
  expect(node(r, 'export-from').props.value).toBe('1 Nov 2026');
  expect(node(r, 'export-to').props.value).toBe('30 Nov 2026');
  expect(node(r, 'export-net')).toBeUndefined();
  act(() => {
    node(r, 'export-income').props.onChange(true);
  });
  expect(node(r, 'export-net').props).toMatchObject({ title: 'Loss' });
  expect(node(r, 'export-net').props.value).toContain('300');
  act(() => r.unmount());
});

it('blocks export for an empty period and shares a filled one', async () => {
  const r = render(createElement(ExportReport));
  expect(node(r, 'export-share').props.disabled).toBe(true);
  act(() => node(r, 'export-preset-lastMonth').props.onPress());
  expect(node(r, 'export-share').props.disabled).toBe(false);
  await act(async () => node(r, 'export-share').props.onPress());
  expect(mockShare).toHaveBeenCalledTimes(1);
  expect(mockShare.mock.calls[0][1]).toBe('pdf');
  act(() => r.unmount());
});

it('shows the real amount on the very first frame', () => {
  const r = render(
    createElement(SpendHero, { month: 'December', monthTotal: 1_234_500, todayTotal: 0, onPress: jest.fn() }),
  );
  expect(JSON.stringify(r.toJSON())).toContain('12,345');
  act(() => r.unmount());
});
