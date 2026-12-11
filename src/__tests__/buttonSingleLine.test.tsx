import { createElement } from 'react';
import { act, create, ReactTestInstance, ReactTestRenderer } from 'react-test-renderer';

jest.mock('../lib/haptics', () => ({
  haptics: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() },
}));
jest.mock('../lib/navGuard', () => ({ safePush: jest.fn(), safeBack: jest.fn() }));
jest.mock('../components/icons', () => ({ Icon: () => null }));
jest.mock('../components/people/ViewingBadge', () => ({
  ViewingBadge: () => null,
  badgeKind: () => 'none',
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));
jest.mock('../components/SyncStatusPill', () => ({ SyncStatusPill: () => null, SyncDot: () => null }));

import { PillButton, PillSegments } from '../components/people/kit';
import { FilterPill, PillTabs } from '../components/settings/SettingsList';
import { ActionButton } from '../components/ui/ActionButton';
import { Chip } from '../components/ui/Chip';
import { SegmentedUnderline } from '../components/ui/SegmentedUnderline';

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

function labelNode(r: ReactTestRenderer, text: string): ReactTestInstance {
  const hits = r.root.findAll(
    (n) => typeof n.type !== 'string' && n.props.children === text && 'numberOfLines' in n.props,
  );
  if (hits.length > 0) return hits[0];
  return r.root.find((n) => n.props.children === text && typeof n.type !== 'string');
}

function expectSingleLine(r: ReactTestRenderer, text: string) {
  const node = labelNode(r, text);
  expect(node.props.numberOfLines).toBe(1);
  expect(node.props.adjustsFontSizeToFit).toBe(true);
  expect(node.props.minimumFontScale).toBeGreaterThanOrEqual(0.8);
}

const LONG = 'Photo se mazeed add karein aur scan karein';

describe('button labels stay on one line', () => {
  it('ActionButton', () => {
    expectSingleLine(render(<ActionButton label={LONG} onPress={() => undefined} />), LONG);
  });

  it('PillButton', () => {
    expectSingleLine(render(<PillButton label={LONG} onPress={() => undefined} />), LONG);
    expectSingleLine(render(<PillButton label={LONG} size="sm" onPress={() => undefined} />), LONG);
  });

  it('Chip', () => {
    expectSingleLine(render(<Chip label={LONG} onPress={() => undefined} />), LONG);
  });

  it('SegmentedUnderline and PillSegments', () => {
    const options = [
      { key: 'a', label: LONG },
      { key: 'b', label: 'B' },
    ];
    expectSingleLine(
      render(<SegmentedUnderline options={options} value="a" onChange={() => undefined} />),
      LONG,
    );
    expectSingleLine(render(<PillSegments options={options} value="b" onChange={() => undefined} />), LONG);
  });

  it('SettingsList PillTabs and FilterPill', () => {
    expectSingleLine(
      render(
        <PillTabs
          options={[
            { key: 'a', label: LONG },
            { key: 'b', label: 'B' },
          ]}
          value="b"
          onChange={() => undefined}
        />,
      ),
      LONG,
    );
    expectSingleLine(
      render(<FilterPill label={LONG} selected={false} onPress={() => undefined} />),
      LONG,
    );
  });
});
