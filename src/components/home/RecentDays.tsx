import { Pressable, StyleSheet, View } from 'react-native';
import { useLanguage, useT } from '../../i18n';
import { haptics } from '../../lib/haptics';
import { formatAmount } from '../../lib/money';
import { safePush } from '../../lib/navGuard';
import { useCategoryResolver } from '../../store/useCategoriesStore';
import { confirmMoveToBin } from '../../store/useExpensesStore';
import { controlHeight, radius, spacing, useTheme } from '../../theme';
import { useCardSurface } from '../charts';
import { Icon } from '../icons';
import { AppText, Card, expenseMeta } from '../ui';
import { dayHeading, type RecentDay } from './recent';

const TILE = 40;

export function RecentDays({ days }: { days: RecentDay[] }) {
  const t = useT();
  const language = useLanguage();
  const colors = useTheme();
  const surface = useCardSurface();
  const resolveCategory = useCategoryResolver();

  return (
    <View>
      {days.map((day, d) => {
        const heading = dayHeading(day.date, language);
        const total = formatAmount(day.total);
        return (
          <View key={day.date} style={d > 0 ? styles.group : null}>
            <View
              style={styles.dayHead}
              accessible
              accessibilityRole="header"
              accessibilityLabel={t('home.dayTotalA11y', { day: heading, amount: total })}
            >
              <AppText variant="label" tone="secondary" style={styles.dayLabel}>
                {heading}
              </AppText>
              <AppText variant="numericSmall" tone="secondary">
                {total}
              </AppText>
            </View>
            <Card style={surface}>
              {day.items.map((e) => {
                const resolved = resolveCategory(e.category);
                const category = resolved.label;
                const title = e.note?.trim() ? e.note.trim() : category;
                const meta = expenseMeta(category, e.time, e.source === 'ocr' ? t('common.expense.scanned') : null);
                const value = formatAmount(Math.abs(e.amount));
                return (
                  <Pressable
                    key={e.id}
                    onPress={() => safePush(`/expense/${e.id}`)}
                    onLongPress={() => {
                      haptics.select();
                      confirmMoveToBin(e.id, e.note);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${title}, ${meta}, ${value}`}
                    style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
                  >
                    <View style={[styles.tile, { backgroundColor: colors.bgSurfaceAlt }]}>
                      <Icon name={resolved.icon} size={20} color={colors.textPrimary} />
                    </View>
                    <View style={styles.entryMain}>
                      <AppText variant="bodyMedium" numberOfLines={1}>{title}</AppText>
                      <AppText variant="meta" tone="tertiary" numberOfLines={1} style={styles.entryMeta}>
                        {meta}
                      </AppText>
                    </View>
                    <AppText variant="numeric" style={styles.amount}>
                      {value}
                    </AppText>
                  </Pressable>
                );
              })}
            </Card>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: spacing.stackGap },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.stackGap,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
  },
  dayLabel: { flex: 1, minWidth: 0 },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.stackGap,
    minHeight: controlHeight.rowWithMeta,
    paddingVertical: spacing.stackGap,
    paddingHorizontal: spacing.md,
  },
  tile: { width: TILE, height: TILE, borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center' },
  entryMain: { flex: 1, minWidth: 0 },
  entryMeta: { marginTop: 2 },
  amount: { flexShrink: 0, textAlign: 'right' },
  pressed: { opacity: 0.6 },
});

export { styles as recentDaysStyles };
