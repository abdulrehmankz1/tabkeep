import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MockExpense } from '../../data/mockExpenses';
import { useLanguage, useT } from '../../i18n';
import type { ActivityDay, ActivityEntry } from '../../lib/accountActivity';
import { signedAmountLabel } from '../../lib/accountActivity';
import type { AccountItem } from '../../lib/accountBalance';
import { themedAccountColor } from '../../lib/accountMeta';
import { dayLabelForIso, formatDisplayTime } from '../../lib/dateGroup';
import { type EntryMovement, movementFromTransfer } from '../../lib/entryMovement';
import { formatAmount } from '../../lib/money';
import { safePush } from '../../lib/navGuard';
import { useCategoryResolver } from '../../store/useCategoriesStore';
import { useIncomeCategoryResolver } from '../../store/useIncomeCategoriesStore';
import { usePeopleStore } from '../../store/usePeopleStore';
import {
  controlHeight,
  maxFontScale,
  spacing,
  tabularNums,
  textStyles,
  useResolvedTheme,
  useTheme,
} from '../../theme';
import type { IconName } from '../icons';
import { PressableScale } from '../motion/PressableScale';
import { buildEditRoute } from '../people/entryActions';
import { ActionButton } from '../ui/ActionButton';
import { Card, useCardGutter } from '../ui/Card';
import { GroupHeader } from '../ui/GroupHeader';
import { IconTile } from '../ui/Row';

export const ACTIVITY_PAGE_DAYS = 20;

interface RowView {
  title: string;
  meta: string;
  icon: IconName;
  iconColor?: string;
  onPress?: () => void;
}

function useRowView(accounts: readonly AccountItem[]) {
  const t = useT();
  const light = useResolvedTheme() === 'light';
  const resolveExpense = useCategoryResolver();
  const resolveIncome = useIncomeCategoryResolver();
  const people = usePeopleStore((s) => s.people);
  const accountName = (id?: string) =>
    accounts.find((a) => a.id === id)?.name ?? t('accounts.activity.deletedAccount');
  const timeOf = (entry: ActivityEntry<MockExpense>) =>
    entry.expense?.time || formatDisplayTime(new Date(entry.occurredAt));
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

  const movementView = (
    { entryId, personId }: EntryMovement,
    entry: ActivityEntry<MockExpense>,
  ): RowView => {
    const person = people.find((p) => p.id === personId);
    const editable = !person?.deletedAt && person?.entries.some((e) => e.id === entryId);
    const gave = entry.kind === 'transferOut';
    return {
      title: t(`accounts.activity.${entry.kind}`, {
        name: person?.name ?? t('expenses.payer.deleted'),
      }),
      meta: join(t(gave ? 'people.gave' : 'people.got'), entry.transfer?.note, timeOf(entry)),
      icon: 'user',
      onPress: editable ? () => safePush(buildEditRoute(personId, entryId)) : undefined,
    };
  };

  return (entry: ActivityEntry<MockExpense>): RowView => {
    const time = timeOf(entry);
    switch (entry.kind) {
      case 'expense': {
        const category = resolveExpense(entry.expense?.category ?? '');
        return {
          title: entry.expense?.note || category.label,
          meta: join(category.label, time),
          icon: category.icon,
          iconColor: category.color,
          onPress: () => safePush(`/expense/${entry.id}`),
        };
      }
      case 'income': {
        const category = resolveIncome(entry.income?.category ?? '');
        return {
          title: entry.income?.note || category.label,
          meta: join(t('accounts.activity.income'), category.label, time),
          icon: category.icon as IconName,
          iconColor: category.color,
          onPress: () => safePush(`/income/${entry.id}`),
        };
      }
      case 'transferIn':
      case 'transferOut': {
        const movement = entry.transfer && movementFromTransfer(entry.transfer);
        if (movement) return movementView(movement, entry);
        return {
          title: t(`accounts.activity.${entry.kind}`, { name: accountName(entry.otherAccountId) }),
          meta: join(t('accounts.activity.transfer'), entry.transfer?.note, time),
          icon: 'transfer',
          onPress: () => safePush(`/transfer?id=${entry.id}`),
        };
      }
      default: {
        const name = entry.goal?.name ?? t('accounts.activity.goal');
        return {
          title: t(`accounts.activity.${entry.kind}`, { name }),
          meta: join(t('accounts.activity.goal'), entry.goalEntry?.note, time),
          icon: (entry.goal?.icon as IconName | undefined) ?? 'tag',
          iconColor: entry.goal ? themedAccountColor(entry.goal.color, light) : undefined,
          onPress: entry.goal ? () => safePush(`/goal/${entry.goal?.id}`) : undefined,
        };
      }
    }
  };
}

function ActivityRow({ view, amount }: { view: RowView; amount: number }) {
  const t = useT();
  const colors = useTheme();
  const gutter = useCardGutter();
  const label = signedAmountLabel(amount, formatAmount);
  return (
    <PressableScale
      scaleTo={1}
      underlayColor={view.onPress ? colors.bgPressed : undefined}
      onPress={view.onPress}
      disabled={!view.onPress}
      accessibilityRole={view.onPress ? 'button' : 'text'}
      accessibilityLabel={t('accounts.activity.rowA11y', {
        title: view.title,
        meta: view.meta,
        amount: label,
      })}
      style={[styles.row, { paddingHorizontal: gutter }]}
    >
      <IconTile icon={view.icon} color={view.iconColor} />
      <View style={styles.body}>
        <Text
          style={[styles.title, { color: colors.textPrimary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.listItem}
        >
          {view.title}
        </Text>
        <Text
          style={[styles.meta, { color: colors.textTertiary }]}
          numberOfLines={1}
          maxFontSizeMultiplier={maxFontScale.meta}
        >
          {view.meta}
        </Text>
      </View>
      <Text
        style={[styles.amount, { color: amount > 0 ? colors.moneyIn : colors.textPrimary }]}
        numberOfLines={1}
        maxFontSizeMultiplier={maxFontScale.numeric}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export interface AccountActivityListProps {
  days: ActivityDay<MockExpense>[];
  accounts: readonly AccountItem[];
}

export function AccountActivityList({ days, accounts }: AccountActivityListProps) {
  const t = useT();
  const language = useLanguage();
  const view = useRowView(accounts);
  const [shown, setShown] = useState(ACTIVITY_PAGE_DAYS);
  return (
    <View testID="account-activity">
      {days.slice(0, shown).map((day) => (
        <View key={day.key} style={styles.day}>
          <GroupHeader
            variant="day"
            title={dayLabelForIso(day.key, language)}
            total={signedAmountLabel(day.net, formatAmount)}
            style={styles.dayHead}
            testID={`account-day-${day.key}`}
          />
          <Card>
            {day.entries.map((entry) => (
              <ActivityRow key={entry.key} view={view(entry)} amount={entry.amount} />
            ))}
          </Card>
        </View>
      ))}
      {days.length > shown && (
        <ActionButton
          variant="secondary"
          size="sm"
          label={t('accounts.detail.showMore')}
          onPress={() => setShown((n) => n + ACTIVITY_PAGE_DAYS)}
          style={styles.more}
        />
      )}
    </View>
  );
}

export const accountActivityStyles = StyleSheet.create({
  day: { marginTop: spacing.xs },
  dayHead: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: controlHeight.rowWithMeta,
    paddingVertical: spacing.sm,
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { ...textStyles.listItem },
  meta: { ...textStyles.meta },
  amount: { ...textStyles.numericSmall, ...tabularNums, flexShrink: 0 },
  more: { marginTop: spacing.md, alignSelf: 'center' },
});

const styles = accountActivityStyles;
