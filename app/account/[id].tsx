import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AccountActivityList,
  AccountDetailSkeleton,
  accountScreenStyles,
  openTransfer,
} from '../../src/components/accounts';
import { Icon, type IconName } from '../../src/components/icons';
import { FadeInUpView } from '../../src/components/motion/FadeInUpView';
import { OptionSheet, type SheetOption } from '../../src/components/OptionSheet';
import { PillButton } from '../../src/components/people/kit';
import { SkeletonSwap } from '../../src/components/skeleton/Skeleton';
import { useScreenStatus } from '../../src/components/skeleton/useScreenStatus';
import {
  ActionButton,
  AppText,
  IconButton,
  ScreenHeader,
  splitAmount,
  SummaryCard,
} from '../../src/components/ui';
import { useLanguage, useT } from '../../src/i18n';
import { accountActivity, groupActivityByDay } from '../../src/lib/accountActivity';
import { canRetireAccount } from '../../src/lib/accountForm';
import { themedAccountColor } from '../../src/lib/accountMeta';
import { formatDisplayDate } from '../../src/lib/dateGroup';
import { haptics } from '../../src/lib/haptics';
import { formatAmount } from '../../src/lib/money';
import { safeBack, safePush } from '../../src/lib/navGuard';
import { showActionError } from '../../src/lib/saveError';
import { useAccountBalances, useBalanceInputs } from '../../src/store/financeSelectors';
import {
  archiveAccountWithUndo,
  deleteAccountWithUndo,
  getDefaultAccountId,
  useAccountsStore,
} from '../../src/store/useAccountsStore';
import { useDialogStore } from '../../src/store/useDialogStore';
import { useExpensesStore } from '../../src/store/useExpensesStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { showUndo, useSnackbarStore } from '../../src/store/useSnackbarStore';
import { radius, spacing, useResolvedTheme, useTheme } from '../../src/theme';

const SHEET_HANDOFF_MS = 260;

export default function AccountDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const light = useResolvedTheme() === 'light';
  const insets = useSafeAreaInsets();
  useSettingsStore((s) => s.currencyCode);
  const hydrated = useAccountsStore((s) => s.hydrated);
  const accounts = useAccountsStore((s) => s.accounts);
  const account = accounts.find((a) => a.id === id && !a.deletedAt);
  const inputs = useBalanceInputs();
  const expenses = useExpensesStore((s) => s.expenses);
  const balances = useAccountBalances();
  const { status } = useScreenStatus(hydrated);
  const [moreOpen, setMoreOpen] = useState(false);

  const days = useMemo(
    () => (account ? groupActivityByDay(accountActivity(account.id, { ...inputs, expenses })) : []),
    [account, inputs, expenses],
  );

  if (!account) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
        <ScreenHeader backLabel={t('accounts.back')} />
        {hydrated ? (
          <AppText variant="caption" tone="secondary" align="center" style={styles.missing}>
            {t('accounts.detail.missing')}
          </AppText>
        ) : (
          <AccountDetailSkeleton />
        )}
      </SafeAreaView>
    );
  }

  const current = account;
  const balance = balances.get(current.id) ?? 0;
  const parts = splitAmount(balance);
  const tint = themedAccountColor(current.color, light);
  const kind = t(`accounts.kind.${current.kind}`);
  const startLabel = formatDisplayDate(new Date(current.balanceStartAt), language);

  function explainLast() {
    useDialogStore.getState().show({
      title: t('accounts.detail.lastTitle'),
      message: t('accounts.detail.lastBody'),
      confirmText: t('accounts.list.add'),
      onConfirm: () => safePush('/add-account'),
    });
  }

  function later(task: () => void) {
    setMoreOpen(false);
    setTimeout(task, SHEET_HANDOFF_MS);
  }

  async function makeDefault() {
    setMoreOpen(false);
    const previous = getDefaultAccountId();
    try {
      await useAccountsStore.getState().setDefaultAccount(current.id);
      haptics.success();
      showUndo(t('accounts.detail.defaultSet', { name: current.name }), () =>
        previous ? useAccountsStore.getState().setDefaultAccount(previous) : undefined,
      );
    } catch (error) {
      showActionError(t('accounts.detail.error'), error);
    }
  }

  async function unarchive() {
    setMoreOpen(false);
    try {
      await useAccountsStore.getState().unarchiveAccount(current.id);
      useSnackbarStore.getState().show({ message: t('accounts.detail.unarchived') });
    } catch (error) {
      showActionError(t('accounts.detail.error'), error);
    }
  }

  function archive() {
    later(() => {
      if (!canRetireAccount(current, useAccountsStore.getState().accounts)) explainLast();
      else archiveAccountWithUndo(current.id);
    });
  }

  function moveToBin() {
    later(() => {
      if (!canRetireAccount(current, useAccountsStore.getState().accounts)) {
        explainLast();
        return;
      }
      useDialogStore.getState().show({
        title: t('accounts.detail.deleteTitle', { name: current.name }),
        message: t('accounts.detail.deleteMsg'),
        confirmText: t('accounts.detail.delete'),
        destructive: true,
        onConfirm: async () => {
          if (await deleteAccountWithUndo(current.id)) safeBack();
        },
      });
    });
  }

  const options: SheetOption[] = [
    ...(!current.isDefault && !current.archived
      ? [
          {
            key: 'default',
            icon: 'check' as IconName,
            title: t('accounts.detail.setDefault'),
            body: t('accounts.detail.setDefaultBody'),
            onPress: makeDefault,
          },
        ]
      : []),
    current.archived
      ? {
          key: 'unarchive',
          icon: 'download',
          title: t('accounts.detail.unarchive'),
          body: t('accounts.detail.unarchiveBody'),
          onPress: unarchive,
        }
      : {
          key: 'archive',
          icon: 'lock',
          title: t('accounts.detail.archive'),
          body: t('accounts.detail.archiveBody'),
          onPress: archive,
        },
    {
      key: 'bin',
      icon: 'trash',
      title: t('accounts.detail.delete'),
      body: t('accounts.detail.deleteBody'),
      danger: true,
      onPress: moveToBin,
    },
  ];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader
        title={current.name}
        backLabel={t('accounts.back')}
        right={
          <IconButton
            icon="more"
            accessibilityLabel={t('accounts.detail.more')}
            onPress={() => {
              haptics.tap();
              setMoreOpen(true);
            }}
          />
        }
      />
      <SkeletonSwap loading={status !== 'success'} skeleton={<AccountDetailSkeleton />}>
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
              testID="account-summary"
              layout="compact"
              tone={balance < 0 ? 'out' : 'neutral'}
              leading={<Icon name={current.icon as IconName} size={20} color={tint} />}
              eyebrow={t('accounts.detail.balance')}
              trailing={current.isDefault ? `${kind} · ${t('accounts.default')}` : kind}
              valuePrefix={[parts.negative ? '−' : '', parts.symbol].filter(Boolean).join(' ')}
              value={parts.number}
              stats={[
                {
                  key: 'opening',
                  label: t('accounts.detail.opening'),
                  value: formatAmount(current.openingBalance),
                },
                {
                  key: 'start',
                  label: t('accounts.detail.countedFrom'),
                  value: startLabel,
                  accessibilityLabel: t('accounts.detail.countedFromValue', { date: startLabel }),
                },
              ]}
            />
          </FadeInUpView>

          {current.archived && (
            <View
              testID="account-archived-banner"
              style={[styles.banner, { backgroundColor: colors.bgSurfaceAlt }]}
            >
              <AppText variant="caption" tone="secondary" style={styles.bannerText}>
                {t('accounts.detail.archivedBanner')}
              </AppText>
              <ActionButton
                size="sm"
                variant="secondary"
                label={t('accounts.detail.unarchive')}
                onPress={unarchive}
              />
            </View>
          )}

          <FadeInUpView index={1} style={accountScreenStyles.pair}>
            <PillButton
              variant="ink"
              flex
              icon="transfer"
              label={t('accounts.transfer')}
              disabled={current.archived}
              onPress={() => openTransfer(current.id)}
            />
            <PillButton
              flex
              icon="edit"
              label={t('accounts.detail.edit')}
              onPress={() => safePush(`/add-account?id=${encodeURIComponent(current.id)}`)}
            />
          </FadeInUpView>

          <View style={accountScreenStyles.sectionHead}>
            <AppText variant="subtitle" accessibilityRole="header">
              {t('accounts.detail.activity')}
            </AppText>
          </View>
          {days.length === 0 ? (
            <View testID="account-activity-empty" style={styles.empty}>
              <View style={[styles.emptyBadge, { backgroundColor: colors.bgSurfaceAlt }]}>
                <Icon name="history" size={24} color={colors.textSecondary} />
              </View>
              <AppText variant="bodyStrong" align="center">
                {t('accounts.detail.emptyTitle')}
              </AppText>
              <AppText variant="caption" tone="secondary" align="center">
                {t('accounts.detail.emptyBody')}
              </AppText>
            </View>
          ) : (
            <AccountActivityList days={days} accounts={accounts} />
          )}
        </ScrollView>
      </SkeletonSwap>

      <OptionSheet
        visible={moreOpen}
        title={current.name}
        onClose={() => setMoreOpen(false)}
        options={options}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  missing: { marginTop: spacing.xl, paddingHorizontal: spacing.screen },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    marginTop: spacing.stackGap,
    padding: spacing.stackGap,
    borderRadius: radius.card,
  },
  bannerText: { flex: 1 },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  emptyBadge: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
