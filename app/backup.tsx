import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LedgerRow, LedgerSection } from '../src/components/ledger/LedgerList';
import { ScreenHeader } from '../src/components/ledger/ScreenHeader';
import { exportBackup, importBackup } from '../src/lib/backup';
import { haptics } from '../src/lib/haptics';
import { useDialogStore } from '../src/store/useDialogStore';
import { spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';

export default function Backup() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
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

  const exportSub =
    busy === 'export'
      ? t('backup.creating')
      : lastBackupAt
        ? t('backup.last', { time: lastBackupAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) })
        : t('backup.backupNowDesc');

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScreenHeader title={t('account.syncBackup')} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.note}>{t('backup.note')}</Text>
        <LedgerSection>
          <LedgerRow
            icon="arrowout"
            iconColor={colors.brand}
            title={t('backup.backupNow')}
            subtitle={exportSub}
            onPress={handleExport}
            disabled={!!busy}
            trailing={busy === 'export' ? <ActivityIndicator color={colors.brand} /> : undefined}
          />
          <LedgerRow
            icon="arrowin"
            iconColor={colors.moneyOut}
            title={t('backup.restore')}
            subtitle={busy === 'import' ? t('backup.restoring') : t('backup.restoreDesc')}
            onPress={handleImport}
            disabled={!!busy}
            trailing={busy === 'import' ? <ActivityIndicator color={colors.brand} /> : undefined}
          />
        </LedgerSection>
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
      paddingBottom: spacing.xl,
    },
    note: {
      ...textStyles.caption,
      fontSize: 14,
      lineHeight: 19,
      color: colors.textSecondary,
      marginTop: spacing.xs,
      marginBottom: -spacing.sm,
    },
  });
