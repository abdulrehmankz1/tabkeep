import { createElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));

import { COMPACT_SUMMARY, SUMMARY_CARD, SummaryCard } from '../components/ui/SummaryCard';
import { borderWidth, darkColors, maxFontScale, spacing, textStyles } from '../theme';

const colors = darkColors;

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

function flat(node: ReactTestInstance) {
  return StyleSheet.flatten(node.props.style);
}

function host(r: ReactTestRenderer, testID: string) {
  return r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === testID)[0];
}

function textNodes(r: ReactTestRenderer) {
  return r.root.findAll((n) => (n.type as unknown) === 'Text');
}

function textOf(node: ReactTestInstance): string {
  return node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
}

function byText(r: ReactTestRenderer, text: string) {
  return textNodes(r).filter((n) => textOf(n) === text)[0];
}

describe('SummaryCard', () => {
  it('uses one spacing scale: 20 padding, 8 label gap, 12 meta gap, 16 section gap', () => {
    expect(SUMMARY_CARD).toMatchObject({ padding: 20, labelGap: 8, metaGap: 12, sectionGap: 16 });
    expect(spacing.card).toBe(20);
    const r = render(
      createElement(SummaryCard, {
        testID: 'card',
        eyebrow: 'Food',
        valuePrefix: 'Rs.',
        value: '146',
        supporting: 'Lunch',
      }),
    );
    const card = flat(host(r, 'card'));
    expect(card.padding).toBe(20);
    expect(card.borderWidth).toBe(borderWidth.hairline);
    expect(card.backgroundColor).toBe(colors.bgSurface);
    expect(card.borderColor).toBe(colors.borderSoft);
    expect(flat(byText(r, 'Rs. 146')).marginTop).toBe(8);
    expect(flat(byText(r, 'Lunch')).marginTop).toBe(12);
  });

  it('keeps one hero number on a single shrinking line with a half-size prefix', () => {
    const r = render(
      createElement(SummaryCard, { eyebrow: 'Food', valuePrefix: 'Rs.', value: '1,234,567' }),
    );
    const hero = byText(r, 'Rs. 1,234,567');
    expect(flat(hero).fontSize).toBe(textStyles.heroAmount.fontSize);
    expect(hero.props.numberOfLines).toBe(1);
    expect(hero.props.adjustsFontSizeToFit).toBe(true);
    expect(hero.props.maxFontSizeMultiplier).toBe(maxFontScale.heroAmount);
    expect(hero.props.accessibilityLabel).toBe('Rs. 1,234,567');
    expect(flat(byText(r, 'Rs. ')).fontSize).toBe(textStyles.heroAmount.fontSize / 2);
  });

  it('ellipsises the eyebrow and right-aligns the trailing meta', () => {
    const r = render(
      createElement(SummaryCard, {
        eyebrow: 'A very long Roman Urdu category label',
        trailing: '10 Dec · 2:05 PM',
        value: '0',
      }),
    );
    const eyebrow = byText(r, 'A very long Roman Urdu category label');
    expect(eyebrow.props.numberOfLines).toBe(1);
    expect(flat(eyebrow)).toMatchObject({ flex: 1, minWidth: 0, color: colors.textSecondary });
    const trailing = byText(r, '10 Dec · 2:05 PM');
    expect(trailing.props.numberOfLines).toBe(1);
    expect(flat(trailing)).toMatchObject({ textAlign: 'right', color: colors.textTertiary });
  });

  it('lays stats out as equal columns with hairline separators and tabular values', () => {
    const r = render(
      createElement(SummaryCard, {
        eyebrow: 'December',
        value: '9,760',
        stats: [
          { key: 'a', label: 'Expenses', value: '6' },
          { key: 'b', label: 'Average', value: 'Rs. 1,627' },
          { key: 'c', label: 'Of month', value: '3%' },
        ],
      }),
    );
    const columns = r.root.findAll(
      (n) =>
        typeof n.type === 'string' &&
        typeof n.props.accessibilityLabel === 'string' &&
        /^(Expenses|Average|Of month), /.test(n.props.accessibilityLabel),
    );
    expect(columns).toHaveLength(3);
    for (const column of columns) expect(flat(column)).toMatchObject({ flex: 1, flexBasis: 0 });
    expect(flat(columns[0]).paddingLeft).toBeUndefined();
    expect(flat(columns[1])).toMatchObject({ paddingLeft: 12, paddingRight: 12 });
    expect(flat(columns[2]).paddingRight).toBeUndefined();
    const rules = r.root.findAll(
      (n) => typeof n.type === 'string' && flat(n)?.width === borderWidth.hairline,
    );
    expect(rules).toHaveLength(2);
    const value = byText(r, 'Rs. 1,627');
    expect(flat(value).fontVariant).toContain('tabular-nums');
    expect(value.props.numberOfLines).toBe(1);
    expect(byText(r, 'Average').props.numberOfLines).toBe(1);
  });

  it('tints softly with a hairline border in the tone colour', () => {
    const r = render(
      createElement(SummaryCard, {
        testID: 'card',
        tone: 'in',
        eyebrow: 'Ali owes you',
        valuePrefix: '+ Rs.',
        value: '10,300',
        accessibilityLabel: 'Ali owes you Rs. 10,300',
      }),
    );
    const card = host(r, 'card');
    expect(flat(card)).toMatchObject({
      backgroundColor: colors.moneyInSoft,
      borderColor: colors.moneyIn,
      borderWidth: borderWidth.hairline,
    });
    expect(card.props.accessible).toBe(true);
    expect(card.props.accessibilityLabel).toBe('Ali owes you Rs. 10,300');
    expect(flat(byText(r, '+ Rs. 10,300')).color).toBe(colors.moneyIn);
  });

  it('compact layout: badge, sentence and single-line amount in one row, inline given/received', () => {
    const r = render(
      createElement(SummaryCard, {
        testID: 'card',
        layout: 'compact',
        tone: 'in',
        leading: createElement(View),
        eyebrow: 'test owes you',
        trailing: 'Last · Yesterday',
        valuePrefix: '+ Rs.',
        value: '10,300',
        stats: [
          { key: 'given', label: 'Given', value: 'Rs. 10,300' },
          { key: 'received', label: 'Received', value: 'Rs. 0' },
        ],
      }),
    );
    expect(flat(host(r, 'card'))).toMatchObject({
      paddingVertical: COMPACT_SUMMARY.paddingVertical,
      paddingHorizontal: COMPACT_SUMMARY.paddingHorizontal,
      borderRadius: 16,
      backgroundColor: colors.moneyInSoft,
      borderColor: colors.moneyIn,
    });
    expect(flat(host(r, 'card-badge'))).toMatchObject({ width: 40, height: 40, borderRadius: 20 });
    const sentence = byText(r, 'test owes you');
    expect(sentence.props.numberOfLines).toBe(2);
    expect(flat(sentence)).toMatchObject({ color: colors.moneyIn, fontSize: textStyles.bodyStrong.fontSize });
    expect(byText(r, 'Last · Yesterday').props.numberOfLines).toBe(1);
    const amount = byText(r, '+ Rs. 10,300');
    expect(amount.props.numberOfLines).toBe(1);
    expect(amount.props.adjustsFontSizeToFit).toBe(true);
    expect(amount.props.minimumFontScale).toBe(0.7);
    expect(flat(amount)).toMatchObject({ fontSize: 28, textAlign: 'right', flexShrink: 0 });
    for (const label of ['Given, Rs. 10,300', 'Received, Rs. 0']) {
      const stat = r.root.findAll(
        (n) => typeof n.type === 'string' && n.props.accessibilityLabel === label,
      )[0];
      expect(flat(stat)).toMatchObject({ flexDirection: 'row', flex: 1 });
    }
    expect(flat(byText(r, 'Rs. 0')).fontVariant).toContain('tabular-nums');
  });
});
