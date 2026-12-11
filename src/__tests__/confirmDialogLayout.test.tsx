import { createElement } from 'react';
import { StyleSheet } from 'react-native';
import { act, create } from 'react-test-renderer';

jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../lib/haptics', () => ({ haptics: { tap: jest.fn(), warning: jest.fn() } }));

import { ConfirmDialog, dialogWidth, shouldStackButtons } from '../components/ConfirmDialog';
import { darkColors } from '../theme';
import { useDialogStore } from '../store/useDialogStore';

function renderDialog(confirmText: string) {
  let tree!: ReturnType<typeof create>;
  act(() => {
    useDialogStore.getState().show({
      title: 'Switch account?',
      message: 'Body',
      confirmText,
      destructive: true,
      onConfirm: () => {},
    });
    tree = create(createElement(ConfirmDialog));
  });
  return tree;
}

function rowStyle(tree: ReturnType<typeof create>) {
  const row = tree.root.findAll((n) => {
    const s = StyleSheet.flatten(n.props.style);
    return typeof n.type === 'string' && !!s && 'flexDirection' in s && s.gap !== undefined;
  })[0];
  return StyleSheet.flatten(row.props.style);
}

describe('ConfirmDialog layout', () => {
  it('stacks for long labels or narrow widths only', () => {
    expect(shouldStackButtons(['Cancel', 'Delete and sign in'], 400)).toBe(true);
    expect(shouldStackButtons(['Cancel', 'Delete'], 400)).toBe(false);
    expect(shouldStackButtons(['Cancel', 'Delete'], 320)).toBe(true);
  });

  it('puts the confirm button above cancel with a 12 gap for long labels', () => {
    const style = rowStyle(renderDialog('Delete and sign in'));
    expect(style.flexDirection).toBe('column-reverse');
    expect(style.gap).toBe(12);
  });

  it('keeps side-by-side buttons for short labels', () => {
    expect(rowStyle(renderDialog('Delete')).flexDirection).toBe('row');
  });

  it('renders a filled danger confirm and a secondary cancel, both at least 48 high', () => {
    const tree = renderDialog('Delete');
    const host = (id: string) =>
      StyleSheet.flatten(tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id)[0].props.style);
    const confirm = host('dialog-confirm');
    const cancel = host('dialog-cancel');
    expect(confirm.backgroundColor).toBe(darkColors.moneyOut);
    expect(cancel.borderColor).toBe(darkColors.textPrimary);
    expect(confirm.minHeight).toBeGreaterThanOrEqual(48);
    expect(cancel.minHeight).toBeGreaterThanOrEqual(48);
  });

  it('caps the card width at 360 with a 20 margin each side', () => {
    expect(dialogWidth(320)).toBe(280);
    expect(dialogWidth(800)).toBe(360);
  });
});
