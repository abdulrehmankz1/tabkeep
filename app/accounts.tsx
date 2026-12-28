import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AccountRow,
  AccountsSkeleton,
  accountScreenStyles,
  openTransfer,
} from '../src/components/accounts';
import { Icon } from '../src/components/icons';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { PillButton } from '../src/components/people/kit';
import { SkeletonSwap } from '../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../src/components/skeleton/useScreenStatus';
import {
  AppText,
  Card,
  EmptyState,
  ScreenHeader,
  splitAmount,
  SummaryCard,
} from '../src/components/ui';
import { useT } from '../src/i18n';
import { splitAccounts } from '../src/lib/accountForm';
import { haptics } from '../src/lib/haptics';
import { formatAmount } from '../src/lib/money';
import { safePush } from '../src/lib/navGuard';
import { useAccountBalances, useMoneySummary } from '../src/store/financeSelectors';
import { useAccountsStore } from '../src/store/useAccountsStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { minTouchTarget, spacing, useTheme } from '../src/theme';

export default function Accounts() {
  const t = useT();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  useSettingsStore((s) => s.currencyCode);
  const hydrated = useAccountsStore((s) => s.hydrated);
  const accounts = useAccountsStore((s) => s.accounts);
  const balances = useAccountBalances();
  const summary = useMoneySummary();
  const { status } = useScreenStatus(hydrated);
  const loading = status !== 'success';
  const { active, archived } = useMemo(() => splitAccounts(accounts), [accounts]);
  const [showArchived, setShowArchived] = useState(false);

  const total = splitAmount(summary.available);
  const open = (id: string) => () => safePush(`/account/${id}`);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader title={t('accounts.title')} backLabel={t('accounts.back')} />
      <SkeletonSwap loading={loading} skeleton={<AccountsSkeleton />}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            accountScreenStyles.screen,
            { paddingBottom: insets.bottom + spacing.xxl },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <FadeInUpView index={0}>
            <SummaryCard
              testID="accounts-summary"
              layout="compact"
              tone={summary.available < 0 ? 'out' : 'neutral'}
              leading={
                <Icon
                  name="wallet"
                  size={20}
                  color={summary.available < 0 ? colors.moneyOut : colors.textPrimary}
                />
              }
              eyebrow={t('accounts.list.totalAvailable')}
              trailing={t('accounts.list.accountCount', { count: active.length })}
              valuePrefix={[total.negative ? '-' : '', total.symbol].filter(Boolean).join(' ')}
              value={total.number}
              stats={[
                {
                  key: 'netWorth',
                  label: t('accounts.list.netWorthStat'),
                  value: formatAmount(summary.netWorth),
                  tone: summary.netWorth < 0 ? 'out' : undefined,
                },
              ]}
            />
          </FadeInUpView>

          <FadeInUpView index={1} style={accountScreenStyles.pair}>
            <PillButton
              variant="ink"
              flex
              icon="plus"
              label={t('accounts.list.add')}
              onPress={() => safePush('/add-account')}
            />
            <PillButton
              flex
              icon="transfer"
              label={t('accounts.transfer')}
              onPress={() => openTransfer()}
            />
          </FadeInUpView>

          {active.length === 0 ? (
            <EmptyState
              icon="wallet"
              title={t('accounts.list.emptyTitle')}
              body={t('accounts.list.emptyBody')}
              ctaLabel={t('accounts.list.add')}
              onPress={() => safePush('/add-account')}
              style={styles.empty}
            />
          ) : (
            <FadeInUpView index={2}>
              <View style={accountScreenStyles.sectionHead}>
                <AppText variant="subtitle" accessibilityRole="header">
                  {t('accounts.list.yourAccounts')}
                </AppText>
              </View>
              <Card testID="accounts-active">
                {active.map((a) => (
                  <AccountRow
                    key={a.id}
                    account={a}
                    balance={balances.get(a.id) ?? 0}
                    onPress={open(a.id)}
                  />
                ))}
              </Card>
            </FadeInUpView>
          )}

          {archived.length > 0 && (
            <FadeInUpView index={3}>
              <Pressable
                testID="accounts-archived-toggle"
                onPress={() => {
                  haptics.tap();
                  setShowArchived((v) => !v);
                }}
                accessibilityRole="button"
                accessibilityState={{ expanded: showArchived }}
                accessibilityLabel={t(
                  showArchived ? 'accounts.list.hideArchived' : 'accounts.list.showArchived',
                )}
                style={({ pressed }) => [styles.archivedHead, pressed && styles.pressed]}
              >
                <AppText variant="label" tone="secondary" style={styles.archivedLabel}>
                  {t('accounts.list.archived', { n: archived.length })}
                </AppText>
                <Icon
                  name={showArchived ? 'chevronup' : 'chevrondown'}
                  size={18}
                  color={colors.textSecondary}
                />
              </Pressable>
              {showArchived && (
                <Card testID="accounts-archived">
                  {archived.map((a) => (
                    <AccountRow
                      key={a.id}
                      account={a}
                      balance={balances.get(a.id) ?? 0}
                      onPress={open(a.id)}
                    />
                  ))}
                </Card>
              )}
            </FadeInUpView>
          )}

          {summary.savedInGoals > 0 && (
            <AppText variant="meta" tone="tertiary" align="center" style={styles.footnote}>
              {t('accounts.list.footnote')}
            </AppText>
          )}
        </ScrollView>
      </SkeletonSwap>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  empty: { paddingTop: spacing.xl },
  archivedHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouchTarget,
    marginTop: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  archivedLabel: { flex: 1 },
  pressed: { opacity: 0.6 },
  footnote: { marginTop: spacing.lg },
});
