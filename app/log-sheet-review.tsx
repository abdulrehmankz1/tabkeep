import { router, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../src/components/icons';
import { LogRowCard } from '../src/components/LogRowCard';
import { LogSheetTable } from '../src/components/LogSheetTable';
import { ZoomableImage } from '../src/components/ZoomableImage';
import { haptics } from '../src/lib/haptics';
import {
  emptyLogRow,
  formatLogMonth,
  LogRow,
  LogSheetDraft,
  METER_GROUPS,
  NumericLogField,
  withRecomputedDiffs,
} from '../src/lib/logSheet';
import { visibleColumns } from '../src/lib/logSheetColumns';
import { countFlags } from '../src/lib/logSheetParser';
import { safePush, safeBack } from '../src/lib/navGuard';
import { useDialogStore } from '../src/store/useDialogStore';
import { useLogSheetsStore } from '../src/store/useLogSheetsStore';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../src/theme';
import { useT } from '../src/i18n';

type ViewMode = 'cards' | 'table';

function nextDay(date: string | null, month: string | null): string | null {
  if (!date) return month ? `${month}-01` : null;
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function setField(row: LogRow, field: NumericLogField, value: number | null): LogRow {
  const next: LogRow = { ...row, flags: { ...row.flags } };
  (next as unknown as Record<NumericLogField, number | null>)[field] = value;
  delete next.flags[field];
  const recomputed = withRecomputedDiffs(next);
  for (const g of METER_GROUPS) {
    // A user edit invalidates the OCR diff; null it when it can't be recomputed.
    if (field === g.present || field === g.previous) {
      next[g.diff] = recomputed[g.diff];
      delete next.flags[g.diff];
    }
  }
  return next;
}

const hasCheck = (row: LogRow) => Object.values(row.flags).includes('check');

export default function LogSheetReview() {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const storeDraft = useLogSheetsStore((s) => s.draft);
  const setDraft = useLogSheetsStore((s) => s.setDraft);
  const saveSheet = useLogSheetsStore((s) => s.saveSheet);
  // Keep the last draft on screen while navigating away after save.
  const [lastDraft, setLastDraft] = useState(storeDraft);
  if (storeDraft && storeDraft !== lastDraft) setLastDraft(storeDraft);
  const draft = storeDraft ?? lastDraft;
  // Column edits come back through the store; treat them as unsaved changes.
  const [initialColumns] = useState(() => storeDraft?.columns);

  const [view, setView] = useState<ViewMode>('cards');
  const [filterIds, setFilterIds] = useState<Set<string> | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoFull, setPhotoFull] = useState(false);
  const [animateCards, setAnimateCards] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const lastAppend = useLogSheetsStore((s) => s.lastAppend);
  const listRef = useRef<FlatList<LogRow>>(null);
  const scrollY = useRef(0);
  const focusedInput = useRef<TextInput | null>(null);
  const dirty = useRef(false);
  const allowLeave = useRef(false);

  useEffect(() => {
    if (useLogSheetsStore.getState().draft) return;
    if (router.canGoBack()) safeBack();
    else router.replace('/log-sheets');
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setAnimateCards(true), 400);
    return () => clearTimeout(timer);
  }, []);

  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        const columnsChanged = useLogSheetsStore.getState().draft?.columns !== initialColumns;
        if (allowLeave.current || (!dirty.current && !columnsChanged)) return;
        e.preventDefault();
        useDialogStore.getState().show({
          title: t('logsheets.review.discardTitle'),
          message: t('logsheets.review.discardMsg'),
          confirmText: t('common.discard'),
          destructive: true,
          onConfirm: () => {
            allowLeave.current = true;
            navigation.dispatch(e.data.action);
          },
        });
      }),
    [navigation, initialColumns, t],
  );

  // Rows merged in by the "add more from photo" scanner.
  useEffect(() => {
    if (!lastAppend) return;
    useLogSheetsStore.getState().setLastAppend(null);
    if (lastAppend.added > 0) dirty.current = true;
    const { firstRowId, added, duplicates } = lastAppend;
    const resetTimer = setTimeout(() => {
      setFilterIds(null);
      setView('cards');
    }, 0);
    const scrollTimer = setTimeout(() => {
      const index = useLogSheetsStore.getState().draft?.rows.findIndex((r) => r.id === firstRowId) ?? -1;
      if (index < 0) return;
      setHighlightId(firstRowId);
      listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
    }, 350);
    const clearTimer = setTimeout(() => setHighlightId(null), 2600);
    const existed = duplicates > 0 ? ` ${t('logsheets.review.existed', { count: duplicates })}` : '';
    useDialogStore.getState().show({
      title: added > 0 ? t('logsheets.review.added', { count: added }) : t('logsheets.review.noNew'),
      message:
        added > 0
          ? `${t('logsheets.review.addedMsg')}${existed}`
          : `${t('logsheets.review.noNewMsg')}${existed}`,
      confirmText: t('common.ok'),
      onConfirm: () => {},
    });
    return () => {
      clearTimeout(resetTimer);
      clearTimeout(scrollTimer);
      clearTimeout(clearTimer);
    };
  }, [lastAppend, t]);

  const ensureVisible = useCallback(() => {
    const input = focusedInput.current;
    const kb = Keyboard.metrics();
    if (!input || !kb) return;
    input.measureInWindow((_x, y, _w, h) => {
      const overlap = y + h + spacing.lg - kb.screenY;
      if (overlap > 0) listRef.current?.scrollToOffset({ offset: scrollY.current + overlap, animated: true });
    });
  }, []);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => setTimeout(ensureVisible, 60));
    return () => sub.remove();
  }, [ensureVisible]);

  const handleFocusInput = useCallback(
    (input: TextInput | null) => {
      focusedInput.current = input;
      if (Keyboard.isVisible()) setTimeout(ensureVisible, 60);
    },
    [ensureVisible],
  );

  const updateRows = useCallback(
    (fn: (rows: LogRow[]) => LogRow[]) => {
      const current = useLogSheetsStore.getState().draft;
      if (!current) return;
      dirty.current = true;
      setDraft({ ...current, rows: fn(current.rows) });
    },
    [setDraft],
  );

  const handleNumber = useCallback(
    (rowId: string, field: NumericLogField, value: number | null) =>
      updateRows((rows) => {
        const i = rows.findIndex((r) => r.id === rowId);
        if (i < 0) return rows;
        const old = rows[i];
        if (old[field] === value && !old.flags[field]) return rows;
        const next = [...rows];
        next[i] = setField(old, field, value);
        // Keep the meter chain: next day's Previous follows this Present.
        const after = next[i + 1];
        for (const g of METER_GROUPS) {
          if (field !== g.present || !after) continue;
          if (after[g.previous] === null || after[g.previous] === old[g.present]) {
            next[i + 1] = setField(after, g.previous, value);
          }
        }
        return next;
      }),
    [updateRows],
  );

  const handleDate = useCallback(
    (rowId: string, date: string | null) =>
      updateRows((rows) =>
        rows.map((r) => {
          if (r.id !== rowId || (r.date === date && !r.flags.date)) return r;
          const flags = { ...r.flags };
          delete flags.date;
          return { ...r, date, flags };
        }),
      ),
    [updateRows],
  );

  const handleRemarks = useCallback(
    (rowId: string, remarks: string) =>
      updateRows((rows) =>
        rows.map((r) => {
          if (r.id !== rowId) return r;
          const flags = { ...r.flags };
          delete flags.remarks;
          return { ...r, remarks, flags };
        }),
      ),
    [updateRows],
  );

  const handleExtra = useCallback(
    (rowId: string, columnId: string, value: number | string | null) =>
      updateRows((rows) =>
        rows.map((r) =>
          r.id !== rowId || r.extra?.[columnId] === value ? r : { ...r, extra: { ...r.extra, [columnId]: value } },
        ),
      ),
    [updateRows],
  );

  const handleDelete = useCallback(
    (rowId: string) => {
      Keyboard.dismiss();
      useDialogStore.getState().show({
        title: t('logsheets.review.deleteRowTitle'),
        message: t('logsheets.review.deleteRowMsg'),
        confirmText: t('common.delete'),
        destructive: true,
        onConfirm: () => {
          haptics.warning();
          updateRows((rows) => rows.filter((r) => r.id !== rowId));
        },
      });
    },
    [updateRows, t],
  );

  const checkCount = useMemo(() => (draft ? countFlags(draft.rows, 'check') : 0), [draft]);
  const fixedCount = useMemo(() => (draft ? countFlags(draft.rows, 'fixed') : 0), [draft]);
  const rowsToCheck = useMemo(() => (draft ? draft.rows.filter(hasCheck).length : 0), [draft]);
  const draftColumns = draft?.columns;
  const columns = useMemo(() => visibleColumns(draftColumns), [draftColumns]);

  if (!draft) return <View style={styles.screen} />;

  const visibleRows = filterIds ? draft.rows.filter((r) => filterIds.has(r.id)) : draft.rows;

  function updateDraft(patch: Partial<LogSheetDraft>) {
    const current = useLogSheetsStore.getState().draft;
    if (!current) return;
    dirty.current = true;
    setDraft({ ...current, ...patch });
  }

  function toggleFilter() {
    haptics.select();
    // Snapshot ids so a row stays visible while its flags are being cleared.
    setFilterIds((f) => (f ? null : new Set((draft?.rows ?? []).filter(hasCheck).map((r) => r.id))));
  }

  function switchView(mode: ViewMode) {
    if (mode === view) return;
    haptics.select();
    Keyboard.dismiss();
    setView(mode);
  }

  function handleAddRow() {
    const current = useLogSheetsStore.getState().draft;
    if (!current) return;
    haptics.tap();
    const last = current.rows[current.rows.length - 1];
    const row = emptyLogRow(nextDay(last?.date ?? null, current.month));
    if (last) {
      row.rhPrevious = last.rhPresent;
      row.kwhPrevious = last.kwhPresent;
    }
    setFilterIds(null);
    updateDraft({ rows: [...current.rows, row] });
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
  }

  function handleScanMore() {
    Keyboard.dismiss();
    haptics.tap();
    safePush({ pathname: '/scan-log-sheet', params: { mode: 'append' } });
  }

  function handleTableCell(rowIndex: number) {
    const target = draft?.rows[rowIndex];
    if (!target) return;
    haptics.tap();
    setFilterIds(null);
    setView('cards');
    setTimeout(() => {
      const index = useLogSheetsStore.getState().draft?.rows.findIndex((r) => r.id === target.id) ?? -1;
      if (index >= 0) listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
    }, 150);
  }

  function commitSave() {
    const current = useLogSheetsStore.getState().draft;
    if (!current) return;
    const editingExisting = !!current.id && useLogSheetsStore.getState().sheets.some((s) => s.id === current.id);
    allowLeave.current = true;
    const id = saveSheet({ ...current, title: current.title.trim() || 'Log sheet' });
    haptics.success();
    if (editingExisting && router.canGoBack()) safeBack();
    else router.replace({ pathname: '/log-sheet/[id]', params: { id } });
  }

  function handleSave() {
    Keyboard.dismiss();
    if (allowLeave.current) return;
    if (checkCount > 0) {
      useDialogStore.getState().show({
        title: t('logsheets.review.checkTitle'),
        message: t('logsheets.review.checkMsg', { count: checkCount }),
        confirmText: t('logsheets.review.saveAnyway'),
        onConfirm: commitSave,
      });
      return;
    }
    commitSave();
  }

  const listHeader = (
    <View>
      {!!draft.imageUri && (
        <View style={styles.photoCard}>
          <Pressable
            style={styles.photoRow}
            onPress={() => setPhotoOpen((o) => !o)}
            accessibilityLabel={t('logsheets.review.togglePhoto')}
          >
            <Image source={{ uri: draft.imageUri }} style={styles.photoThumb} />
            <View style={styles.flex}>
              <Text style={styles.photoTitle}>{t('logsheets.review.photo')}</Text>
              <Text style={styles.photoSub}>
                {photoOpen ? t('logsheets.review.photoZoom') : t('logsheets.review.photoCompare')}
              </Text>
            </View>
            <View style={photoOpen && styles.chevronUp}>
              <Icon name="chevrondown" size={18} color={colors.textSecondary} />
            </View>
          </Pressable>
          {photoOpen && (
            <Animated.View entering={FadeIn.duration(200)}>
              <Pressable onPress={() => setPhotoFull(true)} accessibilityLabel={t('logsheets.review.photoFull')}>
                <Image source={{ uri: draft.imageUri }} style={styles.photoLarge} resizeMode="contain" />
              </Pressable>
            </Animated.View>
          )}
        </View>
      )}

      <View style={styles.banner}>
        <View style={styles.summaryRow}>
          {checkCount > 0 ? (
            <View style={styles.checkPill}>
              <View style={[styles.dot, { backgroundColor: colors.warning }]} />
              <Text style={styles.checkPillText}>{t('logsheets.toCheck', { count: checkCount })}</Text>
            </View>
          ) : (
            <View style={styles.checkPill}>
              <Icon name="check" size={13} color={colors.moneyIn} />
              <Text style={styles.checkPillText}>{t('logsheets.review.allChecked')}</Text>
            </View>
          )}
          <Text style={styles.bannerText}>
            {t('logsheets.rows', { count: draft.rows.length })}
          </Text>
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.swatch, { backgroundColor: colors.warning + '1F', borderColor: colors.warning }]} />
          <Text style={styles.legendText}>{t('logsheets.review.pleaseCheck')}</Text>
          <View style={[styles.swatch, { backgroundColor: colors.info + '14', borderColor: colors.info + '99' }]} />
          <Text style={styles.legendText}>
            {t('logsheets.review.autoFilled')}{fixedCount > 0 ? ` (${t('logsheets.review.autoFilledCells', { count: fixedCount })})` : ''}
          </Text>
        </View>
        <View style={styles.controls}>
          <View style={styles.segment}>
            {(['cards', 'table'] as const).map((mode) => (
              <Pressable
                key={mode}
                onPress={() => switchView(mode)}
                style={[styles.segmentItem, view === mode && styles.segmentActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: view === mode }}
              >
                <Text style={[styles.segmentText, view === mode && styles.segmentTextActive]}>
                  {mode === 'cards' ? t('logsheets.review.editRows') : t('logsheets.review.tableView')}
                </Text>
              </Pressable>
            ))}
          </View>
          {view === 'cards' && (rowsToCheck > 0 || filterIds) && (
            <Pressable
              onPress={toggleFilter}
              style={[styles.filter, !!filterIds && styles.filterActive]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: !!filterIds }}
            >
              <View style={[styles.checkbox, !!filterIds && styles.checkboxOn]}>
                {!!filterIds && <Icon name="check" size={11} color={colors.onBrand} />}
              </View>
              <Text style={styles.filterText}>{t('logsheets.review.onlyCheck')}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );

  const addButton = (
    <View style={styles.addButtons}>
      <Pressable style={styles.addRow} onPress={handleAddRow}>
        <Icon name="plus" size={16} color={colors.textPrimary} />
        <Text style={styles.addRowText} numberOfLines={1}>
          {t('logsheets.review.addNextDay')}
        </Text>
      </Pressable>
      <Pressable style={styles.scanMore} onPress={handleScanMore} accessibilityRole="button">
        <Icon name="camera" size={17} color={colors.brand} />
        <Text style={styles.scanMoreText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
          {t('logsheets.review.addFromPhoto')}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => safeBack()} hitSlop={10} style={styles.headerButton} accessibilityLabel={t('common.back')}>
          <Icon name="chevronleft" size={22} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.headerCenter}>
          <TextInput
            value={draft.title}
            onChangeText={(title) => updateDraft({ title })}
            placeholder={t('logsheets.review.titlePlaceholder')}
            placeholderTextColor={colors.textSecondary}
            style={styles.titleInput}
            numberOfLines={1}
            returnKeyType="done"
            accessibilityLabel={t('logsheets.review.titleLabel')}
          />
          <Text style={styles.month}>{formatLogMonth(draft.month)}</Text>
        </View>
        <Pressable
          onPress={handleScanMore}
          hitSlop={8}
          style={styles.headerButton}
          accessibilityLabel={t('logsheets.review.addFromPhoto')}
        >
          <Icon name="camera" size={20} color={colors.textPrimary} />
        </Pressable>
        <Pressable
          onPress={() => {
            Keyboard.dismiss();
            safePush('/log-sheet-columns');
          }}
          hitSlop={8}
          style={styles.headerButton}
          accessibilityLabel={t('logsheets.review.editColumns')}
        >
          <Icon name="columns" size={20} color={colors.textPrimary} />
        </Pressable>
        <Pressable onPress={handleSave} hitSlop={8} style={styles.headerSave} accessibilityLabel={t('logsheets.review.save')}>
          <Text style={styles.headerSaveText}>{t('common.save')}</Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {view === 'cards' ? (
          <Animated.FlatList
            ref={listRef}
            data={visibleRows}
            keyExtractor={(r) => r.id}
            extraData={highlightId}
            renderItem={({ item }) => (
              <View>
                <LogRowCard
                  row={item}
                  month={draft.month}
                  columns={columns}
                  animate={animateCards}
                  onNumber={handleNumber}
                  onExtra={handleExtra}
                  onDate={handleDate}
                  onRemarks={handleRemarks}
                  onDelete={handleDelete}
                  onFocusInput={handleFocusInput}
                />
                {item.id === highlightId && (
                  <Animated.View
                    entering={FadeIn.duration(250)}
                    exiting={FadeOut.duration(600)}
                    pointerEvents="none"
                    style={styles.highlight}
                  />
                )}
              </View>
            )}
            itemLayoutAnimation={LinearTransition.duration(220)}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={
              <Text style={styles.empty}>{filterIds ? t('logsheets.review.allFlaggedChecked') : t('logsheets.review.noRows')}</Text>
            }
            ListFooterComponent={
              <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
                {!filterIds && addButton}
                <Pressable style={styles.saveButton} onPress={handleSave}>
                  <Text style={styles.saveButtonText}>{t('logsheets.review.save')}</Text>
                </Pressable>
              </View>
            }
            contentContainerStyle={styles.listContent}
            onScroll={(e) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={32}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            windowSize={11}
            onScrollToIndexFailed={(info) =>
              listRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              })
            }
          />
        ) : (
          <ScrollView contentContainerStyle={[styles.tableContent, { paddingBottom: insets.bottom + spacing.lg }]}>
            <View style={styles.padded}>{listHeader}</View>
            <Text style={[styles.hint, styles.padded]}>{t('logsheets.review.tapRow')}</Text>
            <LogSheetTable rows={draft.rows} columns={draft.columns} onCellPress={handleTableCell} />
            <View style={[styles.padded, styles.footer]}>
              {addButton}
              <Pressable style={styles.saveButton} onPress={handleSave}>
                <Text style={styles.saveButtonText}>{t('logsheets.review.save')}</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      <Modal
        visible={photoFull}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPhotoFull(false)}
      >
        <View style={styles.photoOverlay}>
          {!!draft.imageUri && <ZoomableImage uri={draft.imageUri} style={styles.flex} showHint />}
          <Pressable
            style={[styles.photoClose, { top: insets.top + spacing.sm }]}
            onPress={() => setPhotoFull(false)}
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
    flex: { flex: 1 },
    padded: { paddingHorizontal: spacing.md },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm + 4,
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      backgroundColor: colors.bgPrimary,
    },
    headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerCenter: { flex: 1, alignItems: 'center' },
    titleInput: {
      alignSelf: 'stretch',
      textAlign: 'center',
      color: colors.textPrimary,
      fontSize: 19,
      fontFamily: fontFamily.headingSemiBold,
      paddingVertical: 2,
    },
    month: { color: colors.textSecondary, fontSize: 13 },
    headerSave: {
      backgroundColor: colors.brand,
      borderRadius: radius.full,
      paddingHorizontal: spacing.md,
      height: 34,
      justifyContent: 'center',
    },
    headerSaveText: { color: colors.onBrand, fontSize: 15, fontFamily: fontFamily.bodySemiBold },
    listContent: { paddingHorizontal: spacing.md, paddingTop: spacing.sm + 4 },
    tableContent: { paddingTop: spacing.sm + 4 },
    photoCard: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.rule,
      marginBottom: spacing.sm + 2,
      overflow: 'hidden',
    },
    photoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 4,
      padding: spacing.sm + 2,
    },
    photoThumb: {
      width: 44,
      height: 44,
      borderRadius: radius.button,
      backgroundColor: colors.bgElevated,
    },
    photoTitle: { color: colors.textPrimary, fontSize: 15, fontFamily: fontFamily.bodySemiBold },
    photoSub: { color: colors.textSecondary, fontSize: 13, marginTop: 1 },
    chevronUp: { transform: [{ rotate: '180deg' }] },
    photoLarge: { width: '100%', height: 260, backgroundColor: '#000000' },
    banner: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.rule,
      padding: spacing.sm + 5,
      marginBottom: spacing.sm + 4,
      gap: spacing.sm + 2,
    },
    summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
    checkPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.bgElevated,
      borderRadius: radius.full,
      paddingHorizontal: spacing.sm + 2,
      height: 30,
    },
    checkPillText: { color: colors.textPrimary, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    dot: { width: 8, height: 8, borderRadius: 4 },
    bannerText: { color: colors.textSecondary, fontSize: 14.5, fontFamily: fontFamily.bodyMedium },
    legendRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    swatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 1 },
    legendText: { color: colors.textSecondary, fontSize: 13, marginRight: spacing.sm },
    controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.bgPrimary,
      borderRadius: radius.full,
      padding: 3,
    },
    segmentItem: {
      paddingHorizontal: spacing.sm + 4,
      height: 30,
      borderRadius: radius.full,
      justifyContent: 'center',
    },
    segmentActive: {
      backgroundColor: colors.bgElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    segmentText: { color: colors.textSecondary, fontSize: 13.5, fontFamily: fontFamily.bodyMedium },
    segmentTextActive: { color: colors.textPrimary, fontFamily: fontFamily.bodySemiBold },
    filter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 36,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterActive: { borderColor: colors.warning, backgroundColor: colors.warning + '1F' },
    checkbox: {
      width: 16,
      height: 16,
      borderRadius: 4,
      borderWidth: 1.5,
      borderColor: colors.textSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxOn: { backgroundColor: colors.textPrimary, borderColor: colors.textPrimary },
    filterText: { color: colors.textPrimary, fontSize: 13.5, fontFamily: fontFamily.bodyMedium },
    hint: { color: colors.textSecondary, fontSize: 13.5, marginBottom: spacing.sm },
    empty: {
      color: colors.textSecondary,
      fontSize: 14.5,
      textAlign: 'center',
      paddingVertical: spacing.xl,
    },
    footer: { paddingTop: spacing.xs, gap: spacing.sm + 2 },
    addButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
    scanMore: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
      borderWidth: 1.5,
      borderColor: colors.brand,
      backgroundColor: colors.brandSoft,
      borderRadius: radius.button,
      paddingVertical: spacing.sm + 6,
    },
    scanMoreText: { color: colors.brand, fontSize: 15, fontFamily: fontFamily.bodySemiBold },
    highlight: {
      ...StyleSheet.absoluteFill,
      bottom: spacing.sm,
      borderRadius: radius.card,
      borderWidth: 2,
      borderColor: colors.brand,
      backgroundColor: colors.brandSoft,
    },
    addRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: 'dashed',
      borderRadius: radius.button,
      paddingVertical: spacing.sm + 6,
    },
    addRowText: { color: colors.textPrimary, fontSize: 15, fontFamily: fontFamily.bodyMedium },
    saveButton: {
      backgroundColor: colors.brand,
      boxShadow: `0 3px 0 ${colors.pressEdge}`,
      borderRadius: radius.button,
      paddingVertical: spacing.sm + 7,
      alignItems: 'center',
    },
    saveButtonText: { color: colors.onBrand, fontSize: 16, fontFamily: fontFamily.bodySemiBold },
    photoOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
    photoClose: {
      position: 'absolute',
      right: spacing.md,
      width: 38,
      height: 38,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.15)',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10,
      elevation: 10,
    },
  });
