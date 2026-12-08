import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { haptics } from '../src/lib/haptics';
import { formatLogDate, formatLogMonth, LogSheet } from '../src/lib/logSheet';
import { mergeSheets, sheetDateRange, sortSheetsForMerge } from '../src/lib/logSheetMergeSheets';
import { useDialogStore } from '../src/store/useDialogStore';
import { useLogSheetsStore } from '../src/store/useLogSheetsStore';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../src/theme';
import { t, useT } from '../src/i18n';
import { safeBack } from '../src/lib/navGuard';

// Gives the merged sheet its own photo copy so deleting an original can't remove it.
function copyPhoto(uri: string | undefined): string | undefined {
  if (!uri) return undefined;
  try {
    const dest = new File(Paths.cache, `merge-${Date.now()}.jpg`);
    new File(uri).copy(dest);
    return dest.uri;
  } catch (error) {
    console.warn('[log-sheet-merge] photo copy failed', error);
    return undefined;
  }
}

function rangeLabel(first: string | null, last: string | null): string {
  if (!first) return t('logsheets.merge.noDates');
  return first === last ? formatLogDate(first) : `${formatLogDate(first)} → ${formatLogDate(last)}`;
}

export default function LogSheetMerge() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const sheets = useLogSheetsStore((s) => s.sheets);
  const saveSheet = useLogSheetsStore((s) => s.saveSheet);
  const deleteSheet = useLogSheetsStore((s) => s.deleteSheet);
  const showDialog = useDialogStore((s) => s.show);
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [title, setTitle] = useState<string | null>(null);
  const [deleteOriginals, setDeleteOriginals] = useState(false);
  const [busy, setBusy] = useState(false);

  const byId = useMemo(() => new Map(sheets.map((s) => [s.id, s])), [sheets]);
  const selected = useMemo(
    () => orderIds.map((id) => byId.get(id)).filter((s): s is LogSheet => !!s),
    [orderIds, byId],
  );
  const defaultTitle = selected[0]?.title ?? '';
  const preview = useMemo(
    () => (selected.length >= 2 ? mergeSheets(selected, title ?? defaultTitle) : null),
    [selected, title, defaultTitle],
  );
  const canMerge = !!preview && !busy;

  function toggle(sheet: LogSheet) {
    haptics.select();
    const next = orderIds.includes(sheet.id) ? selected.filter((s) => s.id !== sheet.id) : [...selected, sheet];
    setOrderIds(sortSheetsForMerge(next).map((s) => s.id));
  }

  function move(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= selected.length) return;
    haptics.tap();
    const ids = selected.map((s) => s.id);
    [ids[index], ids[to]] = [ids[to], ids[index]];
    setOrderIds(ids);
  }

  function runMerge() {
    if (!preview || busy) return;
    setBusy(true);
    const originals = selected.map((s) => s.id);
    const draft = { ...preview.draft, imageUri: copyPhoto(preview.draft.imageUri) ?? (deleteOriginals ? undefined : preview.draft.imageUri) };
    if (!draft.imageUri) delete draft.imageUri;
    const id = saveSheet(draft, { keepDraft: true });
    if (deleteOriginals) originals.forEach(deleteSheet);
    haptics.success();
    router.replace({ pathname: '/log-sheet/[id]', params: { id } });
    showDialog({
      title: t('logsheets.merge.doneTitle'),
      message: `${t('logsheets.merge.doneMsg', { count: draft.rows.length, title: draft.title })}${
        deleteOriginals ? ` ${t('logsheets.merge.originalsDeleted', { count: originals.length })}` : ''
      }`,
      confirmText: t('common.ok'),
      onConfirm: () => {},
    });
  }

  function handleMerge() {
    if (!canMerge) return;
    if (!deleteOriginals) return runMerge();
    showDialog({
      title: t('logsheets.merge.deleteTitle'),
      message: t('logsheets.merge.deleteMsg', { count: selected.length }),
      confirmText: t('logsheets.merge.mergeDelete'),
      destructive: true,
      onConfirm: runMerge,
    });
  }

  const previewLine = preview
    ? `${t('logsheets.merge.entries', { count: preview.draft.rows.length })} · ${rangeLabel(preview.firstDate, preview.lastDate)}${
        preview.duplicates > 0 ? ` · ${t('logsheets.merge.duplicates', { count: preview.duplicates })}` : ''
      }`
    : `${t('logsheets.merge.selectTwo')}${selected.length === 1 ? ` ${t('logsheets.merge.oneSelected')}` : ''}`;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => safeBack()} hitSlop={8} accessibilityLabel={t('common.back')}>
          <Icon name="chevronleft" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.title}>{t('logsheets.merge.title')}</Text>
        <View style={{ width: 22 }} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.note}>{t('logsheets.merge.note')}</Text>

          <Text style={styles.sectionTitle}>{t('logsheets.merge.sheets')}</Text>
          <View style={styles.group}>
            {sheets.map((sheet, i) => {
              const checked = orderIds.includes(sheet.id);
              const range = sheetDateRange(sheet.rows);
              return (
                <Pressable
                  key={sheet.id}
                  onPress={() => toggle(sheet)}
                  style={[styles.row, i > 0 && styles.rowDivider]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={sheet.title}
                >
                  <View style={[styles.checkbox, checked && styles.checkboxOn]}>
                    {checked && <Icon name="check" size={14} color={colors.onBrand} />}
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {sheet.title}
                    </Text>
                    <Text style={styles.rowMeta} numberOfLines={1}>
                      {formatLogMonth(sheet.month)} · {t('logsheets.rows', { count: sheet.rows.length })} ·{' '}
                      {rangeLabel(range.first, range.last)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {selected.length >= 2 && (
            <>
              <Text style={styles.sectionTitle}>{t('logsheets.merge.order')}</Text>
              <View style={styles.group}>
                {selected.map((sheet, i) => (
                  <View key={sheet.id} style={[styles.row, i > 0 && styles.rowDivider]}>
                    <View style={styles.position}>
                      <Text style={styles.positionText}>{i + 1}</Text>
                    </View>
                    <Text style={[styles.rowTitle, styles.rowBody]} numberOfLines={1}>
                      {sheet.title}
                    </Text>
                    <Pressable
                      onPress={() => move(i, -1)}
                      disabled={i === 0}
                      hitSlop={4}
                      style={[styles.iconButton, i === 0 && styles.disabled]}
                      accessibilityLabel={t('logsheets.col.moveUp', { name: sheet.title })}
                    >
                      <Icon name="chevronup" size={16} color={colors.textPrimary} />
                    </Pressable>
                    <Pressable
                      onPress={() => move(i, 1)}
                      disabled={i === selected.length - 1}
                      hitSlop={4}
                      style={[styles.iconButton, i === selected.length - 1 && styles.disabled]}
                      accessibilityLabel={t('logsheets.col.moveDown', { name: sheet.title })}
                    >
                      <Icon name="chevrondown" size={16} color={colors.textPrimary} />
                    </Pressable>
                  </View>
                ))}
              </View>

              <Text style={styles.sectionTitle}>{t('logsheets.merge.merged')}</Text>
              <View style={styles.group}>
                <View style={styles.row}>
                  <TextInput
                    value={title ?? defaultTitle}
                    onChangeText={setTitle}
                    placeholder={t('logsheets.merge.titlePlaceholder')}
                    placeholderTextColor={colors.textSecondary}
                    style={[styles.input, styles.rowBody]}
                    maxLength={60}
                    returnKeyType="done"
                    accessibilityLabel={t('logsheets.merge.titleLabel')}
                  />
                </View>
                <View style={[styles.row, styles.rowDivider]}>
                  <Text style={[styles.toggleLabel, styles.rowBody]}>{t('logsheets.merge.deleteOriginals')}</Text>
                  <Switch
                    value={deleteOriginals}
                    onValueChange={(v) => {
                      haptics.select();
                      setDeleteOriginals(v);
                    }}
                    trackColor={{ true: colors.brand, false: colors.border }}
                    thumbColor={colors.bgSurface}
                    accessibilityLabel={t('logsheets.merge.deleteOriginals')}
                  />
                </View>
              </View>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Text style={styles.preview} numberOfLines={2}>
            {previewLine}
          </Text>
          <Pressable
            style={[styles.primaryButton, !canMerge && styles.disabled]}
            onPress={handleMerge}
            disabled={!canMerge}
            accessibilityRole="button"
          >
            <Icon name="table" size={18} color={colors.onBrand} />
            <Text style={styles.primaryButtonText}>
              {selected.length >= 2 ? t('logsheets.merge.mergeN', { count: selected.length }) : t('logsheets.merge')}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bgPrimary },
    flex: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
    },
    title: { color: colors.textPrimary, fontSize: 19, fontFamily: fontFamily.headingSemiBold },
    content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm },
    note: { color: colors.textSecondary, fontSize: 14, lineHeight: 19, fontFamily: fontFamily.body },
    sectionTitle: {
      color: colors.textSecondary,
      fontSize: 13,
      fontFamily: fontFamily.bodySemiBold,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginTop: spacing.sm + 4,
    },
    group: { backgroundColor: colors.bgSurface, borderRadius: radius.card, overflow: 'hidden' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      paddingHorizontal: spacing.sm + 6,
      paddingVertical: spacing.sm + 4,
      minHeight: 52,
    },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    rowBody: { flex: 1, gap: 2 },
    rowTitle: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    rowMeta: { color: colors.textSecondary, fontSize: 13.5, fontFamily: fontFamily.body, fontVariant: ['tabular-nums'] },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxOn: { backgroundColor: colors.brand, borderColor: colors.brand },
    position: {
      width: 26,
      height: 26,
      borderRadius: radius.full,
      backgroundColor: colors.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    positionText: { color: colors.textPrimary, fontSize: 13.5, fontFamily: fontFamily.bodySemiBold },
    iconButton: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disabled: { opacity: 0.4 },
    input: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.bodyMedium, paddingVertical: 0 },
    toggleLabel: { color: colors.textPrimary, fontSize: 15.5, fontFamily: fontFamily.bodyMedium },
    footer: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
      gap: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    preview: {
      color: colors.textSecondary,
      fontSize: 14,
      fontFamily: fontFamily.monoMedium,
      fontVariant: ['tabular-nums'],
      textAlign: 'center',
    },
    primaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      backgroundColor: colors.brand,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
      borderRadius: radius.button,
      paddingVertical: spacing.sm + 7,
    },
    primaryButtonText: { color: colors.onBrand, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
  });
