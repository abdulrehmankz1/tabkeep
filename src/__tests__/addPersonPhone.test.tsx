import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';

const mockAddPerson = jest.fn().mockResolvedValue('p-new');
const mockUpdatePerson = jest.fn().mockResolvedValue(undefined);
const mockSafeBack = jest.fn();
const mockReplace = jest.fn();
const mockRequestPermissions = jest.fn();
const mockPresentPicker = jest.fn();
let mockParams: Record<string, string> = {};
const mockPeople = [{ id: 'p1', name: 'Ali', phone: '12345' }];

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { replace: (href: string) => mockReplace(href) },
}));
jest.mock('expo-contacts', () => ({
  requestPermissionsAsync: () => mockRequestPermissions(),
  Contact: { presentPicker: () => mockPresentPicker() },
  ContactField: { FULL_NAME: 'fullName', PHONES: 'phones' },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../lib/navGuard', () => ({
  safeBack: () => mockSafeBack(),
  safeReplace: jest.fn(),
  safePush: jest.fn(),
}));
jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn() },
}));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/SyncStatusPill', () => ({ SyncStatusPill: () => null, SyncDot: () => null }));
jest.mock('../store/usePeopleStore', () => {
  const state = {
    get people() {
      return mockPeople;
    },
    addPerson: (...a: unknown[]) => mockAddPerson(...a),
    updatePerson: (...a: unknown[]) => mockUpdatePerson(...a),
  };
  return { usePeopleStore: (sel: (s: typeof state) => unknown) => sel(state) };
});

import AddPerson from '../../app/add-person';
import { t } from '../i18n';
import { haptics } from '../lib/haptics';
import { useDialogStore } from '../store/useDialogStore';

const TOO_SHORT = t('people.add.phoneTooShort');
const TOO_LONG = t('people.add.phoneTooLong');

function setup() {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<AddPerson />);
  });
  const inputs = () => tree.root.findAllByType(TextInput);
  const name = () => inputs()[0];
  const phone = () => inputs()[1];
  const buttons = () =>
    tree.root.findAll(
      (n) =>
        n.props.accessibilityRole === 'button' &&
        typeof n.props.onPress === 'function' &&
        typeof n.type !== 'string',
    );
  const byLabel = (label: string) => buttons().find((n) => n.props.accessibilityLabel === label);
  const save = () =>
    byLabel(t(mockParams.personId ? 'people.edit.save' : 'people.add.save')) as ReactTestInstance;
  const importBtn = () => byLabel(t('people.add.import')) as ReactTestInstance;
  const texts = () =>
    tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
  const hasText = (s: string) => texts().includes(s);
  return { tree, name, phone, save, importBtn, hasText };
}

type View = ReturnType<typeof setup>;

async function type(v: View, field: 'name' | 'phone', value: string) {
  await act(async () => v[field]().props.onChangeText(value));
}

async function press(node: ReactTestInstance) {
  await act(async () => {
    await node.props.onPress();
    await new Promise<void>((r) => setImmediate(r));
  });
}

describe('Add person phone validation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    useDialogStore.setState({ visible: false, message: '' });
  });

  it('shows too long immediately for a 12-digit 03 number and blocks save', async () => {
    const v = setup();
    await type(v, 'name', 'Sara');
    await type(v, 'phone', '030012345678');
    expect(v.hasText(TOO_LONG)).toBe(true);
    await press(v.save());
    expect(mockAddPerson).not.toHaveBeenCalled();
    expect(haptics.warning).toHaveBeenCalled();
  });

  it.each(['03001234567', '+92 300 1234567', '+1 (415) 555-2671'])(
    'saves %s as typed',
    async (value) => {
      const v = setup();
      await type(v, 'name', 'Sara');
      await type(v, 'phone', value);
      expect(v.hasText(TOO_SHORT) || v.hasText(TOO_LONG)).toBe(false);
      await press(v.save());
      expect(mockAddPerson).toHaveBeenCalledWith('Sara', value);
      expect(mockReplace).toHaveBeenCalledWith('/person/p-new');
    },
  );

  it('shows too short only after blur', async () => {
    const v = setup();
    await type(v, 'name', 'Sara');
    await type(v, 'phone', '0300123');
    expect(v.hasText(TOO_SHORT)).toBe(false);
    await act(async () => v.phone().props.onBlur({}));
    expect(v.hasText(TOO_SHORT)).toBe(true);
  });

  it('shows too short after pressing Save and focuses the phone field', async () => {
    const v = setup();
    const focus = jest.fn();
    (v.phone().instance as unknown as { focus: () => void }).focus = focus;
    await type(v, 'name', 'Sara');
    await type(v, 'phone', '0300123');
    await press(v.save());
    expect(v.hasText(TOO_SHORT)).toBe(true);
    expect(focus).toHaveBeenCalled();
    expect(mockAddPerson).not.toHaveBeenCalled();
  });

  it('clearing the field removes the error and saves without a phone', async () => {
    const v = setup();
    await type(v, 'name', 'Sara');
    await type(v, 'phone', '030012345678');
    expect(v.hasText(TOO_LONG)).toBe(true);
    await type(v, 'phone', '');
    expect(v.hasText(TOO_LONG)).toBe(false);
    await press(v.save());
    expect(mockAddPerson).toHaveBeenCalledWith('Sara', undefined);
  });

  it('edit mode keeps a legacy phone unchanged without error', async () => {
    mockParams = { personId: 'p1' };
    const v = setup();
    expect(v.phone().props.value).toBe('12345');
    await act(async () => v.phone().props.onBlur({}));
    expect(v.hasText(TOO_SHORT) || v.hasText(TOO_LONG)).toBe(false);
    expect(v.hasText(TOO_SHORT)).toBe(false);
    await press(v.save());
    expect(mockUpdatePerson).toHaveBeenCalledWith('p1', { name: 'Ali', phone: '12345' });
    expect(mockSafeBack).toHaveBeenCalled();
  });
});

describe('Add person import from contacts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    useDialogStore.setState({ visible: false, message: '' });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    (console.error as jest.Mock).mockRestore();
  });

  const dialog = () => useDialogStore.getState();

  it('permission denied shows the dialog and does not open the picker', async () => {
    mockRequestPermissions.mockResolvedValue({ granted: false, canAskAgain: true });
    const v = setup();
    await press(v.importBtn());
    expect(dialog().visible).toBe(true);
    expect(dialog().message).toBe(t('people.add.contactsDenied'));
    expect(mockPresentPicker).not.toHaveBeenCalled();
  });

  it('fills name and normalized phone from the picked contact', async () => {
    mockRequestPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPresentPicker.mockResolvedValue({
      getDetails: jest.fn().mockResolvedValue({
        fullName: 'Bilal Khan',
        phones: [{ number: '0300 1234567' }],
      }),
    });
    const v = setup();
    await press(v.importBtn());
    expect(v.name().props.value).toBe('Bilal Khan');
    expect(v.phone().props.value).toBe('03001234567');
    expect(v.hasText(TOO_SHORT) || v.hasText(TOO_LONG)).toBe(false);
    expect(dialog().visible).toBe(false);
  });

  it('contact without phone shows the noPhone dialog', async () => {
    mockRequestPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPresentPicker.mockResolvedValue({
      getDetails: jest.fn().mockResolvedValue({ fullName: 'No Phone', phones: [] }),
    });
    const v = setup();
    await press(v.importBtn());
    expect(v.name().props.value).toBe('No Phone');
    expect(dialog().message).toBe(t('people.add.noPhone'));
  });

  it('shows importFailed when requesting permission throws', async () => {
    mockRequestPermissions.mockRejectedValue(new Error('boom'));
    const v = setup();
    await press(v.importBtn());
    expect(dialog().message).toBe(t('people.add.importFailed'));
  });

  it('shows importFailed when the picker throws', async () => {
    mockRequestPermissions.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPresentPicker.mockRejectedValue(new Error('boom'));
    const v = setup();
    await press(v.importBtn());
    expect(dialog().message).toBe(t('people.add.importFailed'));
  });
});
