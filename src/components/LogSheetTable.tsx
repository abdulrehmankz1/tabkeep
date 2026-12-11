import { memo, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatLogDate, LogField, LogRow, METER_GROUPS } from '../lib/logSheet';
import { isBuiltInField, isNumericBuiltIn, LogColumnConfig, ResolvedColumn, visibleColumns } from '../lib/logSheetColumns';
import { borderWidth, maxFontScale, radius, spacing, textStyles, ThemeColors, useTheme } from '../theme';
import { exactLogNumber } from './LogRowCard';

const COLUMN_WIDTHS: Record<LogField, number> = {
  date: 82,
  rhPresent: 88,
  rhPrevious: 88,
  rhDiff: 84,
  kwhPresent: 96,
  kwhPrevious: 96,
  kwhDiff: 84,
  diesel: 80,
  maintenance: 96,
  cost: 80,
  remarks: 140,
};

const GROUP_LABELS = ['Running hours (R/H)', 'Amount'];

const widthOf = (c: ResolvedColumn) => (isBuiltInField(c.key) ? COLUMN_WIDTHS[c.key] : c.kind === 'text' ? 140 : 96);

function groupIndex(key: string): number {
  return METER_GROUPS.findIndex((g) => g.present === key || g.previous === key || g.diff === key);
}

// Adjacent columns of the same meter group share a header band.
function groupHeaders(columns: ResolvedColumn[]) {
  const bands: { label: string; width: number; group: number }[] = [];
  for (const c of columns) {
    const group = groupIndex(c.key);
    const last = bands[bands.length - 1];
    if (last && last.group === group) last.width += widthOf(c);
    else bands.push({ label: group >= 0 ? GROUP_LABELS[group] : '', width: widthOf(c), group });
  }
  return bands;
}

interface LogSheetTableProps {
  rows: LogRow[];
  columns?: LogColumnConfig;
  showFlags?: boolean;
  onCellPress?: (rowIndex: number, key: string) => void;
}

function cellText(row: LogRow, key: string): string {
  if (key === 'date') return formatLogDate(row.date);
  if (key === 'remarks') return row.remarks;
  if (isNumericBuiltIn(key)) return exactLogNumber(row[key]);
  const value = row.extra?.[key];
  if (typeof value === 'number') return exactLogNumber(value);
  return typeof value === 'string' ? value : '';
}

function LogSheetTableBase({ rows, columns: config, showFlags = true, onCellPress }: LogSheetTableProps) {
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const columns = useMemo(() => visibleColumns(config), [config]);
  const bands = useMemo(() => groupHeaders(columns), [columns]);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      <View style={styles.table}>
        <View style={styles.groupRow}>
          {bands.map((g, i) => (
            <View key={i} style={[styles.groupCell, { width: g.width }]}>
              {!!g.label && <Text maxFontSizeMultiplier={maxFontScale.label} style={styles.groupText}>{g.label}</Text>}
            </View>
          ))}
        </View>
        <View style={[styles.row, styles.headerRow]}>
          {columns.map((c) => (
            <View key={c.key} style={[styles.headerCell, { width: widthOf(c) }]}>
              <Text style={[styles.headerText, c.kind === 'text' && styles.cellTextLeft]} numberOfLines={2}>
                {c.label}
              </Text>
            </View>
          ))}
        </View>
        {rows.map((row, rowIndex) => (
          <View key={row.id} style={[styles.row, rowIndex % 2 === 1 && styles.rowAlt]}>
            {columns.map((c) => {
              const f = c.key;
              const flag = showFlags && isBuiltInField(f) ? row.flags[f] : undefined;
              const derived = c.derived;
              const isText = c.kind === 'text';
              return (
                <Pressable
                  key={f}
                  disabled={!onCellPress || derived}
                  onPress={() => onCellPress?.(rowIndex, f)}
                  style={[
                    styles.cell,
                    { width: widthOf(c) },
                    flag === 'check' && styles.cellCheck,
                    flag === 'fixed' && styles.cellFixed,
                  ]}
                >
                  <Text maxFontSizeMultiplier={maxFontScale.numeric}
                    style={[styles.cellText, isText && styles.cellTextLeft, derived && styles.cellDerived]}
                    numberOfLines={isText ? 2 : 1}
                    adjustsFontSizeToFit={!isText}
                    minimumFontScale={0.75}
                  >
                    {cellText(row, f) || (onCellPress && !derived ? '·' : '')}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export const LogSheetTable = memo(LogSheetTableBase);

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    scroll: { paddingHorizontal: spacing.screen },
    table: {
      backgroundColor: colors.bgSurface,
      borderRadius: radius.card,
      borderWidth: borderWidth.hairline,
      borderColor: colors.borderSoft,
      overflow: 'hidden',
    },
    groupRow: { flexDirection: 'row', backgroundColor: colors.bgSurfaceAlt },
    groupCell: { paddingTop: spacing.sm, paddingBottom: spacing.xs, alignItems: 'center' },
    groupText: { ...textStyles.label, color: colors.textSecondary },
    row: { flexDirection: 'row', borderTopWidth: borderWidth.hairline, borderTopColor: colors.borderSoft },
    rowAlt: {},
    headerRow: { minHeight: 44, backgroundColor: colors.bgSurfaceAlt, borderTopWidth: 0 },
    headerCell: { justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 6 },
    headerText: {
      color: colors.textSecondary,
      ...textStyles.label,
      textAlign: 'center',
    },
    cell: {
      paddingVertical: 10,
      paddingHorizontal: 6,
      justifyContent: 'center',
      borderLeftWidth: borderWidth.underline,
      borderLeftColor: 'transparent',
    },
    cellCheck: { backgroundColor: colors.warning + '1F', borderLeftColor: colors.warning },
    cellFixed: { backgroundColor: colors.info + '14', borderLeftColor: colors.info },
    cellText: { ...textStyles.numeric, color: colors.textPrimary, textAlign: 'center' },
    cellTextLeft: { textAlign: 'left' },
    cellDerived: { color: colors.textSecondary },
  });
