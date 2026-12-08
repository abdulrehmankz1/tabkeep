import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';
import { CellFlag, formatLogDate, LogRow, METER_GROUPS, NumericLogField, parseLogDateInput, parseLogNumber } from '../lib/logSheet';
import { isNumericBuiltIn, ResolvedColumn } from '../lib/logSheetColumns';
import { fontFamily, radius, spacing, ThemeColors, useTheme } from '../theme';
import { Icon } from './icons';
import { useT } from '../i18n';

/** Formats without rounding, only stripping float noise (0.1 + 0.2). */
export function exactLogNumber(value: number | null): string {
  return value === null ? '' : String(Number(value.toPrecision(12)));
}

type Styles = ReturnType<typeof createStyles>;

interface FieldProps {
  label: string;
  a11yLabel: string;
  flag?: CellFlag;
  styles: Styles;
  colors: ThemeColors;
  onFocusInput: (input: TextInput | null) => void;
}

function flagStyle(styles: Styles, flag?: CellFlag) {
  return flag === 'check' ? styles.boxCheck : flag === 'fixed' ? styles.boxFixed : null;
}

function NumberField({
  label,
  a11yLabel,
  value,
  flag,
  styles,
  colors,
  onFocusInput,
  onCommit,
}: FieldProps & { value: number | null; onCommit: (value: number | null) => void }) {
  const ref = useRef<TextInput>(null);
  const focused = useRef(false);
  const [text, setText] = useState(() => exactLogNumber(value));

  useEffect(() => {
    if (!focused.current) setText(exactLogNumber(value));
  }, [value]);

  return (
    <Pressable style={[styles.box, flagStyle(styles, flag)]} onPress={() => ref.current?.focus()} accessible={false}>
      <Text style={styles.boxLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
      <TextInput
        ref={ref}
        value={text}
        onChangeText={(t) => {
          const clean = t.replace(/[^0-9.,-]/g, '');
          setText(clean);
          const parsed = parseLogNumber(clean);
          if (parsed !== undefined) onCommit(parsed);
        }}
        onFocus={() => {
          focused.current = true;
          onFocusInput(ref.current);
        }}
        onBlur={() => {
          focused.current = false;
          if (parseLogNumber(text) !== value) setText(exactLogNumber(value));
        }}
        keyboardType="decimal-pad"
        placeholder="—"
        placeholderTextColor={colors.textSecondary}
        selectTextOnFocus
        accessibilityLabel={a11yLabel}
        style={styles.boxInput}
      />
    </Pressable>
  );
}

function TextField({
  label,
  a11yLabel,
  value,
  styles,
  colors,
  onFocusInput,
  onCommit,
}: FieldProps & { value: string; onCommit: (value: string) => void }) {
  const ref = useRef<TextInput>(null);
  return (
    <Pressable style={styles.box} onPress={() => ref.current?.focus()} accessible={false}>
      <Text style={styles.boxLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onCommit}
        onFocus={() => onFocusInput(ref.current)}
        placeholder="—"
        placeholderTextColor={colors.textSecondary}
        accessibilityLabel={a11yLabel}
        style={[styles.boxInput, styles.textInput]}
      />
    </Pressable>
  );
}

function ReadOnlyField({ label, a11yLabel, value, flag, styles }: Omit<FieldProps, 'onFocusInput' | 'colors'> & { value: number | null }) {
  const negative = value !== null && value < 0;
  return (
    <View
      style={[styles.box, styles.readOnly, flagStyle(styles, flag)]}
      accessible
      accessibilityLabel={`${a11yLabel} ${exactLogNumber(value)}`}
    >
      <Text style={styles.boxLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.boxValue, negative && styles.negative]} numberOfLines={1} adjustsFontSizeToFit>
        {value === null ? '—' : exactLogNumber(value)}
      </Text>
    </View>
  );
}

function DateChip({
  date,
  month,
  flag,
  styles,
  colors,
  onFocusInput,
  onCommit,
}: Omit<FieldProps, 'label' | 'a11yLabel'> & { date: string | null; month: string | null; onCommit: (date: string | null) => void }) {
  const ref = useRef<TextInput>(null);
  const focused = useRef(false);
  const display = date ? formatLogDate(date) : '';
  const [text, setText] = useState(display);

  useEffect(() => {
    if (!focused.current) setText(display);
  }, [display]);

  return (
    <Pressable style={[styles.dateChip, flagStyle(styles, flag)]} onPress={() => ref.current?.focus()} accessible={false}>
      <Icon name="edit" size={11} color={colors.textSecondary} />
      <TextInput
        ref={ref}
        value={text}
        onChangeText={(t) => {
          setText(t);
          if (!t.trim()) onCommit(null);
          else {
            const parsed = parseLogDateInput(t, month);
            if (parsed) onCommit(parsed);
          }
        }}
        onFocus={() => {
          focused.current = true;
          onFocusInput(ref.current);
        }}
        onBlur={() => {
          focused.current = false;
          setText(display);
        }}
        keyboardType="numbers-and-punctuation"
        placeholder="dd-mm-yy"
        placeholderTextColor={colors.textSecondary}
        selectTextOnFocus
        accessibilityLabel="Date"
        style={styles.dateInput}
      />
    </Pressable>
  );
}

interface LogRowCardProps {
  row: LogRow;
  month: string | null;
  /** Visible columns in display order (memoize in the parent). */
  columns: ResolvedColumn[];
  animate: boolean;
  onNumber: (rowId: string, field: NumericLogField, value: number | null) => void;
  onExtra: (rowId: string, columnId: string, value: number | string | null) => void;
  onDate: (rowId: string, date: string | null) => void;
  onRemarks: (rowId: string, remarks: string) => void;
  onDelete: (rowId: string) => void;
  onFocusInput: (input: TextInput | null) => void;
}

const SHORT_LABELS: Partial<Record<NumericLogField, string>> = {
  rhPresent: 'Present',
  rhPrevious: 'Previous',
  rhDiff: 'Diff.',
  kwhPresent: 'Present',
  kwhPrevious: 'Previous',
  kwhDiff: 'Diff.',
};

const GROUP_LABELS = ['R/H', 'Amount'];
const GROUP_A11Y = ['Running hours', 'Amount'];
const LOOSE_PER_ROW = 3;

const groupOf = (key: string) => METER_GROUPS.findIndex((g) => g.present === key || g.previous === key || g.diff === key);

// Splits visible columns into meter-group rows (in first-appearance order) and the remaining loose fields.
function layoutColumns(columns: ResolvedColumn[]) {
  const groups: { index: number; columns: ResolvedColumn[] }[] = [];
  const loose: ResolvedColumn[] = [];
  let remarks: ResolvedColumn | undefined;
  for (const c of columns) {
    if (c.key === 'date') continue;
    if (c.key === 'remarks') {
      remarks = c;
      continue;
    }
    const g = groupOf(c.key);
    if (g < 0) {
      loose.push(c);
      continue;
    }
    const existing = groups.find((x) => x.index === g);
    if (existing) existing.columns.push(c);
    else groups.push({ index: g, columns: [c] });
  }
  const looseRows: ResolvedColumn[][] = [];
  for (let i = 0; i < loose.length; i += LOOSE_PER_ROW) looseRows.push(loose.slice(i, i + LOOSE_PER_ROW));
  return { groups, looseRows, remarks };
}

function LogRowCardBase({
  row,
  month,
  columns,
  animate,
  onNumber,
  onExtra,
  onDate,
  onRemarks,
  onDelete,
  onFocusInput,
}: LogRowCardProps) {
  const t = useT();
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const remarksRef = useRef<TextInput>(null);
  const [remarksExpanded, setRemarksExpanded] = useState(false);
  const flags = Object.values(row.flags);
  const status = flags.includes('check') ? 'check' : flags.includes('fixed') ? 'fixed' : null;
  const remarksOpen = remarksExpanded || !!row.remarks || !!row.flags.remarks;
  const shared = { styles, colors, onFocusInput };
  const { groups, looseRows, remarks } = useMemo(() => layoutColumns(columns), [columns]);
  const remarksLabel = remarks?.label ?? 'Remarks';

  function field(c: ResolvedColumn, group = -1) {
    const key = c.key;
    const prefix = group >= 0 ? `${GROUP_A11Y[group]} ` : '';
    if (isNumericBuiltIn(key)) {
      const label = c.renamed ? c.label : (SHORT_LABELS[key] ?? c.label);
      if (c.derived) {
        return (
          <ReadOnlyField key={key} label={label} a11yLabel={prefix + c.label} value={row[key]} flag={row.flags[key]} styles={styles} />
        );
      }
      return (
        <NumberField
          key={key}
          label={label}
          a11yLabel={prefix + c.label}
          value={row[key]}
          flag={row.flags[key]}
          onCommit={(v) => onNumber(row.id, key, v)}
          {...shared}
        />
      );
    }
    const value = row.extra?.[key];
    if (c.kind === 'text') {
      return (
        <TextField
          key={key}
          label={c.label}
          a11yLabel={c.label}
          value={typeof value === 'string' ? value : ''}
          onCommit={(v) => onExtra(row.id, key, v)}
          {...shared}
        />
      );
    }
    return (
      <NumberField
        key={key}
        label={c.label}
        a11yLabel={c.label}
        value={typeof value === 'number' ? value : null}
        onCommit={(v) => onExtra(row.id, key, v)}
        {...shared}
      />
    );
  }

  const remarksButton = remarks && (
    <Pressable
      key="remarks"
      onPress={toggleRemarks}
      style={[styles.remarksButton, remarksOpen && styles.remarksButtonOpen, flagStyle(styles, row.flags.remarks)]}
      accessibilityRole="button"
      accessibilityLabel={remarksOpen ? remarksLabel : t('logsheets.row.addNote', { name: remarksLabel.toLowerCase() })}
      accessibilityState={{ expanded: remarksOpen }}
    >
      <Icon name="edit" size={15} color={remarksOpen ? colors.textPrimary : colors.textSecondary} />
      <Text style={[styles.remarksButtonText, remarksOpen && styles.remarksButtonTextOpen]}>{t('logsheets.row.note')}</Text>
    </Pressable>
  );

  function toggleRemarks() {
    if (!remarksOpen) setRemarksExpanded(true);
    else if (!row.remarks && !row.flags.remarks) setRemarksExpanded(false);
    else remarksRef.current?.focus();
  }

  return (
    <Animated.View
      entering={animate ? FadeInDown.duration(240) : undefined}
      exiting={FadeOut.duration(160)}
      style={styles.card}
    >
      <View style={styles.cardHeader}>
        <DateChip date={row.date} month={month} flag={row.flags.date} onCommit={(d) => onDate(row.id, d)} {...shared} />
        {status && (
          <View style={styles.status}>
            <View style={[styles.dot, { backgroundColor: status === 'check' ? colors.warning : colors.info }]} />
            <Text style={styles.statusText}>{status === 'check' ? t('logsheets.row.check') : t('logsheets.review.autoFilled')}</Text>
          </View>
        )}
        <View style={styles.flex} />
        <Pressable onPress={() => onDelete(row.id)} hitSlop={8} style={styles.iconButton} accessibilityLabel={t('logsheets.row.delete')}>
          <Icon name="trash" size={15} color={colors.textSecondary} />
        </Pressable>
      </View>

      {groups.map((g) => (
        <View key={`group-${g.index}`} style={styles.fieldRow}>
          <Text style={styles.rowLabel}>{GROUP_LABELS[g.index]}</Text>
          {g.columns.map((c) => field(c, g.index))}
        </View>
      ))}

      {looseRows.map((cols, i) => (
        <View key={`loose-${i}`} style={styles.fieldRow}>
          {cols.map((c) => field(c))}
          {i === looseRows.length - 1 && remarksButton}
        </View>
      ))}
      {looseRows.length === 0 && remarksButton && <View style={styles.fieldRow}>{remarksButton}</View>}

      {remarks && remarksOpen && (
        <View style={[styles.box, styles.remarksBox, flagStyle(styles, row.flags.remarks)]}>
          <Text style={styles.boxLabel}>{remarksLabel}</Text>
          <TextInput
            ref={remarksRef}
            value={row.remarks}
            onChangeText={(text) => onRemarks(row.id, text)}
            onFocus={() => onFocusInput(remarksRef.current)}
            onBlur={() => setRemarksExpanded(false)}
            autoFocus={remarksExpanded && !row.remarks}
            placeholder={t('logsheets.row.optional')}
            placeholderTextColor={colors.textSecondary}
            returnKeyType="done"
            accessibilityLabel={remarksLabel}
            style={[styles.boxInput, styles.remarksInput]}
          />
        </View>
      )}
    </Animated.View>
  );
}

export const LogRowCard = memo(LogRowCardBase);

const BOX_H = 44;

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    flex: { flex: 1 },
    card: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.sm,
      marginBottom: spacing.sm,
      gap: 6,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    dateChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.bgElevated,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      paddingLeft: spacing.sm,
      paddingRight: spacing.xs,
      height: 30,
    },
    dateInput: {
      minWidth: 70,
      color: colors.textPrimary,
      fontSize: 14.5,
      fontFamily: fontFamily.monoSemiBold,
      fontVariant: ['tabular-nums'],
      paddingVertical: 0,
    },
    status: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    statusText: { color: colors.textSecondary, fontSize: 13 },
    iconButton: {
      width: 30,
      height: 30,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.bgElevated,
    },
    fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    rowLabel: { width: 44, color: colors.textSecondary, fontSize: 13, fontFamily: fontFamily.bodySemiBold },
    box: {
      flex: 1,
      minWidth: 0,
      height: BOX_H,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bgPrimary,
      paddingHorizontal: 7,
      justifyContent: 'center',
    },
    boxLabel: { color: colors.textSecondary, fontSize: 13, lineHeight: 14 },
    boxInput: {
      height: 24,
      padding: 0,
      color: colors.textPrimary,
      fontSize: 16,
      fontFamily: fontFamily.monoMedium,
      fontVariant: ['tabular-nums'],
    },
    boxValue: {
      color: colors.textSecondary,
      fontSize: 16,
      lineHeight: 22,
      fontFamily: fontFamily.monoMedium,
      fontVariant: ['tabular-nums'],
    },
    boxCheck: { borderColor: colors.warning, backgroundColor: colors.warning + '1F' },
    boxFixed: { borderColor: colors.info + '99', backgroundColor: colors.info + '14' },
    readOnly: { backgroundColor: colors.bgElevated, borderStyle: 'dashed' },
    negative: { color: colors.moneyOut },
    remarksButton: {
      width: 44,
      height: BOX_H,
      borderRadius: radius.button,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: 'dashed',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 1,
    },
    remarksButtonOpen: { borderStyle: 'solid', backgroundColor: colors.bgElevated },
    remarksButtonText: { color: colors.textSecondary, fontSize: 13 },
    remarksButtonTextOpen: { color: colors.textPrimary },
    remarksBox: { flex: 0 },
    remarksInput: { fontSize: 15, fontFamily: fontFamily.body },
    textInput: { fontSize: 15, fontFamily: fontFamily.body },
  });
