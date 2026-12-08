import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useLanguage, useT } from '../../i18n';
import { formatDisplayDate } from '../../lib/dateGroup';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { safePush } from '../../lib/navGuard';
import { showActionError } from '../../lib/saveError';
import { useDialogStore } from '../../store/useDialogStore';
import { usePeopleStore } from '../../store/usePeopleStore';
import { PersonEntry } from '../../data/mockPeople';
import { fontFamily, radius, spacing, textStyles, ThemeColors, useTheme } from '../../theme';
import { formatFigure, MarginRule } from './ledger';
import { buildEditRoute, buildEntryActionOptions } from './entryActions';
import { EntryActionsSheet } from './EntryActionsSheet';
import { EntryGroup } from './personStats';

interface PersonTimelineProps {
  groups: EntryGroup[];
  personId: string;
}

const FIGURE_FONT_SIZE = 14;

function figureWidth(text: string): number {
  let width = 8;
  for (const ch of text) width += /[0-9]/.test(ch) ? FIGURE_FONT_SIZE * 0.68 : FIGURE_FONT_SIZE * 0.4;
  return Math.ceil(width);
}

export function PersonTimeline({ groups, personId }: PersonTimelineProps) {
  const t = useT();
  const language = useLanguage();
  const [selected, setSelected] = useState<PersonEntry | null>(null);
  const colors = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { amtWidth, balWidth } = useMemo(() => {
    let amt = 0;
    let bal = 0;
    for (const group of groups) {
      for (const { entry, runningBalance } of group.items) {
        amt = Math.max(amt, figureWidth(formatFigure(entry.amount)));
        bal = Math.max(bal, figureWidth(`${runningBalance < 0 ? '-' : ''}${formatFigure(runningBalance)}`));
      }
    }
    return { amtWidth: { width: Math.max(82, amt) }, balWidth: { width: Math.max(86, bal) } };
  }, [groups]);
  let rowIndex = 0;

  function openEntry(entry: PersonEntry) {
    haptics.select();
    setSelected(entry);
  }

  function startEdit(entry: PersonEntry) {
    setSelected(null);
    safePush(buildEditRoute(personId, entry.id));
  }

  function confirmDelete(entry: PersonEntry) {
    setSelected(null);
    useDialogStore.getState().show({
      title: t('people.entry.deleteTitle'),
      message: t('people.entry.deleteConfirm', { amount: formatAmount(entry.amount) }),
      confirmText: t('common.delete'),
      destructive: true,
      onConfirm: async () => {
        try {
          await usePeopleStore.getState().deleteEntry(personId, entry.id);
          haptics.success();
        } catch (error) {
          showActionError(t('people.entry.deleteFailed'), error);
        }
      },
    });
  }

  return (
    <View style={styles.card}>
      <View style={[styles.row, styles.headRow]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text style={[styles.head, styles.colNote]}>{t('people.ledger.note')}</Text>
        <Text style={[styles.head, styles.colAmt, amtWidth, styles.right]}>{t('people.ledger.gave')}</Text>
        <Text style={[styles.head, styles.colAmt, amtWidth, styles.right]}>{t('people.ledger.got')}</Text>
        <MarginRule />
        <Text style={[styles.head, styles.colBal, balWidth, styles.right]}>{t('people.ledger.balance')}</Text>
      </View>

      {groups.map((group) => (
        <View key={group.key}>
          <View style={styles.groupRow}>
            <Text style={styles.groupLabel} accessibilityRole="header" numberOfLines={1}>
              {group.label}
            </Text>
            <View style={styles.groupLine} />
          </View>
          {group.items.map(({ entry, runningBalance }) => {
            const gave = entry.direction === 'gave';
            const delay = Math.min(rowIndex++, 10) * 35;
            const directionLabel = gave ? t('people.gave') : t('people.got');
            const hasNote = !!entry.note?.trim();
            const balTone =
              runningBalance === 0 ? colors.textTertiary : runningBalance > 0 ? colors.moneyIn : colors.moneyOut;
            const balanceCaption =
              runningBalance === 0
                ? t('people.timeline.settled')
                : t('people.timeline.balance', {
                    amount: `${runningBalance > 0 ? '' : '-'}${formatAmount(Math.abs(runningBalance))}`,
                  });
            return (
              <Animated.View key={entry.id} entering={FadeInDown.duration(260).delay(delay)} style={styles.entryWrap}>
              <Pressable
                style={({ pressed }) => [styles.row, styles.entryRow, pressed && styles.pressed]}
                onPress={() => openEntry(entry)}
                onLongPress={() => openEntry(entry)}
                accessible
                accessibilityRole="button"
                accessibilityHint={t('people.entry.openA11y')}
                accessibilityLabel={`${t('people.timeline.a11yEntry', {
                  what: directionLabel,
                  amount: formatAmount(entry.amount),
                  note: hasNote ? `, ${entry.note}` : '',
                  group: group.label,
                  time: entry.time,
                })}. ${balanceCaption}`}
              >
                <View style={styles.colNote}>
                  <Text style={[styles.note, !hasNote && styles.noteMuted]} numberOfLines={2}>
                    {hasNote ? entry.note : directionLabel}
                  </Text>
                  <Text style={styles.time} numberOfLines={1}>
                    {entry.time}
                  </Text>
                </View>
                <Text
                  style={[styles.num, styles.colAmt, amtWidth, styles.right, { color: colors.moneyOut }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {gave ? formatFigure(entry.amount) : ''}
                </Text>
                <Text
                  style={[styles.num, styles.colAmt, amtWidth, styles.right, { color: colors.moneyIn }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {gave ? '' : formatFigure(entry.amount)}
                </Text>
                <MarginRule />
                <Text
                  style={[styles.num, styles.bal, styles.colBal, balWidth, styles.right, { color: balTone }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {runningBalance < 0 ? '-' : ''}
                  {formatFigure(runningBalance)}
                </Text>
              </Pressable>
              </Animated.View>
            );
          })}
        </View>
      ))}
      <EntryActionsSheet
        visible={!!selected}
        title={t('people.entry.sheetTitle')}
        summary={
          selected
            ? t('people.entry.summary', {
                what: selected.direction === 'gave' ? t('people.gave') : t('people.got'),
                amount: formatAmount(selected.amount),
                date: formatDisplayDate(new Date(selected.occurredAt), language),
              })
            : ''
        }
        note={selected?.note?.trim() || undefined}
        closeLabel={t('people.sheet.close')}
        onClose={() => setSelected(null)}
        options={
          selected
            ? buildEntryActionOptions(
                {
                  edit: t('people.entry.edit'),
                  editBody: t('people.entry.editBody'),
                  delete: t('people.entry.delete'),
                  deleteBody: t('people.entry.deleteBody'),
                },
                { onEdit: () => startEdit(selected), onDelete: () => confirmDelete(selected) },
              )
            : []
        }
      />
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.rule,
      paddingHorizontal: spacing.sm,
      paddingBottom: spacing.xs,
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    headRow: {
      minHeight: 34,
      borderBottomWidth: 1,
      borderBottomColor: colors.rule,
    },
    entryWrap: {
      borderBottomWidth: 1,
      borderBottomColor: colors.ruleSoft,
    },
    entryRow: {
      minHeight: 48,
    },
    pressed: {
      opacity: 0.6,
    },
    head: {
      ...textStyles.label,
      fontSize: 13,
      letterSpacing: 0.8,
      color: colors.textTertiary,
      paddingHorizontal: 4,
    },
    colNote: {
      flex: 1,
      minWidth: 0,
    },
    colAmt: {
      width: 82,
    },
    colBal: {
      width: 86,
    },
    right: {
      textAlign: 'right',
    },
    groupRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 30,
      paddingHorizontal: 4,
      paddingTop: spacing.sm,
    },
    groupLabel: {
      ...textStyles.stamp,
      fontSize: 13,
      color: colors.brand,
    },
    groupLine: {
      flex: 1,
      height: 1,
      borderBottomWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.rule,
    },
    time: {
      ...textStyles.numericSmall,
      fontSize: 12,
      color: colors.textTertiary,
      paddingHorizontal: 4,
      marginTop: 0,
      paddingBottom: spacing.sm,
    },
    note: {
      fontFamily: fontFamily.body,
      fontSize: 14,
      lineHeight: 17,
      color: colors.textPrimary,
      paddingHorizontal: 4,
      paddingTop: spacing.sm,
    },
    noteMuted: {
      color: colors.textTertiary,
    },
    num: {
      ...textStyles.numeric,
      fontSize: 14,
      paddingHorizontal: 2,
    },
    bal: {
      fontFamily: fontFamily.monoSemiBold,
    },
  });
