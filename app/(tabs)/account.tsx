import Constants from 'expo-constants';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar } from '../../src/components/Avatar';
import { dotColorFor, formatLastSynced, useSyncKind } from '../../src/components/SyncStatusPill';
import { Icon, IconName } from '../../src/components/icons';
import { DoubleRule, LedgerRow, LedgerSection } from '../../src/components/ledger/LedgerList';
import { CURRENCIES } from '../../src/data/currencies';
import { exportExpensesCsv } from '../../src/lib/csvExport';
import { haptics } from '../../src/lib/haptics';
import { safePush } from '../../src/lib/navGuard';
import { LANGUAGE_LABELS, useT } from '../../src/i18n';
import { syncNow } from '../../src/lib/sync/syncEngine';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { useDialogStore } from '../../src/store/useDialogStore';
import { useExpensesStore } from '../../src/store/useExpensesStore';
import { useSyncStore } from '../../src/store/useSyncStore';
import { useProfile } from '../../src/store/useProfileStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { borderWidth, fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../../src/theme';

type Route = '/currency' | '/bin' | '/about' | '/theme' | '/backup' | '/log-sheets' | '/profile' | '/calculator' | '/language';

interface SettingItem {
  label: string;
  value: string;
  icon: IconName;
  route?: Route;
  onPress?: () => void;
}

interface SettingGroup {
  title: string;
  items: SettingItem[];
}

export default function Account() {
  const t = useT();
  const { kind, canSync } = useSyncKind();
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const lastError = useSyncStore((s) => s.lastError);
  const currencyCode = useSettingsStore((s) => s.currencyCode);
  const themePreference = useSettingsStore((s) => s.themePreference);
  const language = useSettingsStore((s) => s.language);
  const signOut = useAppFlowStore((s) => s.signOut);
  const expenses = useExpensesStore((s) => s.expenses);
  const profile = useProfile();
  const currency = CURRENCIES.find((c) => c.code === currencyCode) ?? CURRENCIES[0];
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [exporting, setExporting] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  async function handleExportCsv() {
    if (exporting) return;
    setExporting(true);
    try {
      await exportExpensesCsv(expenses);
      haptics.success();
    } catch {
      useDialogStore.getState().show({
        title: t('account.exportFailed'),
        message: t('account.exportFailedMsg'),
        confirmText: t('common.gotIt'),
        onConfirm: () => {},
      });
    } finally {
      setExporting(false);
    }
  }

  const groups: SettingGroup[] = [
    {
      title: t('account.preferences'),
      items: [
        { label: t('settings.currency.title'), value: `${currency.code} (${currency.symbol})`, icon: 'currency', route: '/currency' },
        { label: t('settings.theme.title'), value: t(`settings.theme.${themePreference}`), icon: 'theme', route: '/theme' },
        { label: t('settings.language.title'), value: LANGUAGE_LABELS[language], icon: 'languages', route: '/language' },
      ],
    },
    {
      title: t('account.tools'),
      items: [{ label: t('account.calculator'), value: '', icon: 'calculator', route: '/calculator' }],
    },
    {
      title: t('account.yourData'),
      items: [
        { label: t('account.syncBackup'), value: '', icon: 'sync', route: '/backup' },
        { label: t('account.logSheets'), value: '', icon: 'table', route: '/log-sheets' },
        { label: t('account.exportCsv'), value: exporting ? t('account.exporting') : '', icon: 'receipt', onPress: handleExportCsv },
        { label: t('account.bin'), value: '', icon: 'trash', route: '/bin' },
      ],
    },
    {
      title: t('account.more'),
      items: [{ label: t('account.about'), value: '', icon: 'info', route: '/about' }],
    },
  ];

  function handlePress(item: SettingItem) {
    haptics.tap();
    if (item.onPress) {
      item.onPress();
    } else if (item.route) {
      safePush(item.route);
    }
  }

  function handleLogout() {
    useDialogStore.getState().show({
      title: t('account.logoutTitle'),
      message: t('account.logoutMsg'),
      confirmText: t('account.logout'),
      destructive: true,
      onConfirm: () => {
        signOut().catch((error) => {
          console.error('[account] sign out failed', error);
          useDialogStore.getState().show({
            title: t('account.logoutFailed'),
            message: t('account.logoutFailedMsg'),
            confirmText: t('common.ok'),
            onConfirm: () => {},
          });
        });
      },
    });
  }

  function handleSyncNow() {
    if (!canSync) return;
    haptics.tap();
    syncNow().catch(() => {});
  }

  const isLocal = kind === 'local';
  const syncing = kind === 'syncing';
  const lastSyncedText =
    lastSyncedAt === null
      ? t('sync.card.neverSynced')
      : t('sync.card.lastSynced', { when: formatLastSynced(lastSyncedAt, Math.max(now, lastSyncedAt), language) });
  const displayName = profile.name || t('account.addName');

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title} accessibilityRole="header">
          {t('account.title')}
        </Text>
        <DoubleRule />

        <Pressable
          style={({ pressed }) => [styles.profileCard, pressed && styles.pressed]}
          onPress={() => {
            haptics.tap();
            safePush('/profile');
          }}
          accessibilityRole="button"
          accessibilityLabel={[displayName, profile.email, profile.phone, t('account.profile.title')].filter(Boolean).join(', ')}
        >
          <Avatar name={profile.name} photo={profile.photo} size={56} />
          <View style={styles.profileText}>
            <Text style={styles.profileName} numberOfLines={1}>
              {displayName}
            </Text>
            {!!profile.email && (
              <Text style={styles.profileMeta} numberOfLines={1}>
                {profile.email}
              </Text>
            )}
            {!!profile.phone && (
              <Text style={styles.profileMono} numberOfLines={1}>
                {profile.phone}
              </Text>
            )}
          </View>
          <View style={styles.editChip}>
            <Icon name="edit" size={14} color={colors.brand} />
            <Text style={styles.editChipText} numberOfLines={1}>
              {t('common.edit')}
            </Text>
          </View>
        </Pressable>

        <View style={styles.syncCard}>
          <View style={styles.syncHeader}>
            <Icon name="sync" size={18} color={colors.brand} />
            <Text style={styles.syncTitle} numberOfLines={1}>
              {t('sync.card.title')}
            </Text>
          </View>
          <View style={styles.syncStatusRow}>
            <View style={[styles.syncDot, { backgroundColor: dotColorFor(kind, colors) }]} />
            <Text style={styles.syncStatus}>{t(`sync.pill.${kind}`)}</Text>
          </View>
          {isLocal ? (
            <Text style={styles.syncMeta}>{t('sync.card.localHint')}</Text>
          ) : (
            <>
              <Text style={styles.syncMeta}>{lastSyncedText}</Text>
              {kind === 'error' && !!lastError && (
                <Text style={styles.syncError} numberOfLines={2}>
                  {t('sync.card.errorDetail', { error: lastError })}
                </Text>
              )}
              <Pressable
                style={({ pressed }) => [styles.syncButton, !canSync && styles.syncButtonDisabled, pressed && styles.pressed]}
                onPress={handleSyncNow}
                disabled={!canSync}
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSync, busy: syncing }}
                accessibilityLabel={syncing ? t('sync.card.syncingButton') : t('sync.card.syncNow')}
              >
                <Text style={styles.syncButtonText} numberOfLines={1}>
                  {syncing ? t('sync.card.syncingButton') : t('sync.card.syncNow')}
                </Text>
              </Pressable>
            </>
          )}
        </View>

        {groups.map((group) => (
          <LedgerSection key={group.title} label={group.title}>
            {group.items.map((item) => (
              <LedgerRow
                key={item.label}
                icon={item.icon}
                title={item.label}
                value={item.value}
                onPress={() => handlePress(item)}
              />
            ))}
          </LedgerSection>
        ))}

        <Pressable
          style={({ pressed }) => [styles.logout, pressed && styles.pressed]}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel={t('account.logout')}
        >
          <Icon name="logout" size={18} color={colors.moneyOut} />
          <Text style={styles.logoutText}>{t('account.logout')}</Text>
        </Pressable>
        <Text style={styles.version}>{t('about.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.paper,
    },
    content: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: 120,
    },
    title: {
      ...textStyles.screenTitle,
      color: colors.textPrimary,
      marginBottom: spacing.md - spacing.xs,
    },
    profileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      borderLeftWidth: borderWidth.margin,
      borderLeftColor: colors.ledgerMargin,
      padding: spacing.md,
      marginTop: spacing.md,
    },
    pressed: {
      backgroundColor: colors.raised,
    },
    syncCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      padding: spacing.md,
      marginTop: spacing.md,
      gap: spacing.sm,
    },
    syncHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    syncTitle: {
      flexShrink: 1,
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.headingSemiBold,
    },
    syncStatusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    syncDot: {
      width: 8,
      height: 8,
      borderRadius: radius.full,
    },
    syncStatus: {
      flexShrink: 1,
      color: colors.textPrimary,
      fontSize: 14,
      fontFamily: fontFamily.bodySemiBold,
    },
    syncMeta: {
      ...textStyles.caption,
      fontSize: 14,
      color: colors.textSecondary,
    },
    syncError: {
      ...textStyles.caption,
      color: colors.moneyOut,
    },
    syncButton: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.brand,
    },
    syncButtonDisabled: {
      opacity: 0.5,
    },
    syncButtonText: {
      color: colors.onBrand,
      fontSize: 15,
      fontFamily: fontFamily.bodySemiBold,
    },
    profileText: {
      flex: 1,
      gap: 2,
    },
    profileName: {
      color: colors.textPrimary,
      fontSize: 19,
      lineHeight: 22,
      fontFamily: fontFamily.headingSemiBold,
    },
    profileMeta: {
      ...textStyles.caption,
      fontSize: 14,
      color: colors.textTertiary,
    },
    profileMono: {
      ...textStyles.meta,
      color: colors.textTertiary,
    },
    editChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 2,
      minHeight: 36,
      paddingHorizontal: spacing.md - 2,
      borderRadius: radius.full,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
    },
    editChipText: {
      color: colors.brand,
      fontSize: 14,
      fontFamily: fontFamily.bodySemiBold,
    },
    logout: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: 48,
      marginTop: spacing.lg,
      borderRadius: radius.md,
      borderWidth: borderWidth.hairline,
      borderColor: colors.rule,
      backgroundColor: colors.surface,
    },
    version: {
      ...textStyles.meta,
      color: colors.textTertiary,
      textAlign: 'center',
      marginTop: spacing.md,
    },
    logoutText: {
      color: colors.moneyOut,
      fontSize: 16,
      fontFamily: fontFamily.bodySemiBold,
    },
  });
