import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Keyboard,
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
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { haptics } from '../src/lib/haptics';
import { COLUMN_LABELS, LogField } from '../src/lib/logSheet';
import {
  addCustomColumn,
  allColumns,
  CustomColumnKind,
  DEFAULT_COLUMNS,
  isBuiltInField,
  LogColumnConfig,
  moveColumn,
  normalizeColumns,
  pruneRowExtras,
  removeCustomColumn,
  renameColumn,
  ResolvedColumn,
  setColumnHidden,
} from '../src/lib/logSheetColumns';
import { useDialogStore } from '../src/store/useDialogStore';
import { useLogColumnsStore } from '../src/store/useLogColumnsStore';
import { useLogSheetsStore } from '../src/store/useLogSheetsStore';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';
import { safeBack } from '../src/lib/navGuard';

const KIND_KEYS: Record<CustomColumnKind, string> = { number: 'logsheets.col.number', text: 'logsheets.col.text' };

// Edits the columns of the open draft, or of a saved sheet when `sheetId` is given.
export default function LogSheetColumns() {
  const t = useT();
  const { sheetId } = useLocalSearchParams<{ sheetId?: string }>();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const setDefaultColumns = useLogColumnsStore((s) => s.setDefaultColumns);

  const [initial] = useState<LogColumnConfig>(() => {
    const state = useLogSheetsStore.getState();
    const source = sheetId ? state.sheets.find((s) => s.id === sheetId) : state.draft;
    return source?.columns ?? DEFAULT_COLUMNS;
  });
  const [config, setConfig] = useState(initial);
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newKind, setNewKind] = useState<CustomColumnKind>('number');

  const columns = useMemo(() => allColumns(config), [config]);
  const movable = columns.filter((c) => c.key !== 'date');
  const changed = JSON.stringify(config) !== JSON.stringify(initial);

  function close() {
    if (router.canGoBack()) safeBack();
  }

  function handleCancel() {
    Keyboard.dismiss();
    if (!changed) return close();
    useDialogStore.getState().show({
      title: t('logsheets.col.discardTitle'),
      message: t('logsheets.col.discardMsg'),
      confirmText: t('common.discard'),
      destructive: true,
      onConfirm: close,
    });
  }

  function handleDone() {
    Keyboard.dismiss();
    const clean = normalizeColumns(config) ?? DEFAULT_COLUMNS;
    const store = useLogSheetsStore.getState();
    if (sheetId) {
      const sheet = store.sheets.find((s) => s.id === sheetId);
      if (sheet && changed) store.saveSheet({ ...sheet, columns: clean, rows: pruneRowExtras(sheet.rows, clean) }, { keepDraft: true });
    } else if (store.draft && changed) {
      store.setDraft({ ...store.draft, columns: clean, rows: pruneRowExtras(store.draft.rows, clean) });
    }
    if (saveAsDefault) setDefaultColumns(clean);
    haptics.success();
    close();
  }

  function handleMove(key: string, delta: -1 | 1) {
    haptics.select();
    setConfig((c) => moveColumn(c, key, delta));
  }

  function handleDeleteCustom(column: ResolvedColumn) {
    Keyboard.dismiss();
    useDialogStore.getState().show({
      title: t('logsheets.col.deleteTitle', { name: column.label || t('logsheets.col.column') }),
      message: t('logsheets.col.deleteMsg'),
      confirmText: t('common.delete'),
      destructive: true,
      onConfirm: () => {
        haptics.warning();
        setConfig((c) => removeCustomColumn(c, column.key));
      },
    });
  }

  function handleAdd() {
    if (!newLabel.trim()) return;
    haptics.tap();
    setConfig((c) => addCustomColumn(c, newLabel, newKind));
    setNewLabel('');
  }

  function renderColumn(column: ResolvedColumn, position: number) {
    const builtIn = isBuiltInField(column.key);
    const index = movable.findIndex((c) => c.key === column.key);
    const raw = builtIn ? config.builtIn[column.key as LogField]?.label : column.label;
    const value = raw ?? column.label;
    return (
      <Animated.View
        key={column.key}
        layout={LinearTransition.duration(200)}
        entering={FadeIn.duration(180)}
        exiting={FadeOut.duration(140)}
        style={[styles.row, position === 0 && styles.rowFirst, column.hidden && styles.rowHidden]}
      >
        <View style={styles.rowMain}>
          <TextInput
            value={value}
            onChangeText={(text) => setConfig((c) => renameColumn(c, column.key, text))}
            placeholder={builtIn ? COLUMN_LABELS[column.key as LogField] : t('logsheets.col.namePlaceholder')}
            placeholderTextColor={colors.textSecondary}
            style={styles.labelInput}
            maxLength={40}
            returnKeyType="done"
            accessibilityLabel={t('logsheets.col.rename', { name: column.label })}
          />
          <Text style={styles.meta}>
            {builtIn
              ? column.renamed
                ? t('logsheets.col.builtInWas', { name: COLUMN_LABELS[column.key as LogField] })
                : column.derived
                  ? t('logsheets.col.builtInCalc')
                  : t('logsheets.col.builtIn')
              : t('logsheets.col.custom', { kind: t(KIND_KEYS[column.kind as CustomColumnKind]) })}
          </Text>
        </View>
        {column.key !== 'date' && (
          <View style={styles.rowActions}>
            <Pressable
              onPress={() => handleMove(column.key, -1)}
              disabled={index <= 0}
              hitSlop={4}
              style={[styles.iconButton, index <= 0 && styles.disabled]}
              accessibilityLabel={t('logsheets.col.moveUp', { name: column.label })}
            >
              <Icon name="chevronup" size={16} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => handleMove(column.key, 1)}
              disabled={index >= movable.length - 1}
              hitSlop={4}
              style={[styles.iconButton, index >= movable.length - 1 && styles.disabled]}
              accessibilityLabel={t('logsheets.col.moveDown', { name: column.label })}
            >
              <Icon name="chevrondown" size={16} color={colors.textPrimary} />
            </Pressable>
            {builtIn ? (
              <Switch
                value={!column.hidden}
                onValueChange={(show) => {
                  haptics.select();
                  setConfig((c) => setColumnHidden(c, column.key as LogField, !show));
                }}
                trackColor={{ true: colors.brand, false: colors.border }}
                thumbColor={colors.bgSurface}
                accessibilityLabel={t('logsheets.col.show', { name: column.label })}
              />
            ) : (
              <Pressable
                onPress={() => handleDeleteCustom(column)}
                hitSlop={4}
                style={styles.iconButton}
                accessibilityLabel={t('logsheets.col.deleteLabel', { name: column.label })}
              >
                <Icon name="trash" size={16} color={colors.moneyOut} />
              </Pressable>
            )}
          </View>
        )}
      </Animated.View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={handleCancel} hitSlop={8} style={styles.headerSide} accessibilityLabel={t('common.cancel')}>
          <Text style={styles.cancelText}>{t('common.cancel')}</Text>
        </Pressable>
        <Text style={styles.title}>{t('logsheets.columns')}</Text>
        <View style={[styles.headerSide, styles.headerRight]}>
          <Pressable onPress={handleDone} hitSlop={8} style={styles.doneButton} accessibilityLabel={t('common.done')}>
            <Text style={styles.doneText}>{t('common.done')}</Text>
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.note}>
            Rename, reorder or hide columns for this sheet. Hidden columns keep their values, and meter columns keep their
            Present / Previous / Difference roles even when renamed.
          </Text>

          <View style={styles.list}>{columns.map(renderColumn)}</View>

          <Text style={styles.sectionLabel}>{t('logsheets.col.add')}</Text>
          <View style={styles.addCard}>
            <TextInput
              value={newLabel}
              onChangeText={setNewLabel}
              placeholder={t('logsheets.col.newPlaceholder')}
              placeholderTextColor={colors.textSecondary}
              style={styles.addInput}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={handleAdd}
              accessibilityLabel={t('logsheets.col.newName')}
            />
            <View style={styles.addRow}>
              <View style={styles.segment}>
                {(['number', 'text'] as const).map((kind) => (
                  <Pressable
                    key={kind}
                    onPress={() => {
                      haptics.select();
                      setNewKind(kind);
                    }}
                    style={[styles.segmentItem, newKind === kind && styles.segmentActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: newKind === kind }}
                  >
                    <Text style={[styles.segmentText, newKind === kind && styles.segmentTextActive]}>{t(KIND_KEYS[kind])}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                onPress={handleAdd}
                disabled={!newLabel.trim()}
                style={[styles.addButton, !newLabel.trim() && styles.disabled]}
                accessibilityLabel={t('logsheets.col.addLabel')}
              >
                <Icon name="plus" size={15} color={colors.onBrand} />
                <Text style={styles.addButtonText}>{t('common.add')}</Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            style={styles.defaultRow}
            onPress={() => setSaveAsDefault((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: saveAsDefault }}
          >
            <View style={styles.flex}>
              <Text style={styles.defaultTitle}>{t('logsheets.col.saveDefault')}</Text>
              <Text style={styles.meta}>{t('logsheets.col.saveDefaultDesc')}</Text>
            </View>
            <Switch
              value={saveAsDefault}
              onValueChange={setSaveAsDefault}
              trackColor={{ true: colors.brand, false: colors.border }}
              thumbColor={colors.bgSurface}
            />
          </Pressable>
        </ScrollView>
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
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    headerSide: { width: 72 },
    headerRight: { alignItems: 'flex-end' },
    title: { flex: 1, textAlign: 'center', color: colors.textPrimary, fontSize: 19, fontFamily: fontFamily.headingSemiBold },
    cancelText: { color: colors.textSecondary, fontSize: 15.5, fontFamily: fontFamily.bodyMedium },
    doneButton: {
      backgroundColor: colors.brand,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      height: 34,
      justifyContent: 'center',
    },
    doneText: { color: colors.onBrand, fontSize: 15, fontFamily: fontFamily.bodySemiBold },
    content: { padding: spacing.md, gap: spacing.sm + 2 },
    note: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 18 },
    list: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      minHeight: 60,
    },
    rowFirst: { borderTopWidth: 0 },
    rowHidden: { opacity: 0.55 },
    rowMain: { flex: 1, minWidth: 0 },
    labelInput: {
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.bodyMedium,
      paddingVertical: 2,
      paddingHorizontal: 0,
    },
    meta: { color: colors.textSecondary, fontSize: 13, marginTop: 1 },
    rowActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    iconButton: {
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disabled: { opacity: 0.35 },
    sectionLabel: { color: colors.textSecondary, fontSize: 13.5, fontFamily: fontFamily.bodySemiBold, marginTop: spacing.sm },
    addCard: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.sm + 4,
      gap: spacing.sm + 2,
    },
    addInput: {
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.bodyMedium,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.button,
      paddingHorizontal: spacing.sm + 2,
      height: 44,
      backgroundColor: colors.bgPrimary,
    },
    addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    segment: { flexDirection: 'row', backgroundColor: colors.bgPrimary, borderRadius: radius.full, padding: 3 },
    segmentItem: { paddingHorizontal: spacing.sm + 6, height: 32, borderRadius: radius.full, justifyContent: 'center' },
    segmentActive: { backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border },
    segmentText: { color: colors.textSecondary, fontSize: 14, fontFamily: fontFamily.bodyMedium },
    segmentTextActive: { color: colors.textPrimary, fontFamily: fontFamily.bodySemiBold },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.brand,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      height: 36,
    },
    addButtonText: { color: colors.onBrand, fontSize: 15, fontFamily: fontFamily.bodySemiBold },
    defaultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.sm + 4,
      marginTop: spacing.sm,
    },
    defaultTitle: { color: colors.textPrimary, fontSize: 15.5, fontFamily: fontFamily.bodySemiBold },
  });
