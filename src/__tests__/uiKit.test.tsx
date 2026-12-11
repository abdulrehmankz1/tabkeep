import { createElement } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({ safePush: jest.fn(), safeBack: jest.fn() }));
jest.mock('../components/icons', () => {
  const { createElement: h } = require('react');
  return { Icon: (props: object) => h('Icon', props) };
});
jest.mock('../components/people/ViewingBadge', () => ({
  ViewingBadge: () => null,
  badgeKind: () => 'none',
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));

import { ActionButton, buttonColors, buttonMinHeight } from '../components/ui/ActionButton';
import { AmountText } from '../components/ui/AmountText';
import { Chip } from '../components/ui/Chip';
import { PersonRow } from '../components/ui/PersonRow';
import { segmentLabel } from '../components/ui/SegmentedUnderline';
import { FIELD_MAX_LENGTH, TextField } from '../components/ui/TextField';
import { darkColors, lightColors, maxFontScale, textStyles } from '../theme';

const colors = darkColors;

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

function hostStyle(node: ReactTestInstance) {
  return StyleSheet.flatten(node.props.style);
}

function icons(r: ReactTestRenderer) {
  return r.root.findAll((n) => (n.type as unknown) === 'Icon').map((n) => n.props);
}

describe('ActionButton', () => {
  it('disabled is neutral grey for every variant, never lime, red or outlined', () => {
    for (const v of ['primary', 'secondary', 'ghost', 'danger'] as const) {
      for (const c of [darkColors, lightColors]) {
        const p = buttonColors(v, c, { disabled: true });
        expect(p).toEqual({ bg: c.bgSurfaceAlt, fg: c.textTertiary });
      }
    }
  });

  it('primary is lime with ink label; secondary is ink outline; danger is red text or fill', () => {
    expect(buttonColors('primary', colors, {})).toEqual({ bg: colors.accent, fg: colors.onAccent });
    expect(buttonColors('secondary', colors, {})).toEqual({
      bg: 'transparent',
      fg: colors.textPrimary,
      border: colors.textPrimary,
    });
    expect(buttonColors('danger', colors, {}).fg).toBe(colors.moneyOut);
    expect(buttonColors('danger', colors, { fill: true }).bg).toBe(colors.moneyOut);
  });

  it('keeps touch heights: primary 52, small 40 with hit slop to 48', () => {
    expect(buttonMinHeight('primary', 'md')).toBe(52);
    expect(buttonMinHeight('secondary', 'md')).toBe(52);
    expect(buttonMinHeight('ghost', 'md')).toBeGreaterThanOrEqual(48);
    expect(buttonMinHeight('primary', 'sm')).toBe(40);
  });

  it('renders a disabled primary grey, keeps long labels on one line and caps font scale', () => {
    const r = render(
      createElement(ActionButton, {
        label: 'A very long Roman Urdu label that stays on one line',
        onPress: jest.fn(),
        disabled: true,
        testID: 'b',
      }),
    );
    const host = r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'b')[0];
    const s = hostStyle(host);
    expect(s.backgroundColor).toBe(colors.bgSurfaceAlt);
    expect(s.minHeight).toBe(52);
    expect(host.props.accessibilityState).toMatchObject({ disabled: true });
    const label = r.root.findAll(
      (n) => typeof n.type === 'string' && n.props.maxFontSizeMultiplier === maxFontScale.button,
    )[0];
    expect(label.props.numberOfLines).toBe(1);
  });

  it('shows a busy spinner while loading and ignores presses', () => {
    const onPress = jest.fn();
    const r = render(
      createElement(ActionButton, { label: 'Save', onPress, loading: true, testID: 'b' }),
    );
    const host = r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'b')[0];
    expect(host.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(r.root.findAll((n) => n.props.children === 'Save')).toHaveLength(0);
    expect(JSON.stringify(r.toJSON())).toContain('ActivityIndicator');
  });
});

describe('TextField', () => {
  it.each(['email', 'password', 'name', 'phone', 'amount'] as const)(
    '%s is single line with maxLength and font cap',
    (kind) => {
      const r = render(
        createElement(TextField, { kind, label: 'Field', value: '', onChangeText: jest.fn() }),
      );
      const input = r.root.findAll((n) => typeof n.type === 'string' && 'maxLength' in n.props)[0];
      expect(input.props.multiline).toBe(false);
      expect(input.props.maxLength).toBe(FIELD_MAX_LENGTH[kind]);
      expect(input.props.maxFontSizeMultiplier).toBe(maxFontScale.input);
      const field = r.root.findAll(
        (n) => typeof n.type === 'string' && hostStyle(n)?.minHeight === 52,
      );
      expect(field.length).toBeGreaterThan(0);
      expect(hostStyle(input).height).toBeUndefined();
    },
  );

  it('password field toggles visibility with a labelled 48 eye button', () => {
    const r = render(
      createElement(TextField, { kind: 'password', value: 'x', onChangeText: jest.fn() }),
    );
    const input = () =>
      r.root.findAll((n) => typeof n.type === 'string' && 'maxLength' in n.props)[0];
    expect(input().props.secureTextEntry).toBe(true);
    const eye = r.root.findAll(
      (n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Show password',
    )[0];
    expect(hostStyle(eye).width).toBe(48);
    act(() =>
      r.root
        .findAll(
          (n) =>
            n.props.accessibilityLabel === 'Show password' && typeof n.props.onPress === 'function',
        )[0]
        .props.onPress(),
    );
    expect(input().props.secureTextEntry).toBe(false);
  });
});

describe('AmountText', () => {
  it('money in is green text with the down-left arrow and a direction word', () => {
    const r = render(createElement(AmountText, { amount: 150000, tone: 'in' }));
    expect(icons(r)[0]).toMatchObject({ name: 'arrowdown', color: colors.moneyIn });
    const view = r.root.findAll((n) => typeof n.type === 'string' && n.props.accessible)[0];
    expect(view.props.accessibilityLabel).toMatch(/in$/);
  });

  it('money out is red text with the up-right arrow', () => {
    const r = render(createElement(AmountText, { amount: 150000, tone: 'out' }));
    expect(icons(r)[0]).toMatchObject({ name: 'arrowup', color: colors.moneyOut });
  });

  it('neutral is ink with no arrow and no sign', () => {
    const r = render(createElement(AmountText, { amount: 150000, tone: 'neutral', sign: true }));
    expect(icons(r)).toHaveLength(0);
    expect(JSON.stringify(r.toJSON())).not.toMatch(/"[+-]Rs/);
  });
});

describe('PersonRow', () => {
  const base = { name: 'Areesh', lastActivity: 'Today', onPress: jest.fn(), onRemind: jest.fn() };
  const remind = (r: ReactTestRenderer) =>
    r.root.findAll(
      (n) =>
        typeof n.type === 'string' && n.props.accessibilityLabel === 'Remind Areesh on WhatsApp',
    );

  it('shows the WhatsApp button only when they owe you', () => {
    expect(remind(render(createElement(PersonRow, { ...base, balance: 5000 })))).toHaveLength(1);
    expect(remind(render(createElement(PersonRow, { ...base, balance: -5000 })))).toHaveLength(0);
    expect(remind(render(createElement(PersonRow, { ...base, balance: 0 })))).toHaveLength(0);
    expect(
      remind(render(createElement(PersonRow, { ...base, balance: 5000, compact: true }))),
    ).toHaveLength(0);
  });

  it('labels the balance with a word, not a sign', () => {
    const json = JSON.stringify(
      render(createElement(PersonRow, { ...base, balance: 5000 })).toJSON(),
    );
    expect(json).toContain('owes you');
    expect(json).toContain('Last entry Today');
    expect(
      JSON.stringify(render(createElement(PersonRow, { ...base, balance: 0 })).toJSON()),
    ).toContain('Settled');
  });
});

describe('Chip, segments, add choices, type floor', () => {
  it('selected chip is ink, never lime', () => {
    const r = render(
      createElement(Chip, { label: 'Rs 500', selected: true, onPress: jest.fn(), testID: 'c' }),
    );
    const host = r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'c')[0];
    expect(hostStyle(host).backgroundColor).toBe(colors.textPrimary);
    expect(hostStyle(host).backgroundColor).not.toBe(colors.accent);
    expect(hostStyle(host).minHeight).toBe(36);
  });

  it('segment labels carry counts', () => {
    expect(segmentLabel({ key: 'all', label: 'All', count: 4 })).toBe('All 4');
    expect(segmentLabel({ key: 'sp', label: 'Spending' })).toBe('Spending');
  });

  it('no type role is under 12', () => {
    for (const style of Object.values(textStyles)) {
      if ('fontSize' in style) expect(style.fontSize).toBeGreaterThanOrEqual(12);
    }
  });
});
