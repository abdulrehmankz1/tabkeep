import { createElement, ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

const { readSource } = require('./fixtures/readSource.cjs') as {
  readSource: (...parts: string[]) => string;
};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({}),
  router: { replace: jest.fn() },
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({
  safePush: jest.fn(),
  safeBack: jest.fn(),
  safeReplace: jest.fn(),
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => {
  const { View: RNView } = require('react-native');
  return {
    SafeAreaView: RNView,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

import Bin from '../../app/bin';
import { FinanceBinSections } from '../components/bin/FinanceBin';
import { PeopleListRow, peopleListRowStyles } from '../components/people/PeopleListRow';
import { IncomeVsSpentCard } from '../components/reports/IncomeVsSpentCard';
import { IconButton } from '../components/ui/IconButton';
import { COMPACT_SUMMARY, SummaryCard } from '../components/ui/SummaryCard';
import { formatAmount } from '../lib/money';
import { useExpensesStore } from '../store/useExpensesStore';
import { usePeopleStore } from '../store/usePeopleStore';
import { spacing } from '../theme';

const NOW = new Date(2026, 11, 15, 12, 0).getTime();
const mounted: ReactTestRenderer[] = [];

function render(el: ReactElement): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  mounted.push(r);
  return r;
}

function textOf(node: ReactTestInstance): string {
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
}

function texts(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).map(textOf);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  act(() => {
    for (const r of mounted.splice(0)) r.unmount();
  });
  jest.useRealTimers();
});

describe('hero cards share the list-row gutter', () => {
  it('compact summary cards use the 16dp row padding on both sides', () => {
    expect(COMPACT_SUMMARY.paddingHorizontal).toBe(spacing.md);
    const r = render(
      createElement(SummaryCard, {
        testID: 'card',
        layout: 'compact',
        leading: createElement(View),
        eyebrow: 'Total available',
        valuePrefix: 'Rs.',
        value: '100',
      }),
    );
    const card = r.root.findAll((n) => n.props.testID === 'card' && typeof n.type === 'string')[0];
    expect(StyleSheet.flatten(card.props.style).paddingHorizontal).toBe(spacing.md);
  });
});

const bin = {
  accounts: [],
  transfers: [
    {
      id: 't1',
      fromAccountId: 'a1',
      toAccountId: 'a2',
      amount: 1_200_000,
      deletedAt: NOW,
    },
  ],
  incomes: [{ id: 'i1', category: 'Gift', note: '', amount: 200_000, deletedAt: NOW }],
  goals: [],
  entries: [],
  count: 2,
  accountNames: new Map([
    ['a1', 'HBL'],
    ['a2', 'JazzCash'],
  ]),
  goalNames: new Map(),
};

describe('bin rows', () => {
  function renderFinanceBin() {
    return render(createElement(FinanceBinSections, { bin: bin as never, startIndex: 0 }));
  }

  it('shows the income category icon, not a generic wallet', () => {
    const r = renderFinanceBin();
    const tiles = r.root.findAll((n) => typeof n.type !== 'string' && n.props.icon === 'gift');
    expect(tiles.length).toBeGreaterThan(0);
    expect(r.root.findAll((n) => typeof n.type !== 'string' && n.props.icon === 'wallet')).toHaveLength(0);
  });

  it('uses icon-sized actions with the trash glyph on the row gutter', () => {
    const r = renderFinanceBin();
    const buttons = r.root.findAllByType(IconButton);
    const restore = buttons.filter((b) => b.props.accessibilityLabel.startsWith('Restore'));
    const trash = buttons.filter((b) => b.props.icon === 'trash');
    expect(restore).toHaveLength(2);
    expect(trash).toHaveLength(2);
    expect(texts(r)).not.toContain('Restore');
    const t = trash[0];
    const actions = t.parent!.parent!;
    const size = t.props.size;
    const glyph = t.props.iconSize;
    expect(size).toBeLessThan(48);
    expect(StyleSheet.flatten(actions.props.style).marginRight).toBe(-(size - glyph) / 2);
  });

  it('keeps titles on one line', () => {
    const r = renderFinanceBin();
    const title = r.root.findAllByType(Text).find((n) => textOf(n) === 'HBL → JazzCash');
    expect(title!.props.numberOfLines).toBe(1);
  });

  it('shows the amount on expense rows too', () => {
    useExpensesStore.setState({
      expenses: [
        { id: 'e1', note: 'Lunch', icon: 'food', amount: 80_000, deletedAt: NOW, category: 'Food' },
      ],
      purgeExpiredBinItems: jest.fn().mockResolvedValue(undefined),
    } as never);
    usePeopleStore.setState({
      people: [],
      purgeExpiredBinItems: jest.fn().mockResolvedValue(undefined),
    } as never);
    const r = render(createElement(Bin));
    expect(texts(r).some((s) => s.startsWith(`${formatAmount(80_000)} · `))).toBe(true);
  });
});

describe('people list rows', () => {
  function renderRow() {
    return render(
      createElement(PeopleListRow, {
        index: 0,
        name: 'Khalid Ahmed',
        balance: 325_000,
        lastActivity: '25 Nov',
        onPress: () => undefined,
        onRemind: () => undefined,
      }),
    );
  }

  it('uses the 40dp tile size and the 16dp right gutter', () => {
    const r = renderRow();
    const avatar = r.root.findAll((n) => typeof n.type !== 'string' && n.props.name === 'Khalid Ahmed' && n.props.size !== undefined)[0];
    expect(avatar.props.size).toBe(40);
    expect(StyleSheet.flatten(peopleListRowStyles.wrapRemind).paddingRight).toBe(spacing.md);
  });

  it('never cuts the last-entry date and keeps the name on one line', () => {
    const r = renderRow();
    const name = r.root.findAllByType(Text).find((n) => textOf(n) === 'Khalid Ahmed');
    expect(name!.props.numberOfLines).toBe(1);
    const meta = r.root.findAllByType(Text).find((n) => textOf(n).startsWith('Last entry'));
    expect(meta!.props.numberOfLines).toBe(2);
    expect(textOf(meta!)).toBe('Last entry 25 Nov');
  });
});

describe('signed amounts in the new screens', () => {
  it('writes the net as sign, space, amount with a true minus', () => {
    const lose = render(createElement(IncomeVsSpentCard, { income: 0, spent: 40_000 }));
    const net = lose.root.findAll((n) => n.props.testID === 'income-vs-spent-net')[0];
    expect(textOf(net)).toBe(`− ${formatAmount(40_000)}`);
    const gain = render(createElement(IncomeVsSpentCard, { income: 40_000, spent: 0 }));
    const up = gain.root.findAll((n) => n.props.testID === 'income-vs-spent-net')[0];
    expect(textOf(up)).toBe(`+ ${formatAmount(40_000)}`);
  });

  it('account detail uses the true minus for a negative balance', () => {
    const src = readSource('app', 'account', '[id].tsx');
    expect(src).not.toMatch(/parts\.negative \? '-'/);
    expect(src).toMatch(/parts\.negative \? '−'/);
  });
});

describe('profile email', () => {
  it('ellipsizes at the tail so the last character is never clipped', () => {
    const src = readSource('app', '(tabs)', 'account.tsx');
    expect(src).not.toContain('ellipsizeMode="middle"');
  });
});
