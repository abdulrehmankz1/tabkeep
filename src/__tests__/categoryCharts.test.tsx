import { createElement } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn() },
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));

import { CategorySplit, type CategorySplitItem } from '../components/charts/CategorySplit';
import { LabRibbon } from '../components/charts/lab/LabRibbon';
import { axisIndexes, StemChart, stemHeight } from '../components/charts/StemChart';
import { formatPercent, sharePercents } from '../components/reports/format';
import { groupCategoryTotals } from '../lib/categories';
import { haptics } from '../lib/haptics';
import { darkColors } from '../theme';

const { readSource } = require('./fixtures/readSource.cjs') as { readSource: (...parts: string[]) => string };
const RIBBON_WIDTH = 320;
const SEGMENT_GAP = 3;

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

function flat(node: ReactTestInstance) {
  return StyleSheet.flatten(node.props.style) ?? {};
}

function named(r: ReactTestRenderer, name: string): ReactTestInstance[] {
  return r.root.findAll((n) => typeof n.type === 'function' && n.type.name === name);
}

function texts(r: ReactTestRenderer): string[] {
  return r.root
    .findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string')
    .map((n) => n.props.children as string);
}

function makeItems(n: number, onPress?: (key: string) => void): CategorySplitItem[] {
  const values = Array.from({ length: n }, (_, i) => (n - i) * 1000);
  const percents = sharePercents(values);
  const sum = values.reduce((a, b) => a + b, 0);
  return values.map((value, i) => ({
    key: `cat${i}`,
    label: `Category ${i}`,
    amountText: `Rs. ${value}`,
    percentText: formatPercent(value, sum, percents[i]),
    value,
    onPress: onPress ? () => onPress(`cat${i}`) : undefined,
  }));
}

function chips(r: ReactTestRenderer): ReactTestInstance[] {
  return r.root.findAll(
    (n) =>
      typeof n.type !== 'string' &&
      typeof n.props.onPress === 'function' &&
      n.props.accessibilityState !== undefined &&
      'selected' in n.props.accessibilityState &&
      typeof n.props.style === 'function',
  );
}

function ribbon(r: ReactTestRenderer): ReactTestInstance {
  return r.root.findAll(
    (n) => typeof n.type !== 'string' && typeof n.props.onLayout === 'function',
  )[0];
}

function measure(r: ReactTestRenderer, width = RIBBON_WIDTH) {
  act(() => ribbon(r).props.onLayout({ nativeEvent: { layout: { width } } }));
}

function readout(r: ReactTestRenderer): ReactTestInstance {
  return named(r, 'Readout')[0];
}

describe('LabRibbon', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders nothing for an empty list', () => {
    expect(render(createElement(LabRibbon, { items: [], totalText: 'Rs. 0' })).toJSON()).toBeNull();
  });

  it.each([1, 5, 8])('renders %i items as chips and measured segments', (n) => {
    const items = makeItems(n);
    const r = render(createElement(LabRibbon, { items, totalText: 'Rs. 1' }));
    expect(chips(r)).toHaveLength(n);
    expect(named(r, 'Segment')).toHaveLength(0);
    measure(r);
    const widths = named(r, 'Segment').map((s) => s.props.width as number);
    expect(widths).toHaveLength(n);
    const used = widths.reduce((a, b) => a + b, 0) + SEGMENT_GAP * (n - 1);
    expect(used).toBeCloseTo(RIBBON_WIDTH, 5);
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(12 - 1e-9);
    for (let i = 1; i < n; i++) expect(widths[i - 1]).toBeGreaterThanOrEqual(widths[i] - 1e-9);
    expect(readout(r).props.item.key).toBe('cat0');
    expect(readout(r).props.rankText).toBe(`1/${n}`);
  });

  it('keeps every segment inside a narrow ribbon', () => {
    const r = render(createElement(LabRibbon, { items: makeItems(8), totalText: 'Rs. 1' }));
    measure(r, 60);
    const widths = named(r, 'Segment').map((s) => s.props.width as number);
    expect(widths.reduce((a, b) => a + b, 0) + SEGMENT_GAP * 7).toBeLessThanOrEqual(60 + 1e-9);
    for (const w of widths) expect(w).toBeGreaterThan(0);
  });

  it('splits evenly when every value is zero', () => {
    const items = makeItems(4).map((it) => ({ ...it, value: 0 }));
    const r = render(createElement(LabRibbon, { items, totalText: 'Rs. 0' }));
    measure(r);
    const widths = named(r, 'Segment').map((s) => s.props.width as number);
    for (const w of widths) expect(w).toBeCloseTo(widths[0], 5);
    expect(readout(r).props.share).toBeCloseTo(0.25, 5);
  });

  it('chip press toggles the readout and fires onSelect only when selecting', () => {
    const onSelect = jest.fn();
    const r = render(createElement(LabRibbon, { items: makeItems(5), totalText: 'Rs. 15000', onSelect }));
    measure(r);
    act(() => chips(r)[2].props.onPress());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('cat2');
    expect(readout(r).props.item.key).toBe('cat2');
    expect(readout(r).props.rankText).toBe('3/5');
    expect(readout(r).props.share).toBeCloseTo(3000 / 15000, 5);
    expect(chips(r).map((c) => c.props.accessibilityState.selected)).toEqual([false, false, true, false, false]);
    const segments = named(r, 'Segment');
    expect(segments.map((s) => s.props.selected)).toEqual([false, false, true, false, false]);
    expect(segments.map((s) => s.props.dimmed)).toEqual([true, true, false, true, true]);
    expect(segments[2].props.width).toBeGreaterThanOrEqual(76 - 1e-9);
    expect(texts(r)).toContain('Category 2');

    act(() => chips(r)[2].props.onPress());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(readout(r).props.item.key).toBe('cat0');
    expect(chips(r).every((c) => c.props.accessibilityState.selected === false)).toBe(true);
    expect(named(r, 'Segment').every((s) => !s.props.dimmed && !s.props.selected)).toBe(true);
    expect(haptics.tap).toHaveBeenCalledTimes(2);
  });

  it('ribbon press selects the segment under the touch', () => {
    const onSelect = jest.fn();
    const r = render(createElement(LabRibbon, { items: makeItems(5), totalText: 'Rs. 1', onSelect }));
    measure(r);
    act(() => ribbon(r).props.onPress({ nativeEvent: { locationX: 2 } }));
    expect(onSelect).toHaveBeenLastCalledWith('cat0');
    act(() => ribbon(r).props.onPress({ nativeEvent: { locationX: RIBBON_WIDTH - 1 } }));
    expect(onSelect).toHaveBeenLastCalledWith('cat4');
    expect(readout(r).props.item.key).toBe('cat4');
  });

  it('falls back to the first item when the selected key disappears', () => {
    const r = render(createElement(LabRibbon, { items: makeItems(5), totalText: 'Rs. 1' }));
    act(() => chips(r)[4].props.onPress());
    expect(readout(r).props.item.key).toBe('cat4');
    act(() => r.update(createElement(LabRibbon, { items: makeItems(2), totalText: 'Rs. 1' })));
    expect(readout(r).props.item.key).toBe('cat0');
    expect(chips(r).every((c) => c.props.accessibilityState.selected === false)).toBe(true);
  });

  it('wraps chips and never uses a ScrollView', () => {
    const r = render(createElement(LabRibbon, { items: makeItems(8), totalText: 'Rs. 1' }));
    measure(r);
    expect(r.root.findAllByType(ScrollView)).toHaveLength(0);
    expect(JSON.stringify(r.toJSON())).not.toContain('ScrollView');
    const wrap = r.root.findAll(
      (n) => typeof n.type === 'string' && flat(n).flexWrap === 'wrap' && flat(n).flexDirection === 'row',
    );
    expect(wrap).toHaveLength(1);
    const chipBoxes = r.root.findAll((n) => typeof n.type === 'string' && flat(n).maxWidth === 220);
    expect(chipBoxes).toHaveLength(8);
    for (const hit of r.root.findAll((n) => typeof n.type === 'string' && flat(n).minWidth === 48)) {
      expect(flat(hit).minHeight).toBeGreaterThanOrEqual(48);
    }
  });

  it('lets long Roman Urdu labels wrap in chips and the readout', () => {
    const label = 'Ghar ka mahana kiraya aur bijli pani gas ke tamam bill';
    const items = makeItems(3).map((it, i) => (i === 0 ? { ...it, label } : it));
    const r = render(createElement(LabRibbon, { items, totalText: 'Rs. 1' }));
    const nodes = r.root.findAll((n) => typeof n.type === 'string' && n.props.children === label);
    expect(nodes).toHaveLength(2);
    for (const n of nodes) {
      expect(n.props.numberOfLines).toBeUndefined();
      expect(flat(n).fontSize).toBeGreaterThanOrEqual(12);
    }
    expect(nodes.some((n) => flat(n).flexShrink === 1)).toBe(true);
  });

  it('readout opens the active category and announces the total', () => {
    const opened = jest.fn();
    const r = render(createElement(LabRibbon, { items: makeItems(3, opened), totalText: 'Rs. 6000' }));
    const press = () =>
      r.root.findAll(
        (n) =>
          typeof n.type !== 'string' &&
          typeof n.props.onPress === 'function' &&
          typeof n.props.accessibilityLabel === 'string' &&
          n.props.accessibilityLabel.endsWith(', Rs. 6000'),
      )[0];
    act(() => press().props.onPress());
    expect(opened).toHaveBeenLastCalledWith('cat0');
    act(() => chips(r)[1].props.onPress());
    act(() => press().props.onPress());
    expect(opened).toHaveBeenLastCalledWith('cat1');
  });

  it('shows header and footer text only when given', () => {
    const bare = render(createElement(LabRibbon, { items: makeItems(2), totalText: 'Rs. 1' }));
    expect(texts(bare)).not.toContain('2 entries');
    const full = render(
      createElement(LabRibbon, {
        items: makeItems(2),
        totalText: 'Rs. 1',
        footerLeft: '2 entries',
        footerRight: 'Day 10 of 31',
      }),
    );
    expect(texts(full)).toEqual(expect.arrayContaining(['2 entries', 'Day 10 of 31']));
  });
});

describe('CategorySplit', () => {
  beforeEach(() => jest.clearAllMocks());

  const rows = (r: ReactTestRenderer) =>
    r.root.findAll(
      (n) =>
        typeof n.type !== 'string' &&
        typeof n.props.accessibilityLabel === 'string' &&
        typeof n.props.style === 'function',
    );
  const segments = (r: ReactTestRenderer) =>
    r.root.findAll((n) => typeof n.type === 'string' && flat(n).flexBasis === 0 && flat(n).minWidth === 6);

  it('renders an empty card without bar or rows', () => {
    const r = render(createElement(CategorySplit, { items: [] }));
    expect(r.toJSON()).not.toBeNull();
    expect(segments(r)).toHaveLength(0);
    expect(rows(r)).toHaveLength(0);
  });

  it('sorts rows by value and sizes segments by share', () => {
    const items = [...makeItems(4)].reverse();
    const r = render(createElement(CategorySplit, { items }));
    expect(rows(r).map((n) => n.props.accessibilityLabel.split(',')[0])).toEqual([
      'Category 0',
      'Category 1',
      'Category 2',
      'Category 3',
    ]);
    const grows = segments(r).map((n) => flat(n).flexGrow as number);
    expect(grows).toHaveLength(4);
    expect(grows.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(grows[0]).toBeCloseTo(0.4, 5);
    expect(grows[3]).toBeCloseTo(0.1, 5);
    expect(segments(r).map((n) => flat(n).backgroundColor)).toEqual(
      rows(r).map((row) => flat(row.findAll((n) => typeof n.type === 'string' && flat(n).width === 12)[0]).backgroundColor),
    );
  });

  it('keeps tiny and zero categories visible', () => {
    const items = makeItems(3).map((it, i) => ({ ...it, value: i === 0 ? 100000 : i === 1 ? 1 : 0 }));
    const grows = segments(render(createElement(CategorySplit, { items }))).map((n) => flat(n).flexGrow);
    expect(grows[1]).toBe(0.01);
    expect(grows[2]).toBe(0.01);
    const zero = makeItems(2).map((it) => ({ ...it, value: 0 }));
    expect(segments(render(createElement(CategorySplit, { items: zero }))).map((n) => flat(n).flexGrow)).toEqual([1, 1]);
  });

  it('rows press through only when a handler exists', () => {
    const opened = jest.fn();
    const r = render(createElement(CategorySplit, { items: makeItems(2, opened) }));
    expect(rows(r)[1].props.accessibilityRole).toBe('button');
    act(() => rows(r)[1].props.onPress());
    expect(opened).toHaveBeenCalledWith('cat1');
    expect(haptics.tap).toHaveBeenCalledTimes(1);
    const plain = render(createElement(CategorySplit, { items: makeItems(2) }));
    expect(rows(plain)[0].props.disabled).toBe(true);
    expect(rows(plain)[0].props.accessibilityRole).toBe('text');
    expect(rows(plain)[0].props.onPress).toBeUndefined();
  });

  it('shows amounts, percents, footer and wrapping labels', () => {
    const label = 'Bachon ki school fees aur kitabon ka kharcha';
    const items = makeItems(2).map((it, i) => (i === 0 ? { ...it, label } : it));
    const r = render(createElement(CategorySplit, { items, footerLeft: '2 entries', footerRight: 'Rs. 3000' }));
    expect(texts(r)).toEqual(
      expect.arrayContaining(['2 entries', 'Rs. 3000', 'Rs. 2000', 'Rs. 1000', '67%', '33%', label]),
    );
    const node = r.root.findAll((n) => typeof n.type === 'string' && n.props.children === label)[0];
    expect(node.props.numberOfLines).toBeUndefined();
    expect(flat(node).flexShrink).toBe(1);
  });
});

describe('StemChart', () => {
  const HEIGHT = 128;
  const point = (i: number, value: number) => ({ key: `d${i}`, value, label: `Day ${i + 1}` });

  it('stemHeight scales to the plot minus headroom', () => {
    expect(stemHeight(100, 100, HEIGHT)).toBe(HEIGHT - 14);
    expect(stemHeight(50, 100, HEIGHT)).toBe(57);
    expect(stemHeight(25, 100, 114)).toBe(25);
    expect(stemHeight(1, 3, 44)).toBe(10);
  });

  it('stemHeight is zero for nothing spent and floors tiny days at 4', () => {
    expect(stemHeight(0, 100, HEIGHT)).toBe(0);
    expect(stemHeight(-5, 100, HEIGHT)).toBe(0);
    expect(stemHeight(10, 0, HEIGHT)).toBe(0);
    expect(stemHeight(1, 1000000, HEIGHT)).toBe(4);
  });

  it('stemHeight never exceeds the plot for values up to max', () => {
    for (const h of [44, 96, 128, 200]) {
      for (let v = 1; v <= 50; v++) {
        const out = stemHeight(v, 50, h);
        expect(out).toBeGreaterThanOrEqual(4);
        expect(out).toBeLessThanOrEqual(h - 14);
      }
    }
  });

  it('axisIndexes steps through the month', () => {
    expect(axisIndexes(31)).toEqual([0, 7, 14, 21, 28]);
    expect(axisIndexes(30, 10)).toEqual([0, 10, 20]);
    expect(axisIndexes(0)).toEqual([]);
  });

  it('draws stems only up to lastIndex and scales to the visible max', () => {
    const points = [point(0, 100), point(1, 0), point(2, 50), point(3, 900), point(4, 20)];
    const r = render(createElement(StemChart, { points, lastIndex: 2, todayIndex: 2, height: HEIGHT }));
    const stems = named(r, 'Stem');
    expect(stems.map((s) => s.props.height)).toEqual([HEIGHT - 14, 4, 57]);
    expect(stems.map((s) => s.props.color)).toEqual([
      darkColors.textTertiary,
      darkColors.border,
      darkColors.textPrimary,
    ]);
    expect(stems.map((s) => s.props.pulse)).toEqual([false, false, true]);
    expect(texts(r)).toHaveLength(0);
  });

  it('selects past days and ignores future ones', () => {
    const onSelect = jest.fn();
    const points = [point(0, 10), point(1, 20), point(2, 30)];
    const r = render(createElement(StemChart, { points, lastIndex: 1, selectedIndex: 1, onSelect }));
    const slots = r.root.findAll(
      (n) => typeof n.type !== 'string' && typeof n.props.onPress === 'function' && 'accessibilityLabel' in n.props,
    );
    const byLabel = (label: string) => slots.filter((s) => s.props.accessibilityLabel === label)[0];
    expect(byLabel('Day 2').props.accessibilityState).toEqual({ selected: true });
    expect(byLabel('Day 3').props.disabled).toBe(true);
    expect(byLabel('Day 1').props.disabled).toBe(false);
    act(() => byLabel('Day 1').props.onPress());
    expect(onSelect).toHaveBeenCalledWith(0);
  });
});

describe('category wiring on Home and report detail', () => {
  const home = readSource('app', '(tabs)', 'index.tsx');
  const detail = readSource('app', 'report-detail.tsx');
  const reports = readSource('app', '(tabs)', 'reports.tsx');
  const ribbonSource = readSource('src', 'components', 'charts', 'lab', 'LabRibbon.tsx');

  it.each([
    ['home', home],
    ['report detail', detail],
  ])('%s feeds LabRibbon from expense category totals', (_name, source) => {
    expect(source).toContain("charts/lab/LabRibbon'");
    expect(source).toMatch(/<LabRibbon\b/);
    expect(source).toContain('groupCategoryTotals(monthExpenses)');
    expect(source).toContain('sharePercents(');
    expect(source).toContain('formatPercent(');
    expect(source).toMatch(/category=\$\{encodeURIComponent\(c\.name\)\}/);
  });

  it.each([
    ['home', home],
    ['report detail', detail],
    ['reports', reports],
  ])('%s never reads udhaar or people data', (_name, source) => {
    expect(source).not.toMatch(/udhaar|usePeople|useLedger|peopleStore|\/person\b/i);
  });

  it('the ribbon component has no scroll container', () => {
    expect(ribbonSource).not.toMatch(/ScrollView|FlatList|horizontal/);
    expect(ribbonSource).toMatch(/flexWrap: 'wrap'/);
  });

  it('the chart lab route is development only', () => {
    const lab = readSource('app', 'chart-options.tsx');
    expect(lab).toMatch(/if \(!__DEV__\) return null/);
  });

  it('expense totals become ribbon items whose percents add up', () => {
    const expenses = [
      { category: 'Food', amount: -57000 },
      { category: 'Rent', amount: -1200000 },
      { category: 'Food', amount: -3000 },
      { category: 'Bills', amount: -48000 },
      { category: 'Transport', amount: -300 },
    ];
    const totals = groupCategoryTotals(expenses);
    const sum = totals.reduce((a, c) => a + c.total, 0);
    const percents = sharePercents(totals.map((c) => c.total));
    expect(percents.reduce((a, b) => a + b, 0)).toBe(100);
    const items = totals.map((c, i) => ({
      key: c.name,
      label: c.name,
      amountText: String(c.total),
      percentText: formatPercent(c.total, sum, percents[i]),
      value: c.total,
    }));
    expect(items.map((it) => it.key)).toEqual(['Rent', 'Food', 'Bills', 'Transport']);
    expect(items[3].percentText).toBe('<1%');
    const r = render(createElement(LabRibbon, { items, totalText: String(sum) }));
    measure(r);
    expect(chips(r)).toHaveLength(4);
    expect(readout(r).props.item.key).toBe('Rent');
    expect(named(r, 'Segment')[3].props.width).toBeGreaterThanOrEqual(12 - 1e-9);
  });
});
