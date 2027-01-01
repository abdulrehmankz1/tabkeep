import { act, create, ReactTestRenderer } from 'react-test-renderer';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockInitialUrl: string | null = null;
let mockListeners: ((event: { url: string }) => void)[] = [];

jest.mock('expo-router', () => {
  function Stack({ children }: any) {
    return children;
  }
  function Protected({ guard, children }: any) {
    return guard ? children : null;
  }
  return {
    Stack: Object.assign(Stack, { Protected, Screen: () => null }),
    router: { push: (href: string) => mockPush(href), replace: (href: string) => mockReplace(href) },
  };
});
jest.mock('expo-linking', () => ({
  getInitialURL: () => Promise.resolve(mockInitialUrl),
  addEventListener: (_type: string, listener: any) => {
    mockListeners.push(listener);
    return { remove: () => undefined };
  },
}));
jest.mock('@expo-google-fonts/inter', () => ({ useFonts: () => [true] }));
jest.mock('@expo-google-fonts/noto-nastaliq-urdu/400Regular', () => ({}));
jest.mock('@expo-google-fonts/noto-nastaliq-urdu/600SemiBold', () => ({}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-notifications', () => ({ useLastNotificationResponse: () => null }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('react-native-safe-area-context', () => ({
  initialWindowMetrics: null,
  SafeAreaProvider: ({ children }: any) => children,
}));
jest.mock('../components/AnimatedSplash', () => ({ AnimatedSplash: () => null }));
jest.mock('../components/ConfirmDialog', () => ({ ConfirmDialog: () => null }));
jest.mock('../components/ui/Snackbar', () => ({ Snackbar: () => null }));
jest.mock('../db', () => ({ getDatabaseSetupError: () => null }));
jest.mock('../db/seed', () => ({ removeDemoData: async () => undefined }));
jest.mock('../lib/applyGlobalFont', () => ({ applyGlobalFont: jest.fn() }));
jest.mock('../lib/monthlyReminder', () => ({
  isMonthlyReportResponse: () => false,
  refreshMonthlyReminder: async () => undefined,
  showNotificationsInForeground: jest.fn(),
}));
jest.mock('../lib/shareLink', () => ({ SHARE_BASE_URL: 'https://share.test', isShareAvailable: () => true }));
jest.mock('../store/financeHydration', () => ({
  hydrateFinance: async () => undefined,
  watchFinanceSync: () => () => undefined,
}));
jest.mock('../store/useAppFlowStore', () => ({
  useAppFlowStore: Object.assign(
    jest.requireActual('zustand').create(() => ({ isSignedIn: false, passwordRecovery: false, authReady: true })),
    { persist: { hasHydrated: () => true, onFinishHydration: () => () => undefined } },
  ),
}));
jest.mock('../store/useExpensesStore', () => ({ useExpensesStore: jest.requireActual('zustand').create(() => ({ hydrate: async () => undefined })) }));
jest.mock('../store/usePeopleStore', () => ({ usePeopleStore: jest.requireActual('zustand').create(() => ({ hydrate: async () => undefined })) }));
jest.mock('../store/useLogSheetsStore', () => ({ useLogSheetsStore: jest.requireActual('zustand').create(() => ({ hydrate: async () => undefined })) }));

import { Stack } from 'expo-router';
import RootLayout from '../../app/_layout';
import { useAppFlowStore } from '../store/useAppFlowStore';

const TOKEN = 'c'.repeat(48);
const LINK = `tabkeep://entry-request?token=${TOKEN}`;
const ROUTE = `/entry-request?token=${TOKEN}`;

let tree: ReactTestRenderer;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));
const flow = async (patch: object) => {
  act(() => (useAppFlowStore as any).setState(patch));
  await settle();
};
const screens = () => tree.root.findAllByType(Stack.Screen as any).map((n) => n.props.name);

async function launch(url: string | null) {
  mockInitialUrl = url;
  await act(async () => {
    tree = create(<RootLayout />);
  });
  await settle();
}

beforeEach(() => {
  mockPush.mockClear();
  mockReplace.mockClear();
  mockListeners = [];
  (useAppFlowStore as any).setState({ isSignedIn: false, passwordRecovery: false, authReady: true });
});
afterEach(() => act(() => tree.unmount()));

it('keeps the request behind sign-in, then continues to it once', async () => {
  await launch(LINK);
  expect(screens()).toEqual(['(auth)']);
  expect(mockPush).not.toHaveBeenCalled();
  await flow({ isSignedIn: true });
  expect(screens()).toContain('entry-request');
  expect(mockPush.mock.calls).toEqual([[ROUTE]]);
  await flow({ isSignedIn: false });
  await flow({ isSignedIn: true });
  expect(mockPush).toHaveBeenCalledTimes(1);
});

it('continues to a link tapped while the sign-in screen is showing', async () => {
  await launch(null);
  act(() => mockListeners.forEach((listener) => listener({ url: LINK })));
  await flow({ isSignedIn: true });
  expect(mockPush.mock.calls).toEqual([[ROUTE]]);
});

it('waits for a password reset to finish', async () => {
  await launch(LINK);
  await flow({ isSignedIn: true, passwordRecovery: true });
  expect(mockPush).not.toHaveBeenCalled();
  await flow({ passwordRecovery: false });
  expect(mockPush.mock.calls).toEqual([[ROUTE]]);
});

it('signs in normally when there was no request link', async () => {
  await launch(null);
  await flow({ isSignedIn: true });
  expect(mockPush).not.toHaveBeenCalled();
});
