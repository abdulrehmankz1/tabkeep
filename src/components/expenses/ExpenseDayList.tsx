import { ReactElement, ReactNode, useMemo } from 'react';
import { SectionList, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { safePush } from '../../lib/navGuard';
import { MockExpense } from '../../data/mockExpenses';
import { confirmMoveToBin } from '../../store/useExpensesStore';
import { useCategoryResolver } from '../../store/useCategoriesStore';
import { RevealView } from '../motion/RevealView';
import { useRevealWindowOpen } from '../motion/useRevealWindow';
import { borderWidth, radius, spacing, useTheme } from '../../theme';
import { AmountText } from '../ui/AmountText';
import { Card } from '../ui/Card';
import { ExpenseRow } from '../ui/ExpenseRow';
import { GroupHeader } from '../ui/GroupHeader';

export interface ExpenseDaySection {
  key: string;
  title: string;
  total: number;
  items: MockExpense[];
}

interface Props {
  sections: ExpenseDaySection[];
  header?: ReactElement | null;
  empty?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  revealOffset?: number;
}

export function ExpenseDayList({ sections, header, empty, contentStyle, revealOffset = 0 }: Props) {
  const colors = useTheme();
  const resolveCategory = useCategoryResolver();
  const revealOpen = useRevealWindowOpen();
  const data = useMemo(
    () => sections.map((s, order) => ({ ...s, order, data: [s.items] })),
    [sections],
  );

  return (
    <SectionList
      sections={data}
      keyExtractor={(section) => section[0]?.id ?? 'empty'}
      stickySectionHeadersEnabled
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, contentStyle]}
      ListHeaderComponent={header}
      ListEmptyComponent={<View style={styles.empty}>{empty}</View>}
      renderSectionHeader={({ section }) => (
        <View style={{ backgroundColor: colors.bgPrimary }}>
          <RevealView index={section.order + revealOffset} enabled={revealOpen}>
            <GroupHeader
              title={section.title}
              right={<AmountText amount={section.total} tone="neutral" role="numericSmall" />}
              style={styles.header}
            />
          </RevealView>
        </View>
      )}
      renderItem={({ item, section }) => (
        <RevealView index={section.order + revealOffset} enabled={revealOpen}>
          <Card
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSoft },
            ]}
          >
            {item.map((e) => {
              const resolved = resolveCategory(e.category);
              return (
                <ExpenseRow
                  key={e.id}
                  note={e.note}
                  category={resolved.label}
                  icon={resolved.icon}
                  time={e.time}
                  amount={Math.abs(e.amount)}
                  source={e.source}
                  onPress={() => safePush(`/expense/${e.id}`)}
                  onLongPress={() => confirmMoveToBin(e.id, e.note)}
                />
              );
            })}
          </Card>
        </RevealView>
      )}
    />
  );
}

export function groupByDay(
  expenses: MockExpense[],
  labelFor: (iso: string) => string,
): ExpenseDaySection[] {
  const groups = new Map<string, MockExpense[]>();
  for (const expense of expenses) {
    const list = groups.get(expense.date) ?? [];
    list.push(expense);
    groups.set(expense.date, list);
  }
  return Array.from(groups.entries()).map(([date, items]) => ({
    key: date,
    title: labelFor(date),
    total: items.reduce((sum, e) => sum + Math.abs(e.amount), 0),
    items,
  }));
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl, flexGrow: 1 },
  header: {
    marginBottom: 0,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  card: {
    borderRadius: radius.card,
    borderWidth: borderWidth.hairline,
  },
  empty: { paddingTop: spacing.xl },
});
