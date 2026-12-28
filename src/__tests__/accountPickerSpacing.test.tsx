import { createElement } from 'react';
import { StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';

jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/motion/useSystemReduceMotion', () => ({
  useSystemReduceMotion: () => true,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { AccountPickerSheet } from '../components/accounts/AccountPickerSheet';
import { useAccountsStore } from '../store/useAccountsStore';
import { spacing } from '../theme';

function account(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name,
    kind: 'bank',
    icon: 'wallet',
    color: '#8FB3E0',
    openingBalance: 0,
    balanceStartAt: 0,
    isDefault: false,
    archived: false,
    sortOrder: 0,
    createdAt: 0,
    ...extra,
  };
}

describe('AccountPickerSheet row spacing', () => {
  it('gives every row, including Add account, the card side padding', async () => {
    useAccountsStore.setState({
      accounts: [account('cash', 'Cash', { isDefault: true }), account('hbl', 'HBL')],
      transfers: [],
      links: new Map(),
      hydrated: true,
    } as never);
    let r!: ReturnType<typeof create>;
    await act(async () => {
      r = create(
        createElement(AccountPickerSheet, {
          visible: true,
          onClose: () => undefined,
          onSelect: () => undefined,
          onAddAccount: () => undefined,
          selectedId: 'cash',
        }),
      );
    });
    for (const id of ['account-option-cash', 'account-option-hbl', 'account-option-add']) {
      const node = r.root.findAll(
        (n) => n.props.testID === id && typeof n.props.style === 'function',
      )[0];
      expect(node).toBeDefined();
      const style = StyleSheet.flatten(node.props.style({ pressed: false }));
      expect(style.paddingHorizontal).toBe(spacing.md);
    }
  });
});
