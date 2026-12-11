import { createElement } from 'react';
import { StyleSheet } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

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
jest.mock('../db/index', () => ({ database: {}, getDatabaseSetupError: () => null }));
jest.mock('../components/SyncStatusPill', () => ({
  SyncDot: () => null,
  SyncStatusPill: () => null,
  isSyncDotVisible: () => false,
}));
jest.mock('react-native-reanimated', () => require('./fixtures/reanimatedMock.cjs'));

import {
  HomeSkeleton,
  PeopleSkeleton,
  PersonSkeleton,
  ReportsSkeleton,
} from '../components/skeleton/ScreenSkeletons';
import { SkeletonSwap } from '../components/skeleton/Skeleton';
import { MIN_SKELETON_MS, useScreenStatus } from '../components/skeleton/useScreenStatus';
import { peopleKitStyles } from '../components/people/kit';
import { peopleListRowStyles } from '../components/people/PeopleListRow';
import { controlHeight, radius } from '../theme';

function render(el: ReturnType<typeof createElement>): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(el);
  });
  return r;
}

function byId(r: ReactTestRenderer, id: string) {
  return r.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
}

function flat(r: ReactTestRenderer, id: string) {
  return StyleSheet.flatten(byId(r, id)[0].props.style);
}

afterEach(() => jest.clearAllTimers());

describe('screen skeletons mirror the real layout', () => {
  it('every skeleton is one busy progressbar', () => {
    for (const [C, id] of [
      [HomeSkeleton, 'skeleton-home'],
      [PeopleSkeleton, 'skeleton-people'],
      [PersonSkeleton, 'skeleton-person'],
      [ReportsSkeleton, 'skeleton-reports'],
    ] as const) {
      const r = render(createElement(C));
      const root = byId(r, id);
      expect(root).toHaveLength(1);
      expect(root[0].props.accessibilityRole).toBe('progressbar');
      expect(root[0].props.accessibilityState).toEqual({ busy: true });
      act(() => r.unmount());
    }
  });

  it('People: search pill, segments, I gave/I got pills, section heads and person rows', () => {
    const r = render(createElement(PeopleSkeleton));
    const search = flat(r, 'skeleton-people-search');
    expect(search.minHeight).toBe(StyleSheet.flatten(peopleKitStyles.search).minHeight);
    expect(search.borderRadius).toBe(radius.pill);
    const seg = flat(r, 'skeleton-people-segments');
    expect(seg.height).toBe(controlHeight.input);
    expect(seg.borderRadius).toBe(radius.pill);
    expect(byId(r, 'skeleton-people-actions')[0].props.children).toHaveLength(2);
    expect(byId(r, 'skeleton-people-section')).toHaveLength(2);
    expect(byId(r, 'skeleton-people-row').length).toBeGreaterThanOrEqual(4);
    expect(byId(r, 'skeleton-people-round').length).toBeGreaterThan(0);
    const rows = r.root.findAll(
      (n) => typeof n.type === 'string' && n.props.style === peopleListRowStyles.row,
    );
    expect(rows.length).toBe(byId(r, 'skeleton-people-row').length);
    act(() => r.unmount());
  });

  it('Home: hero card with ribbon, two fact tiles and recent rows', () => {
    const r = render(createElement(HomeSkeleton));
    expect(byId(r, 'skeleton-home-hero')).toHaveLength(1);
    expect(byId(r, 'skeleton-home-ribbon')).toHaveLength(1);
    expect(byId(r, 'skeleton-home-facts')[0].props.children).toHaveLength(2);
    expect(byId(r, 'skeleton-home-row').length).toBeGreaterThanOrEqual(3);
    act(() => r.unmount());
  });

  it('Reports: hero card, daily chart and category rows', () => {
    const r = render(createElement(ReportsSkeleton));
    expect(byId(r, 'skeleton-reports-hero')).toHaveLength(1);
    expect(byId(r, 'skeleton-reports-chart')).toHaveLength(1);
    expect(byId(r, 'skeleton-reports-row').length).toBeGreaterThanOrEqual(3);
    act(() => r.unmount());
  });

  it('Person: identity, balance hero and timeline rows', () => {
    const r = render(createElement(PersonSkeleton));
    expect(byId(r, 'skeleton-person-identity')).toHaveLength(1);
    expect(byId(r, 'skeleton-person-hero')).toHaveLength(1);
    expect(byId(r, 'skeleton-person-row').length).toBeGreaterThanOrEqual(3);
    act(() => r.unmount());
  });
});

describe('useScreenStatus', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const statuses: string[] = [];
  function Probe({ ready, tick }: { ready: boolean; tick: number }) {
    const { status } = useScreenStatus(ready);
    statuses.push(`${tick}:${status}`);
    return null;
  }
  const last = () => statuses[statuses.length - 1].split(':')[1];

  it('leaves the skeleton once hydrated within the minimum, despite re-renders', () => {
    statuses.length = 0;
    const r = render(createElement(Probe, { ready: false, tick: 0 }));
    expect(last()).toBe('loading');
    for (let i = 1; i <= 8; i++) {
      act(() => jest.advanceTimersByTime(50));
      act(() => r.update(createElement(Probe, { ready: false, tick: i })));
    }
    act(() => r.update(createElement(Probe, { ready: true, tick: 9 })));
    act(() => jest.advanceTimersByTime(MIN_SKELETON_MS - 400));
    expect(last()).toBe('success');
    act(() => r.update(createElement(Probe, { ready: false, tick: 10 })));
    expect(last()).toBe('success');
    act(() => r.unmount());
  });

  it('ready at mount shows content after the minimum measured from first render', () => {
    statuses.length = 0;
    const r = render(createElement(Probe, { ready: true, tick: 0 }));
    for (let i = 1; i <= 4; i++) {
      act(() => jest.advanceTimersByTime(100));
      act(() => r.update(createElement(Probe, { ready: true, tick: i })));
    }
    expect(last()).toBe('loading');
    act(() => jest.advanceTimersByTime(100));
    expect(last()).toBe('success');
    act(() => r.unmount());
  });

  it('a late hydrate flips to content immediately after the minimum', () => {
    statuses.length = 0;
    const r = render(createElement(Probe, { ready: false, tick: 0 }));
    act(() => jest.advanceTimersByTime(3000));
    expect(last()).toBe('loading');
    act(() => r.update(createElement(Probe, { ready: true, tick: 1 })));
    expect(last()).toBe('success');
    act(() => r.unmount());
  });
});

describe('SkeletonSwap', () => {
  it('drops the fading skeleton overlay even if the native fade never completes', () => {
    jest.useFakeTimers();
    const tree = (loading: boolean) =>
      createElement(
        SkeletonSwap,
        { loading, skeleton: createElement(PeopleSkeleton) } as never,
        createElement('Content', { testID: 'content' }),
      );
    const r = render(tree(true));
    act(() => r.update(tree(false)));
    act(() => jest.advanceTimersByTime(700));
    expect(byId(r, 'skeleton-people')).toHaveLength(0);
    expect(byId(r, 'content')).toHaveLength(1);
    act(() => r.unmount());
    jest.useRealTimers();
  });

  it('shows the skeleton while loading and the content after', () => {
    const tree = (loading: boolean) =>
      createElement(
        SkeletonSwap,
        { loading, skeleton: createElement(PeopleSkeleton) } as never,
        createElement('Content', { testID: 'content' }),
      );
    const r = render(tree(true));
    expect(byId(r, 'skeleton-people')).toHaveLength(1);
    expect(byId(r, 'content')).toHaveLength(0);
    act(() => r.update(tree(false)));
    expect(byId(r, 'content')).toHaveLength(1);
    act(() => r.unmount());
  });
});
