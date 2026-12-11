import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from '../../src/components/icons';
import { LogSheetTable } from '../../src/components/LogSheetTable';
import { ZoomableImage } from '../../src/components/ZoomableImage';
import { haptics } from '../../src/lib/haptics';
import { computeLogTotals, formatLogMonth, formatLogNumber } from '../../src/lib/logSheet';
import { customNumberTotals, isBuiltInField, isBuiltInHidden, labelFor } from '../../src/lib/logSheetColumns';
import { downloadLogSheetCsv, downloadLogSheetExcel, runDownload, shareLogSheetCsv } from '../../src/lib/logSheetExport';
import { safePush, safeBack } from '../../src/lib/navGuard';
import { useDialogStore } from '../../src/store/useDialogStore';
import { deleteSheetWithUndo, useLogSheetsStore } from '../../src/store/useLogSheetsStore';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../../src/theme';
import { useT } from '../../src/i18n';

interface Action {
  label: string;
  icon: IconName;
  onPress: () => void;
  destructive?: boolean;
}

export default function LogSheetDetail() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const sheet = useLogSheetsStore((s) => s.sheets.find((x) => x.id === id));
  const setDraft = useLogSheetsStore((s) => s.setDraft);
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState<'csv' | 'xlsx' | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);
  const totals = useMemo(() => (sheet ? computeLogTotals(sheet.rows) : null), [sheet]);
  const customTotals = useMemo(() => (sheet ? customNumberTotals(sheet.rows, sheet.columns) : []), [sheet]);

  if (!sheet || !totals) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.header}>
          <Pressable onPress={() => safeBack()} hitSlop={8}>
            <Icon name="chevronleft" size={22} color={colors.textPrimary} />
          </Pressable>
        </View>
        <Text style={styles.missing}>{t('logsheets.missing')}</Text>
      </SafeAreaView>
    );
  }
  const current = sheet;

  function handleEdit() {
    haptics.tap();
    setDraft({ ...current });
    safePush('/log-sheet-review');
  }

  function handleScanMore() {
    haptics.tap();
    setDraft({ ...current });
    safePush({ pathname: '/scan-log-sheet', params: { mode: 'append', sheetId: current.id } });
  }

  async function handleShare() {
    if (sharing) return;
    setSharing(true);
    try {
      await shareLogSheetCsv(current);
      haptics.success();
    } catch {
      useDialogStore.getState().show({
        title: t('logsheets.shareFailed'),
        message: t('account.exportFailedMsg'),
        confirmText: t('common.gotIt'),
        onConfirm: () => {},
      });
    } finally {
      setSharing(false);
    }
  }

  async function handleDownload(format: 'csv' | 'xlsx') {
    if (downloading) return;
    setDownloading(format);
    if (format === 'xlsx') await runDownload(() => downloadLogSheetExcel(current), 'Excel');
    else await runDownload(() => downloadLogSheetCsv(current), 'CSV');
    setDownloading(null);
  }

  function handleDelete() {
    useDialogStore.getState().show({
      title: t('logsheets.deleteTitle'),
      message: t('logsheets.deleteMsg', { title: current.title }),
      confirmText: t('common.delete'),
      destructive: true,
      onConfirm: () => {
        deleteSheetWithUndo(current.id);
        safeBack();
      },
    });
  }

  const cols = current.columns;
  const stats = [
    { key: 'rhDiff', label: t('logsheets.stat.runningHours'), value: formatLogNumber(totals.rhRun), unit: 'h' },
    { key: 'kwhDiff', label: t('logsheets.stat.amountDiff'), value: formatLogNumber(totals.kwhRun), unit: '' },
    { key: 'diesel', label: labelFor(cols, 'diesel'), value: formatLogNumber(totals.diesel), unit: '' },
    { key: 'maintenance', label: labelFor(cols, 'maintenance'), value: formatLogNumber(totals.maintenance), unit: '' },
    { key: 'cost', label: labelFor(cols, 'cost'), value: formatLogNumber(totals.cost), unit: '' },
  ]
    .filter((s) => !(isBuiltInField(s.key) && isBuiltInHidden(cols, s.key)))
    .concat(customTotals.map((ct) => ({ key: ct.id, label: ct.label, value: formatLogNumber(ct.total), unit: '' })));

  const actions: Action[] = [
    { label: t('common.edit'), icon: 'edit', onPress: handleEdit },
    { label: t('logsheets.scanMore'), icon: 'camera', onPress: handleScanMore },
    { label: t('logsheets.columns'), icon: 'columns', onPress: () => safePush({ pathname: '/log-sheet-columns', params: { sheetId: current.id } }) },
    { label: downloading === 'xlsx' ? t('logsheets.saving') : t('logsheets.downloadExcel'), icon: 'table', onPress: () => handleDownload('xlsx') },
    { label: downloading === 'csv' ? t('logsheets.saving') : t('logsheets.downloadCsv'), icon: 'arrowout', onPress: () => handleDownload('csv') },
    { label: sharing ? t('logsheets.sharing') : t('logsheets.shareCsv'), icon: 'share', onPress: handleShare },
    ...(current.imageUri ? [{ label: t('logsheets.viewPhoto'), icon: 'image' as IconName, onPress: () => setShowPhoto(true) }] : []),
    { label: t('common.delete'), icon: 'trash', onPress: handleDelete, destructive: true },
  ];

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => safeBack()} hitSlop={8}>
          <Icon name="chevronleft" size={22} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title} numberOfLines={1}>
            {current.title}
          </Text>
          <Text style={styles.subtitle}>{formatLogMonth(current.month)}</Text>
        </View>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}>
        <View style={styles.stats}>
          {stats.map((s, i) => (
            <View key={s.key} style={[styles.statCard, i < 2 && styles.statCardWide]}>
              <Text style={styles.statLabel}>{s.label}</Text>
              <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                {s.value || '0'}
                {!!s.unit && <Text style={styles.statUnit}> {s.unit}</Text>}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          {actions.map((a) => (
            <Pressable key={a.label} style={styles.action} onPress={a.onPress}>
              <Icon name={a.icon} size={16} color={a.destructive ? colors.moneyOut : colors.textPrimary} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.actionText, a.destructive && styles.actionTextDestructive]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionLabel}>
          {t('logsheets.rows', { count: current.rows.length })}
        </Text>
        <LogSheetTable rows={current.rows} columns={current.columns} showFlags />
      </ScrollView>

      <Modal visible={showPhoto} transparent animationType="fade" onRequestClose={() => setShowPhoto(false)}>
        <View style={styles.photoOverlay}>
          {!!current.imageUri && (
            <ZoomableImage uri={current.imageUri} style={styles.photoFull} showHint />
          )}
          <Pressable
            style={[styles.photoClose, { top: insets.top + spacing.sm }]}
            onPress={() => setShowPhoto(false)}
            hitSlop={10}
            accessibilityLabel={t('logsheets.closePhoto')}
          >
            <Icon name="x" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bgPrimary },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
    },
    headerText: { flex: 1, alignItems: 'center' },
    title: { color: colors.textPrimary, fontSize: 19, fontFamily: fontFamily.headingSemiBold },
    subtitle: { color: colors.textSecondary, fontSize: 13.5, marginTop: 1 },
    missing: { color: colors.textSecondary, fontSize: 14.5, textAlign: 'center', marginTop: spacing.xl },
    stats: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
    },
    statCard: {
      flexGrow: 1,
      flexBasis: '30%',
      backgroundColor: colors.bgSurface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.rule,
      padding: spacing.sm + 4,
      gap: spacing.xs,
    },
    statCardWide: { flexBasis: '45%' },
    statLabel: { color: colors.textTertiary, fontSize: 13, fontFamily: fontFamily.bodySemiBold, letterSpacing: 1, textTransform: 'uppercase' },
    statValue: {
      color: colors.textPrimary,
      fontSize: 19,
      fontFamily: fontFamily.monoSemiBold,
      fontVariant: ['tabular-nums'],
    },
    statUnit: { color: colors.textSecondary, fontSize: 13.5, fontFamily: fontFamily.bodyMedium },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
    },
    action: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm + 6,
    },
    actionText: { color: colors.textPrimary, fontSize: 14.5, fontFamily: fontFamily.bodyMedium, flexShrink: 1 },
    actionTextDestructive: { color: colors.moneyOut },
    sectionLabel: {
      color: colors.textSecondary,
      fontSize: 13.5,
      paddingHorizontal: spacing.md,
      marginBottom: spacing.sm,
    },
    photoOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
    photoClose: {
      position: 'absolute',
      right: spacing.md,
      width: 36,
      height: 36,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.15)',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10,
      elevation: 10,
    },
    photoFull: { width: '100%', height: '80%' },
  });
