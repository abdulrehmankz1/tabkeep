import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage, useT } from '../../src/i18n';
import { useTodayKey } from '../../src/components/home/useTodayKey';
import { RemindSheet } from '../../src/components/people/RemindSheet';
import { useEntranceWindow } from '../../src/components/motion/peopleMotion';
import { RevealView } from '../../src/components/motion/RevealView';
import {
  GUTTER,
  PageTitle,
  PillButton,
  PillSearch,
  PillSegments,
  SectionHead,
  SurfaceCard,
} from '../../src/components/people/kit';
import { peopleMonthRoute } from '../../src/components/people/monthView';
import { PeopleListRow } from '../../src/components/people/PeopleListRow';
import {
  buildSections,
  parseFilter,
  PeopleFilter,
  SectionKey,
} from '../../src/components/people/peopleList';
import { lastActivityLabel } from '../../src/components/people/personStats';
import {
  AmountText,
  AppText,
  EmptyState,
  useTabBarSpace,
} from '../../src/components/ui';
import { PeopleSkeleton } from '../../src/components/skeleton/ScreenSkeletons';
import { SkeletonSwap } from '../../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../../src/components/skeleton/useScreenStatus';
import { haptics } from '../../src/lib/haptics';
import { safePush } from '../../src/lib/navGuard';
import { PersonBalance, usePeopleBalances } from '../../src/lib/peopleBalances';
import { useScrollToTopOnBlur } from '../../src/lib/useScrollToTopOnBlur';
import { confirmMoveToBinPerson, usePeopleStore } from '../../src/store/usePeopleStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { useShareStore } from '../../src/store/useShareStore';
import { spacing, useTheme } from '../../src/theme';

function SectionGap() {
  return <View style={styles.gap} />;
}

function Subtotal({ amount, tone }: { amount: number; tone: 'in' | 'out' }) {
  const colors = useTheme();
  return (
    <AmountText
      amount={amount}
      tone={tone}
      sign
      arrow={false}
      role="numericSmall"
      color={colors.textSecondary}
    />
  );
}

const GROUP_TITLE: Record<SectionKey, string> = {
  theyOwe: 'people.group.theyOwe',
  iOwe: 'people.group.iOwe',
  settled: 'people.group.settled',
};

export default function People() {
  const t = useT();
  const language = useLanguage();
  const todayKey = useTodayKey();
  const colors = useTheme();
  const bottom = useTabBarSpace();
  useSettingsStore((s) => s.currencyCode);
  const hydrated = usePeopleStore((s) => s.hydrated);
  const { list, byId, totals } = usePeopleBalances();
  const [remindId, setRemindId] = useState<string | null>(null);
  const [remindOpen, setRemindOpen] = useState(false);
  const shares = useShareStore((s) => s.shares);
  const params = useLocalSearchParams<{ filter?: string }>();
  const paramFilter = parseFilter(params.filter);
  const [filter, setFilter] = useState<PeopleFilter>(paramFilter ?? 'all');
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const { status } = useScreenStatus(hydrated);
  const loading = status !== 'success';
  const entrance = useEntranceWindow(!loading && list.length > 0);
  const listRef = useRef<FlatList<(typeof sections)[number]>>(null);
  useScrollToTopOnBlur(listRef);

  const [seenParam, setSeenParam] = useState(paramFilter);
  if (paramFilter !== seenParam) {
    setSeenParam(paramFilter);
    if (paramFilter) setFilter(paramFilter);
  }

  useEffect(() => {
    useShareStore.getState().startPolling();
    return () => useShareStore.getState().stopPolling();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    Promise.all([usePeopleStore.getState().hydrate(), useShareStore.getState().refresh()])
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  }, []);

  const sections = useMemo(() => buildSections(list, filter, query), [list, filter, query]);
  const offsets = useMemo(() => {
    const out: number[] = [];
    let n = 0;
    for (const s of sections) {
      out.push(n);
      n += s.rows.length;
    }
    return out;
  }, [sections]);
  const addPerson = () => safePush('/add-person');
  const addEntry = (direction: 'gave' | 'received') =>
    safePush(`/add-transaction?direction=${direction}`);

  const header = (
    <View style={styles.pad}>
      <PageTitle
        title={t('people.title')}
        right={
          <PillButton size="sm" icon="plus" label={t('people.add.title')} onPress={addPerson} />
        }
      />
    </View>
  );

  const remind = (p: PersonBalance) => {
    haptics.tap();
    setRemindId(p.id);
    setRemindOpen(true);
  };
  const remindPerson = remindId ? byId[remindId]?.person : undefined;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      {header}
      <SkeletonSwap loading={loading} skeleton={<PeopleSkeleton />}>
        {list.length === 0 ? (
          <EmptyState
            icon="users"
            title={t('people.empty.title')}
            body={t('people.empty.body')}
            ctaLabel={t('people.add.title')}
            onPress={addPerson}
          />
        ) : (
          <Animated.FlatList
            ref={listRef}
            data={sections}
            keyExtractor={(s) => s.key}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[styles.pad, { paddingBottom: bottom }]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.textSecondary}
              />
            }
            ListHeaderComponent={
              <View style={styles.top}>
                <PillSearch value={query} onChangeText={setQuery} placeholder={t('people.search')} />
                <PillSegments
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { key: 'all', label: t('people.seg.all'), count: list.length },
                    { key: 'theyOwe', label: t('people.seg.theyOwe'), count: totals.receiveCount },
                    { key: 'iOwe', label: t('people.seg.iOwe'), count: totals.payCount },
                  ]}
                />
                <View style={styles.entryActions}>
                  <PillButton
                    size="sm"
                    flex
                    icon="arrowup"
                    iconColor={colors.moneyOut}
                    label={t('people.detail.iGave')}
                    onPress={() => addEntry('gave')}
                  />
                  <PillButton
                    size="sm"
                    flex
                    icon="arrowdown"
                    iconColor={colors.moneyIn}
                    label={t('people.detail.iGot')}
                    onPress={() => addEntry('received')}
                  />
                </View>
                <PillButton
                  size="sm"
                  icon="calendar"
                  label={t('people.month.open')}
                  onPress={() => safePush(peopleMonthRoute())}
                />
              </View>
            }
            ItemSeparatorComponent={SectionGap}
            renderItem={({ item, index }) => (
              <View>
                <RevealView index={entrance ? offsets[index] : 0}>
                  <SectionHead
                    title={t(GROUP_TITLE[item.key])}
                    right={
                      item.key !== 'settled' ? (
                        <Subtotal
                          amount={item.subtotal}
                          tone={item.key === 'theyOwe' ? 'in' : 'out'}
                        />
                      ) : undefined
                    }
                  />
                </RevealView>
                <SurfaceCard>
                  {item.rows.map((p, i) => (
                    <PeopleListRow
                      key={p.id}
                      index={offsets[index] + i}
                      first={i === 0}
                      entrance={entrance}
                      name={p.name}
                      balance={p.balance}
                      lastActivity={lastActivityLabel(p.person.entries, todayKey, language)}
                      liveShare={shares[p.id]}
                      onPress={() => safePush(`/person/${p.id}`)}
                      onLongPress={() => confirmMoveToBinPerson(p.id, p.name)}
                      onRemind={() => remind(p)}
                    />
                  ))}
                </SurfaceCard>
              </View>
            )}
            ListEmptyComponent={
              <AppText variant="body" tone="secondary" style={styles.none}>
                {t('people.noneFound')}
              </AppText>
            }
          />
        )}
      </SkeletonSwap>
      {remindPerson ? (
        <RemindSheet
          person={remindPerson}
          todayKey={todayKey}
          visible={remindOpen}
          onClose={() => setRemindOpen(false)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pad: { paddingHorizontal: GUTTER },
  top: { gap: spacing.stackGap, paddingTop: spacing.sm },
  gap: { height: spacing.xs },
  entryActions: { flexDirection: 'row', gap: spacing.stackGap },
  none: { paddingVertical: spacing.lg },
});
