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
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { EntranceView } from '../src/components/motion/EntranceView';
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
import { borderWidth, controlHeight, maxFontScale, minTouchTarget, radius, spacing, textStyles, ThemeColors, useTheme } from '../src/theme';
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
  const reduceMotion = useReducedMotion();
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
      <EntranceView
        key={column.key}
        enabled={!reduceMotion}
        duration={180}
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
              style={[styles.iconButton, index <= 0 && styles.disabled]}
              accessibilityLabel={t('logsheets.col.moveUp', { name: column.label })}
            >
              <Icon name="chevronup" size={18} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => handleMove(column.key, 1)}
              disabled={index >= movable.length - 1}
              style={[styles.iconButton, index >= movable.length - 1 && styles.disabled]}
              accessibilityLabel={t('logsheets.col.moveDown', { name: column.label })}
            >
              <Icon name="chevrondown" size={18} color={colors.textPrimary} />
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
                style={styles.iconButton}
                accessibilityLabel={t('logsheets.col.deleteLabel', { name: column.label })}
              >
                <Icon name="trash" size={18} color={colors.moneyOut} />
              </Pressable>
            )}
          </View>
        )}
      </EntranceView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={handleCancel} hitSlop={8} style={styles.headerSide} accessibilityLabel={t('common.cancel')}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.cancelText}>{t('common.cancel')}</Text>
        </Pressable>
        <Text maxFontSizeMultiplier={maxFontScale.title} style={styles.title} accessibilityRole="header">{t('logsheets.columns')}</Text>
        <View style={[styles.headerSide, styles.headerRight]}>
          <Pressable onPress={handleDone} hitSlop={4} style={styles.doneButton} accessibilityLabel={t('common.done')}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.doneText}>{t('common.done')}</Text>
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

          <Text maxFontSizeMultiplier={maxFontScale.subtitle} style={styles.sectionLabel} accessibilityRole="header">{t('logsheets.col.add')}</Text>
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
                <Icon name="plus" size={18} color={colors.bgPrimary} />
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={maxFontScale.button} style={styles.addButtonText}>{t('common.add')}</Text>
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
      minHeight: controlHeight.header,
      gap: spacing.sm,
    },
    headerSide: { minWidth: 72, minHeight: minTouchTarget, justifyContent: 'center' },
    headerRight: { alignItems: 'flex-end' },
    title: { ...textStyles.title, flex: 1, textAlign: 'center', color: colors.textPrimary },
    cancelText: { ...textStyles.bodyMedium, color: colors.textSecondary },
    doneButton: {
      backgroundColor: colors.accent,
      borderRadius: radius.button,
      paddingHorizontal: spacing.md + 2,
      minHeight: controlHeight.buttonSmall,
      justifyContent: 'center',
    },
    doneText: { ...textStyles.button, color: colors.onAccent },
    content: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm, gap: spacing.md },
    note: { ...textStyles.caption, color: colors.textSecondary },
    list: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      paddingHorizontal: spacing.md,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      borderTopWidth: borderWidth.hairline,
      borderTopColor: colors.borderSoft,
      minHeight: controlHeight.rowWithMeta,
    },
    rowFirst: { borderTopWidth: 0 },
    rowHidden: { opacity: 0.55 },
    rowMain: { flex: 1, minWidth: 0 },
    labelInput: {
      color: colors.textPrimary,
      ...textStyles.input,
      minHeight: minTouchTarget,
      paddingVertical: spacing.xs,
      paddingHorizontal: 0,
    },
    meta: { ...textStyles.meta, color: colors.textSecondary },
    rowActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    iconButton: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: colors.bgSurfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    disabled: { opacity: 0.35 },
    sectionLabel: { ...textStyles.subtitle, color: colors.textPrimary, marginTop: spacing.sm },
    addCard: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.stackGap,
    },
    addInput: {
      color: colors.textPrimary,
      ...textStyles.input,
      borderWidth: borderWidth.hairline,
      borderColor: colors.border,
      borderRadius: radius.input,
      backgroundColor: colors.bgSurface,
      paddingHorizontal: spacing.md,
      minHeight: controlHeight.input,
      textAlignVertical: 'center',
    },
    addRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    segment: {
      flexDirection: 'row',
      padding: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: colors.bgSurfaceAlt,
    },
    segmentItem: {
      paddingHorizontal: spacing.md,
      minHeight: controlHeight.buttonSmall,
      borderRadius: radius.pill,
      justifyContent: 'center',
    },
    segmentActive: { backgroundColor: colors.textPrimary },
    segmentText: { ...textStyles.bodyMedium, color: colors.textSecondary },
    segmentTextActive: { ...textStyles.bodyStrong, color: colors.bgPrimary },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.textPrimary,
      borderRadius: radius.button,
      paddingHorizontal: spacing.md + 2,
      minHeight: minTouchTarget,
    },
    addButtonText: { ...textStyles.button, color: colors.bgPrimary, flexShrink: 1 },
    defaultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      padding: spacing.md,
      minHeight: controlHeight.rowWithMeta,
      marginTop: spacing.sm,
    },
    defaultTitle: { ...textStyles.bodyStrong, color: colors.textPrimary },
  });
