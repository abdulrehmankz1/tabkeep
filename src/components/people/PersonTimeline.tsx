import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useLanguage, useT } from '../../i18n';
import { formatDisplayDate } from '../../lib/dateGroup';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { safePush } from '../../lib/navGuard';
import { showActionError } from '../../lib/saveError';
import { useAccountsStore } from '../../store/useAccountsStore';
import { useDialogStore } from '../../store/useDialogStore';
import { confirmMoveToBin, useExpensesStore } from '../../store/useExpensesStore';
import { usePeopleStore } from '../../store/usePeopleStore';
import { showUndo } from '../../store/useSnackbarStore';
import { PersonEntry } from '../../data/mockPeople';
import { borderWidth, fontFamily, maxFontScale, spacing, textStyles, useTheme } from '../../theme';
import { rowExiting, useEntranceWindow } from '../motion/peopleMotion';
import { RevealView } from '../motion/RevealView';
import { AmountText } from '../ui/AmountText';
import { ICON_TILE, IconTile } from '../ui/Row';
import { buildEditRoute, buildEntryActionOptions } from './entryActions';
import { EntryActionsSheet } from './EntryActionsSheet';
import { EntryRequestBadge } from './EntryRequestBadge';
import { buildExpenseEditRoute, findLinkedExpense } from './linkedExpense';
import { useEntryAccountNames } from './useEntryAccountNames';
import { SurfaceCard } from './kit';
import { EntryGroup, entryDayLabel, entryMeta, runningBalanceWords } from './personStats';
import { useEntryRequests } from './useEntryRequests';

const ENTRANCE_OFFSET = 2;

interface PersonTimelineProps {
  groups: EntryGroup[];
  personId: string;
  todayKey: string;
}

export function PersonTimeline({ groups, personId, todayKey }: PersonTimelineProps) {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const [selected, setSelected] = useState<PersonEntry | null>(null);
  const reduceMotion = useReducedMotion();
  const entrance = useEntranceWindow();
  const requests = useEntryRequests(personId);
  const offsets: number[] = [];
  groups.reduce((n, g) => {
    offsets.push(n);
    return n + g.items.length;
  }, ENTRANCE_OFFSET);

  const links = useAccountsStore((s) => s.links);
  const expenses = useExpensesStore((s) => s.expenses);
  const accountNames = useEntryAccountNames();
  const linkedTo = (entry: PersonEntry) =>
    findLinkedExpense(entry.id, personId, links, expenses);
  const selectedIsLinked = !!selected && !!linkedTo(selected);

  function openEntry(entry: PersonEntry) {
    haptics.select();
    setSelected(entry);
  }

  function startEdit(entry: PersonEntry) {
    setSelected(null);
    const expense = linkedTo(entry);
    safePush(expense ? buildExpenseEditRoute(expense.id) : buildEditRoute(personId, entry.id));
  }

  function confirmDelete(entry: PersonEntry) {
    setSelected(null);
    const expense = linkedTo(entry);
    if (expense) {
      confirmMoveToBin(expense.id, expense.note);
      return;
    }
    useDialogStore.getState().show({
      title: t('people.entry.deleteTitle'),
      message: t('people.entry.deleteConfirm', { amount: formatAmount(entry.amount) }),
      confirmText: t('common.delete'),
      destructive: true,
      onConfirm: async () => {
        try {
          await usePeopleStore.getState().deleteEntry(personId, entry.id);
          haptics.success();
          showUndo(t('snackbar.entryDeleted'), () => usePeopleStore.getState().restoreEntry(personId, entry));
        } catch (error) {
          showActionError(t('people.entry.deleteFailed'), error);
        }
      },
    });
  }

  return (
    <View>
      {groups.map((group, gi) => (
        <Animated.View key={`${group.key}:${gi}`} style={styles.section} exiting={rowExiting(reduceMotion)}>
          <View style={[styles.groupHead, styles.groupMonth]}>
            <Text
              style={[textStyles.label, styles.groupLabel, { color: colors.textSecondary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontScale.label}
              accessibilityRole="header"
            >
              {group.label}
            </Text>
            <Text
              style={[textStyles.numericSmall, styles.groupTotal, { color: colors.textSecondary }]}
              numberOfLines={1}
              maxFontSizeMultiplier={maxFontScale.meta}
            >
              {groupTotal(group)}
            </Text>
          </View>
          <SurfaceCard>
            {group.items.map(({ entry, runningBalance }, i) => {
              const gave = entry.direction === 'gave';
              const directionLabel = gave ? t('people.gave') : t('people.got');
              const note = entry.note?.trim();
              const accountName = accountNames.get(entry.id);
              const accountLabel =
                accountName &&
                t(`people.timeline.account.${entry.direction}`, { name: accountName });
              const day = entryDayLabel(entry.date, todayKey, language);
              const balanceWords = runningBalanceWords(t, runningBalance);
              const requestLabel = requests.labelFor(entry);
              const balanceText =
                runningBalance === 0
                  ? t('people.timeline.settled')
                  : t('people.timeline.balance', {
                      amount: formatAmount(Math.abs(runningBalance)),
                    });
              return (
                <Animated.View key={entry.id} exiting={rowExiting(reduceMotion)}>
                  <RevealView index={entrance ? offsets[gi] + i : 0}>
                  {i > 0 && (
                    <View style={[styles.divider, { backgroundColor: colors.borderSoft }]} />
                  )}
                  <Pressable
                    onPress={() => openEntry(entry)}
                    onLongPress={() => openEntry(entry)}
                    accessibilityRole="button"
                    accessibilityHint={t('people.entry.openA11y')}
                    accessibilityLabel={`${t('people.timeline.a11yEntry', {
                      what: directionLabel,
                      amount: formatAmount(entry.amount),
                      note: [note, accountLabel].filter(Boolean).map((part) => `, ${part}`).join(''),
                      group: day,
                      time: entry.time,
                    })}. ${balanceWords}${requestLabel ? `. ${requestLabel}` : ''}`}
                    style={({ pressed }) => [
                      styles.row,
                      pressed && { backgroundColor: colors.bgPressed },
                    ]}
                  >
                    <IconTile
                      icon={gave ? 'arrowup' : 'arrowdown'}
                      color={gave ? colors.moneyOut : colors.moneyIn}
                      background={gave ? colors.moneyOutSoft : colors.moneyInSoft}
                    />
                    <View style={styles.main}>
                      <Text
                        style={[textStyles.bodyStrong, { color: colors.textPrimary }]}
                        numberOfLines={2}
                        maxFontSizeMultiplier={maxFontScale.bodyStrong}
                      >
                        {note || directionLabel}
                      </Text>
                      <Text
                        style={[textStyles.meta, { color: colors.textTertiary }]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={maxFontScale.meta}
                      >
                        {entryMeta([note ? directionLabel : undefined, day, entry.time])}
                      </Text>
                      {!!accountLabel && (
                        <Text
                          style={[textStyles.meta, { color: colors.textTertiary }]}
                          numberOfLines={2}
                          maxFontSizeMultiplier={maxFontScale.meta}
                          testID={`entry-account-${entry.id}`}
                        >
                          {accountLabel}
                        </Text>
                      )}
                      <EntryRequestBadge
                        state={requests.stateFor(entry)}
                        label={requests.badgeFor(entry)}
                        accessibilityLabel={requestLabel}
                      />
                    </View>
                    <View style={styles.amtCol}>
                      <AmountText
                        amount={entry.amount}
                        tone={gave ? 'out' : 'in'}
                        sign
                        role="numeric"
                        accessibilityLabel=""
                        textStyle={styles.amount}
                      />
                      <Text
                        style={[
                          textStyles.numericSmall,
                          styles.bal,
                          { color: colors.textTertiary },
                        ]}
                        numberOfLines={1}
                        maxFontSizeMultiplier={maxFontScale.meta}
                      >
                        {balanceText}
                      </Text>
                    </View>
                  </Pressable>
                  </RevealView>
                </Animated.View>
              );
            })}
          </SurfaceCard>
        </Animated.View>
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
            ? [
                ...requests.optionsFor(selected, () =>
                  setSelected((current) => (current === selected ? null : current)),
                ),
                ...buildEntryActionOptions(
                  {
                    edit: t(selectedIsLinked ? 'people.entry.editExpense' : 'people.entry.edit'),
                    editBody: t(
                      selectedIsLinked ? 'people.entry.editExpenseBody' : 'people.entry.editBody',
                    ),
                    delete: t(
                      selectedIsLinked ? 'people.entry.deleteExpense' : 'people.entry.delete',
                    ),
                    deleteBody: t(
                      selectedIsLinked ? 'people.entry.deleteExpenseBody' : 'people.entry.deleteBody',
                    ),
                  },
                  { onEdit: () => startEdit(selected), onDelete: () => confirmDelete(selected) },
                ),
              ]
            : []
        }
      />
    </View>
  );
}

function groupTotal(group: EntryGroup): string {
  const net = group.items.reduce(
    (sum, { entry }) => sum + (entry.direction === 'gave' ? entry.amount : -entry.amount),
    0,
  );
  const sign = net > 0 ? '+ ' : net < 0 ? '− ' : '';
  return `${sign}${formatAmount(Math.abs(net))}`;
}

const styles = StyleSheet.create({
  section: { marginTop: spacing.sm, gap: spacing.sm },
  groupMonth: { paddingHorizontal: spacing.xs },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  groupLabel: { flex: 1, minWidth: 0 },
  groupTotal: { flexShrink: 0, textAlign: 'right' },
  divider: {
    height: borderWidth.hairline,
    marginLeft: spacing.md + ICON_TILE + spacing.stackGap,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    paddingVertical: spacing.stackGap,
    paddingHorizontal: spacing.md,
    minHeight: 64,
  },
  main: { flex: 1, minWidth: 0, gap: 2 },
  amtCol: { flexShrink: 0, alignItems: 'flex-end', maxWidth: '50%', gap: 2 },
  amount: { fontFamily: fontFamily.bodyBold },
  bal: { textAlign: 'right' },
});

export { styles as personTimelineStyles };
