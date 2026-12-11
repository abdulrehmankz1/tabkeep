import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../../src/components/icons';
import { FadeInUpView } from '../../src/components/motion/FadeInUpView';
import {
  Monogram,
  PageTitle,
  SettingsGroup,
  SettingsRow,
  SurfaceCard,
  TILE_INSET,
} from '../../src/components/settings/SettingsList';
import { dotColorFor, formatLastSynced, useSyncKind } from '../../src/components/SyncStatusPill';
import { ActionButton, AppText, useTabBarSpace } from '../../src/components/ui';
import { CURRENCIES } from '../../src/data/currencies';
import { exportExpensesCsv } from '../../src/lib/csvExport';
import { haptics } from '../../src/lib/haptics';
import { LANGUAGE_LABELS, useT } from '../../src/i18n';
import { safePush } from '../../src/lib/navGuard';
import { useScrollToTopOnBlur } from '../../src/lib/useScrollToTopOnBlur';
import { syncNow } from '../../src/lib/sync/syncEngine';
import { useAppFlowStore } from '../../src/store/useAppFlowStore';
import { useDialogStore } from '../../src/store/useDialogStore';
import { useExpensesStore } from '../../src/store/useExpensesStore';
import { useProfile } from '../../src/store/useProfileStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { useSyncStore } from '../../src/store/useSyncStore';
import { borderWidth, controlHeight, radius, spacing, useTheme } from '../../src/theme';

export default function Account() {
  const t = useT();
  const colors = useTheme();
  const bottom = useTabBarSpace();
  const { kind, canSync } = useSyncKind();
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const currencyCode = useSettingsStore((s) => s.currencyCode);
  const themePreference = useSettingsStore((s) => s.themePreference);
  const language = useSettingsStore((s) => s.language);
  const signOut = useAppFlowStore((s) => s.signOut);
  const expenses = useExpensesStore((s) => s.expenses);
  const profile = useProfile();
  const currency = CURRENCIES.find((c) => c.code === currencyCode) ?? CURRENCIES[0];
  const [exporting, setExporting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTopOnBlur(scrollRef);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  async function handleExportCsv() {
    if (exporting) return;
    haptics.tap();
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

  function go(route: Parameters<typeof safePush>[0]) {
    return () => {
      haptics.tap();
      safePush(route);
    };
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

  let syncValue: string;
  if (kind === 'local') syncValue = t('sync.row.off');
  else if (kind === 'syncing' || kind === 'connecting') syncValue = t('sync.pill.syncing');
  else if (kind === 'synced') {
    syncValue =
      lastSyncedAt === null
        ? t('sync.pill.synced')
        : t('sync.row.synced', {
            when: formatLastSynced(lastSyncedAt, Math.max(now, lastSyncedAt), language),
          });
  } else syncValue = t(`sync.pill.${kind}`);

  const syncing = kind === 'syncing' || kind === 'connecting';
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const displayName = profile.name || t('account.addName');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <PageTitle title={t('account.title')} />

        <FadeInUpView index={0}>
          <SurfaceCard style={styles.profileCard}>
            <Pressable
              onPress={go('/profile')}
              style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={[
                displayName,
                profile.email,
                profile.phone,
                t('account.profile.title'),
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <Monogram name={profile.name} photo={profile.photo} size={56} />
              <View style={styles.profileMain}>
                <AppText variant="title">{displayName}</AppText>
                {profile.email ? (
                  <AppText variant="caption" tone="secondary" numberOfLines={1} ellipsizeMode="middle">
                    {profile.email}
                  </AppText>
                ) : null}
                {profile.phone ? (
                  <AppText variant="meta" tone="tertiary">
                    {profile.phone}
                  </AppText>
                ) : null}
              </View>
              <View style={[styles.editChip, { borderColor: colors.border }]}>
                <Icon name="edit" size={16} color={colors.textPrimary} />
                <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant="label">{t('common.edit')}</AppText>
              </View>
            </Pressable>
          </SurfaceCard>
        </FadeInUpView>

        <FadeInUpView index={1}>
          <SettingsGroup inset={TILE_INSET}>
            <SettingsRow
              icon="cloud"
              iconBadge={dotColorFor(kind, colors)}
              title={t('sync.card.title')}
              meta={syncValue}
              chevron={false}
              accessibilityLabel={`${t('sync.card.title')}, ${syncValue}`}
              trailing={
                canSync ? (
                  <ActionButton
                    size="sm"
                    variant="secondary"
                    label={t('sync.card.syncNow')}
                    onPress={handleSyncNow}
                    loading={syncing}
                  />
                ) : undefined
              }
            />
          </SettingsGroup>
        </FadeInUpView>

        <FadeInUpView index={2}>
          <SettingsGroup title={t('account.preferences')} inset={TILE_INSET}>
            <SettingsRow
              icon="currency"
              title={t('settings.currency.title')}
              value={`${currency.code} (${currency.symbol})`}
              onPress={go('/currency')}
            />
            <SettingsRow
              icon="theme"
              title={t('settings.theme.title')}
              value={t(`settings.theme.${themePreference}`)}
              onPress={go('/theme')}
            />
            <SettingsRow
              icon="languages"
              title={t('settings.language.title')}
              value={LANGUAGE_LABELS[language]}
              onPress={go('/language')}
            />
          </SettingsGroup>
        </FadeInUpView>

        <FadeInUpView index={3}>
          <SettingsGroup title={t('account.tools')} inset={TILE_INSET}>
            <SettingsRow
              icon="calculator"
              title={t('account.calculator')}
              onPress={go('/calculator')}
            />
          </SettingsGroup>
        </FadeInUpView>

        <FadeInUpView index={4}>
          <SettingsGroup title={t('account.yourData')} inset={TILE_INSET}>
            <SettingsRow icon="sync" title={t('account.syncBackup')} onPress={go('/backup')} />
            <SettingsRow icon="table" title={t('account.logSheets')} onPress={go('/log-sheets')} />
            <SettingsRow
              icon="receipt"
              title={t('account.exportCsv')}
              value={exporting ? t('account.exporting') : undefined}
              onPress={handleExportCsv}
            />
            <SettingsRow icon="trash" title={t('account.bin')} onPress={go('/bin')} />
          </SettingsGroup>
        </FadeInUpView>

        <FadeInUpView index={5}>
          <SettingsGroup title={t('account.more')} inset={TILE_INSET}>
            <SettingsRow icon="info" title={t('account.about')} onPress={go('/about')} />
          </SettingsGroup>
        </FadeInUpView>

        <FadeInUpView index={5}>
          <Pressable
            onPress={handleLogout}
            style={({ pressed }) => [
              styles.logout,
              { backgroundColor: colors.bgSurface, borderColor: colors.border },
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('account.logout')}
          >
            <Icon name="logout" size={20} color={colors.moneyOut} />
            <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} variant="button" tone="out">
              {t('account.logout')}
            </AppText>
          </Pressable>
          <AppText variant="meta" tone="tertiary" align="center" style={styles.version}>
            {t('about.version', { version })}
          </AppText>
        </FadeInUpView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.md },
  profileCard: { marginTop: spacing.md },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    minHeight: 88,
  },
  pressed: { opacity: 0.7 },
  profileMain: { flex: 1, minWidth: 0, gap: 2 },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    minHeight: controlHeight.chip,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radius.pill,
    borderWidth: borderWidth.hairline,
    flexShrink: 1,
  },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: controlHeight.button,
    marginTop: spacing.xl,
    borderRadius: radius.pill,
    borderWidth: borderWidth.hairline,
  },
  version: { marginTop: spacing.md },
});
