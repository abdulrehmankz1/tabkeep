import { createElement } from 'react';
import { TextInput } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

const mockFocusCallbacks: Array<() => void | (() => void)> = [];
const mockCleanups: Array<() => void> = [];

jest.mock('expo-router', () => {
  const react = require('react');
  return {
    router: { replace: jest.fn(), push: jest.fn() },
    useFocusEffect: (cb: () => void | (() => void)) => {
      react.useEffect(() => {
        const cleanup = cb();
        if (typeof cleanup === 'function') mockCleanups.push(cleanup);
        mockFocusCallbacks.push(cb);
      }, []);
    },
  };
});
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/Wordmark', () => ({
  ...jest.requireActual('../components/Wordmark'),
  BrandMark: () => null,
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('../lib/navGuard', () => ({ safePush: jest.fn(), safeReplace: jest.fn(), safeBack: jest.fn() }));
jest.mock('../lib/haptics', () => ({ haptics: { tap: jest.fn(), success: jest.fn(), warning: jest.fn() } }));
jest.mock('../store/useAppFlowStore', () => {
  const state = {
    signIn: jest.fn(),
    signUp: jest.fn(),
    signOut: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
    updatePassword: jest.fn(),
    passwordRecovery: true,
  };
  return { useAppFlowStore: (sel: (s: typeof state) => unknown) => sel(state) };
});

import SignIn from '../../app/(auth)/sign-in';
import SignUp from '../../app/(auth)/sign-up';
import ForgotPassword from '../../app/(auth)/forgot-password';
import ResetPassword from '../../app/(auth)/reset-password';
import {
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  sanitizeEmailInput,
  sanitizeNameInput,
} from '../components/auth/AuthKit';

function render(Screen: () => React.JSX.Element) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(createElement(Screen));
  });
  return tree;
}

function inputs(tree: ReactTestRenderer) {
  return tree.root.findAllByType(TextInput);
}

function type(input: ReturnType<typeof inputs>[number], text: string) {
  act(() => {
    input.props.onChangeText(text);
  });
}

function blur() {
  act(() => {
    mockCleanups.splice(0).forEach((fn) => fn());
  });
}

beforeAll(() => {
  jest.useFakeTimers();
});

afterAll(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

beforeEach(() => {
  mockFocusCallbacks.length = 0;
  mockCleanups.length = 0;
});

describe('auth input sanitizing', () => {
  it('strips whitespace and newlines from email and caps length', () => {
    expect(sanitizeEmailInput('  a b@c.com\n\tmore\r\n')).toBe('ab@c.commore');
    expect(sanitizeEmailInput('x'.repeat(500))).toHaveLength(EMAIL_MAX_LENGTH);
  });

  it('collapses newlines in names and caps length', () => {
    expect(sanitizeNameInput('Ali\nKhan')).toBe('Ali Khan');
    expect(sanitizeNameInput('n'.repeat(200))).toHaveLength(NAME_MAX_LENGTH);
  });

  it('makes sign-in inputs single line, compact and sanitized', () => {
    const tree = render(SignIn);
    const [email, password] = inputs(tree);
    expect(email.props.multiline).toBe(false);
    expect(email.props.scrollEnabled).toBe(false);
    expect(email.props.numberOfLines).toBe(1);
    expect(email.props.autoCorrect).toBe(false);
    expect(email.props.autoCapitalize).toBe('none');
    expect(email.props.keyboardType).toBe('email-address');
    expect(email.props.maxLength).toBe(EMAIL_MAX_LENGTH);
    expect(password.props.maxLength).toBe(PASSWORD_MAX_LENGTH);
    expect(password.props.multiline).toBe(false);

    type(email, ' me@x.com\nlog line 2\nlog line 3 ');
    expect(inputs(tree)[0].props.value).toBe('me@x.comlogline2logline3');
    type(inputs(tree)[0], 'y'.repeat(1000));
    expect(inputs(tree)[0].props.value).toHaveLength(EMAIL_MAX_LENGTH);
  });

  it('limits sign-up name to 80 single-line characters', () => {
    const tree = render(SignUp);
    const [name] = inputs(tree);
    expect(name.props.maxLength).toBe(NAME_MAX_LENGTH);
    expect(name.props.multiline).toBe(false);
    type(name, 'a\nb');
    expect(inputs(tree)[0].props.value).toBe('a b');
  });
});

describe('auth form reset on blur', () => {
  it('clears sign-in fields after a blur', () => {
    const tree = render(SignIn);
    type(inputs(tree)[0], 'me@x.com');
    type(inputs(tree)[1], 'secret123');
    expect(inputs(tree)[0].props.value).toBe('me@x.com');
    blur();
    expect(inputs(tree)[0].props.value).toBe('');
    expect(inputs(tree)[1].props.value).toBe('');
  });

  it('clears sign-up fields after a blur', () => {
    const tree = render(SignUp);
    inputs(tree).forEach((input, i) => type(input, ['Ali', 'a@b.co', 'password1'][i]));
    blur();
    inputs(tree).forEach((input) => expect(input.props.value).toBe(''));
  });

  it('clears forgot-password email after a blur', () => {
    const tree = render(ForgotPassword);
    type(inputs(tree)[0], 'a@b.co');
    blur();
    expect(inputs(tree)[0].props.value).toBe('');
  });

  it('clears reset-password fields after a blur', () => {
    const tree = render(ResetPassword);
    type(inputs(tree)[0], 'newpassword1');
    type(inputs(tree)[1], 'newpassword1');
    blur();
    inputs(tree).forEach((input) => expect(input.props.value).toBe(''));
  });
});

describe('auth layout', () => {
  it('hides the password and reveals it with the eye button', () => {
    const tree = render(SignIn);
    expect(inputs(tree)[1].props.secureTextEntry).toBe(true);
    const toggle = tree.root.findAll(
      (n) => n.props.accessibilityLabel === 'Show password' && typeof n.props.onPress === 'function',
    )[0];
    act(() => {
      toggle.props.onPress();
    });
    expect(inputs(tree)[1].props.secureTextEntry).toBe(false);
  });

  it('shows the brand panel on every auth screen', () => {
    [SignIn, SignUp, ForgotPassword, ResetPassword].forEach((Screen) => {
      const tree = render(Screen);
      const wordmark = tree.root.findAll((n) => n.children?.includes?.('TabKeep'));
      expect(wordmark.length).toBeGreaterThan(0);
    });
  });
});
