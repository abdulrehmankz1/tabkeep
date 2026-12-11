import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  PageTitle,
  SettingsGroup,
  SettingsNote,
  SettingsRow,
  TILE_INSET,
} from '../src/components/settings/SettingsList';
import { FadeInUpView } from '../src/components/motion/FadeInUpView';
import { ScreenHeader } from '../src/components/ui';
import { useT } from '../src/i18n';
import { exportBackup, importBackup } from '../src/lib/backup';
import { haptics } from '../src/lib/haptics';
import { useDialogStore } from '../src/store/useDialogStore';
import { spacing, useTheme } from '../src/theme';

export default function Backup() {
  const t = useT();
  const colors = useTheme();
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<Date | null>(null);

  function showError(message: string) {
    useDialogStore.getState().show({
      title: t('backup.errorTitle'),
      message,
      confirmText: t('common.gotIt'),
      onConfirm: () => {},
    });
  }

  async function handleExport() {
    if (busy) return;
    setBusy('export');
    try {
      await exportBackup();
      haptics.success();
      setLastBackupAt(new Date());
    } catch {
      showError(t('backup.exportFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function handleImport() {
    if (busy) return;
    useDialogStore.getState().show({
      title: t('backup.restoreTitle'),
      message: t('backup.restoreMsg'),
      confirmText: t('backup.chooseFile'),
      destructive: true,
      onConfirm: () => runImport(),
    });
  }

  async function runImport() {
    setBusy('import');
    try {
      const result = await importBackup();
      if (result === 'restored') {
        useDialogStore.getState().show({
          title: t('backup.restoredTitle'),
          message: t('backup.restoredMsg'),
          confirmText: t('common.done'),
          onConfirm: () => {},
        });
      }
    } catch {
      showError(t('backup.importFailed'));
    } finally {
      setBusy(null);
    }
  }

  const exportMeta =
    busy === 'export'
      ? t('backup.creating')
      : lastBackupAt
        ? t('backup.last', {
            time: lastBackupAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
          })
        : t('backup.backupNowDesc');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <PageTitle title={t('account.syncBackup')} />
        <FadeInUpView index={0}>
          <SettingsGroup style={styles.list} inset={TILE_INSET}>
            <SettingsRow
              icon="download"
              title={t('backup.backupNow')}
              meta={exportMeta}
              onPress={handleExport}
              disabled={!!busy}
              trailing={
                busy === 'export' ? <ActivityIndicator color={colors.textPrimary} /> : undefined
              }
            />
            <SettingsRow
              icon="rotateccw"
              title={t('backup.restore')}
              meta={busy === 'import' ? t('backup.restoring') : t('backup.restoreDesc')}
              onPress={handleImport}
              disabled={!!busy}
              trailing={
                busy === 'import' ? <ActivityIndicator color={colors.textPrimary} /> : undefined
              }
            />
          </SettingsGroup>
        </FadeInUpView>
        <FadeInUpView index={1}>
          <SettingsNote>{t('backup.note')}</SettingsNote>
        </FadeInUpView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl },
  list: { marginTop: spacing.md },
});
