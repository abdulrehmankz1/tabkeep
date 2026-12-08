import { useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useT } from '../../src/i18n';
import { EmptyState } from '../../src/components/EmptyState';
import { ErrorState } from '../../src/components/ErrorState';
import { Icon } from '../../src/components/icons';
import { useTodayKey } from '../../src/components/home/useTodayKey';
import { MarginRule, Money } from '../../src/components/people/ledger';
import { lastActivityLabel } from '../../src/components/people/personStats';
import { PersonRow } from '../../src/components/people/PersonRow';
import { PressableScale } from '../../src/components/people/PressableScale';
import { LoadingSkeleton } from '../../src/components/LoadingSkeleton';
import { calculateBalance } from '../../src/lib/balance';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { safePush } from '../../src/lib/navGuard';
import { useMockRefresh } from '../../src/lib/useMockRefresh';
import { confirmMoveToBinPerson, usePeopleStore } from '../../src/store/usePeopleStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { useShareStore } from '../../src/store/useShareStore';
import { fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../../src/theme';

type Status = 'loading' | 'success' | 'error';

export default function People() {
  const t = useT();
  const todayKey = useTodayKey();
  const allPeople = usePeopleStore((s) => s.people);
  useSettingsStore((s) => s.currencyCode);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [query, setQuery] = useState('');
  const shares = useShareStore((s) => s.shares);
  useEffect(() => {
    useShareStore.getState().startPolling();
    return () => useShareStore.getState().stopPolling();
  }, []);
  const [status, setStatus] = useState<Status>('loading');
  const { refreshing, onRefresh } = useMockRefresh();

  useEffect(() => {
    const timer = setTimeout(() => setStatus('success'), 500);
    return () => clearTimeout(timer);
  }, []);

  function retry() {
    setStatus('loading');
    setTimeout(() => setStatus('success'), 500);
  }

  const balances = useMemo(
    () =>
      allPeople
        .filter((p) => !p.deletedAt)
        .map((p) => ({ ...p, balance: calculateBalance(p.entries) })),
    [allPeople],
  );
  const youllReceive = useMemo(
    () => balances.filter((p) => p.balance > 0).reduce((s, p) => s + p.balance, 0),
    [balances],
  );
  const youllPay = useMemo(
    () => balances.filter((p) => p.balance < 0).reduce((s, p) => s + Math.abs(p.balance), 0),
    [balances],
  );
  const filtered = useMemo(
    () => balances.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())),
    [balances, query],
  );

  const title = (
    <Text style={styles.title} accessibilityRole="header">
      {t('people.title')}
    </Text>
  );

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.list}>
          {title}
          <LoadingSkeleton rows={5} rowHeight={60} />
        </View>
      </SafeAreaView>
    );
  }

  if (status === 'error') {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.list}>{title}</View>
        <ErrorState body={t('people.loadError')} onRetry={retry} />
      </SafeAreaView>
    );
  }

  if (balances.length === 0) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.list}>{title}</View>
        <EmptyState
          icon="users"
          title={t('people.empty.title')}
          body={t('people.empty.body')}
          ctaLabel={t('people.empty.cta')}
          onPress={() => safePush('/add-person')}
        />
      </SafeAreaView>
    );
  }

  const lastIndex = filtered.length - 1;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />
        }
        ListHeaderComponent={
          <>
            {title}
            <View style={styles.duo}>
              <View
                style={styles.duoCell}
                accessible
                accessibilityLabel={`${t('people.willReceive')} ${formatAmount(youllReceive)}`}
              >
                <Text style={styles.label}>{t('people.willReceive')}</Text>
                <Money paisas={youllReceive} size={24} color={colors.moneyIn} style={styles.duoValue} />
              </View>
              <MarginRule />
              <View
                style={styles.duoCell}
                accessible
                accessibilityLabel={`${t('people.willPay')} ${formatAmount(youllPay)}`}
              >
                <Text style={styles.label}>{t('people.willPay')}</Text>
                <Money paisas={youllPay} size={24} color={colors.moneyOut} style={styles.duoValue} />
              </View>
            </View>
            <View style={styles.searchBar}>
              <Icon name="search" size={18} color={colors.textTertiary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('people.search')}
                placeholderTextColor={colors.textTertiary}
                style={styles.searchInput}
                accessibilityLabel={t('people.search')}
                returnKeyType="search"
              />
              {query.length > 0 && (
                <PressableScale
                  style={styles.clear}
                  onPress={() => setQuery('')}
                  accessibilityLabel={t('people.searchClear')}
                >
                  <Icon name="x" size={16} color={colors.textTertiary} />
                </PressableScale>
              )}
            </View>
          </>
        }
        renderItem={({ item, index }) => (
          <Animated.View
            entering={FadeInDown.duration(260).delay(Math.min(index, 8) * 45)}
            style={[styles.sheetSide, index === 0 && styles.sheetTop, index === lastIndex && styles.sheetBottom]}
          >
            <PersonRow
              name={item.name}
              balance={item.balance}
              last={index === lastIndex}
              lastActivity={lastActivityLabel(item.entries, todayKey)}
              liveShare={shares[item.id]}
              onPress={() => safePush(`/person/${item.id}`)}
              onLongPress={() => confirmMoveToBinPerson(item.id, item.name)}
            />
          </Animated.View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>{t('people.noneFound')}</Text>}
        ListFooterComponent={
          <PressableScale
            style={styles.addGhost}
            scaleTo={0.98}
            onPress={() => {
              haptics.tap();
              safePush('/add-person');
            }}
            accessibilityLabel={t('people.empty.cta')}
          >
            <Icon name="plus" size={18} color={colors.brand} />
            <Text style={styles.addGhostText}>{t('people.empty.cta')}</Text>
          </PressableScale>
        }
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    list: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm + 4,
      paddingBottom: spacing.xl,
    },
    title: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
      minHeight: 44,
      textAlignVertical: 'center',
      marginBottom: spacing.sm + 4,
    },
    duo: {
      flexDirection: 'row',
      borderWidth: 1,
      borderColor: colors.rule,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    duoCell: {
      flex: 1,
      padding: spacing.md,
      minWidth: 0,
    },
    duoValue: {
      marginTop: 10,
    },
    label: {
      ...textStyles.label,
      color: colors.textTertiary,
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      height: 44,
      paddingLeft: spacing.sm + 4,
      marginTop: spacing.md,
      marginBottom: spacing.sm + 4,
      borderWidth: 1,
      borderColor: colors.rule,
      borderRadius: radius.button,
      backgroundColor: colors.raised,
    },
    searchInput: {
      flex: 1,
      height: 44,
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.body,
      paddingVertical: 0,
    },
    clear: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sheetSide: {
      backgroundColor: colors.surface,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: colors.rule,
      paddingHorizontal: spacing.sm + 4,
    },
    sheetTop: {
      borderTopWidth: 1,
      borderTopLeftRadius: radius.card,
      borderTopRightRadius: radius.card,
      paddingTop: spacing.xs,
    },
    sheetBottom: {
      borderBottomWidth: 1,
      borderBottomLeftRadius: radius.card,
      borderBottomRightRadius: radius.card,
      paddingBottom: spacing.xs,
    },
    addGhost: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      height: 48,
      marginTop: spacing.md,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.textTertiary,
      borderRadius: radius.button,
    },
    addGhostText: {
      color: colors.brand,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    empty: {
      ...textStyles.body,
      color: colors.textTertiary,
      textAlign: 'center',
      paddingVertical: spacing.lg,
    },
  });
