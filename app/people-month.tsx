import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTodayKey } from '../src/components/home/useTodayKey';
import { parseMonthOffset, peopleMonthRoute } from '../src/components/people/monthView';
import { PeopleMonthView } from '../src/components/people/PeopleMonthView';
import { PersonMonthView } from '../src/components/people/PersonMonthView';
import { PeopleSkeleton, PersonSkeleton } from '../src/components/skeleton/ScreenSkeletons';
import { AppText, MonthSwitcher, ScreenHeader } from '../src/components/ui';
import { useLanguage, useT } from '../src/i18n';
import { haptics } from '../src/lib/haptics';
import { monthKeyForOffset } from '../src/lib/incomeForm';
import { monthYearLabel } from '../src/lib/monthFilter';
import { safePush } from '../src/lib/navGuard';
import { usePersonBalance } from '../src/lib/peopleBalances';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { borderWidth, minTouchTarget, radius, spacing, useTheme } from '../src/theme';

export default function PeopleMonthScreen() {
  const { personId, month } = useLocalSearchParams<{ personId?: string; month?: string }>();
  const t = useT();
  const language = useLanguage();
  useSettingsStore((s) => s.currencyCode);
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const todayKey = useTodayKey();
  const hydrated = usePeopleStore((s) => s.hydrated);
  const people = usePeopleStore((s) => s.people);
  const person = usePersonBalance(personId)?.person;
  const [offset, setOffset] = useState(() => parseMonthOffset(month));
  const monthKey = monthKeyForOffset(offset);

  function shiftMonth(by: number) {
    haptics.select();
    setOffset((o) => Math.max(0, o + by));
  }

  function renderContent() {
    if (personId && !person) {
      return hydrated ? (
        <AppText variant="caption" tone="secondary" align="center" style={styles.missing}>
          {t('people.detail.missing')}
        </AppText>
      ) : (
        <PersonSkeleton />
      );
    }
    if (!hydrated) return <PeopleSkeleton />;
    return (
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <MonthSwitcher
          compact
          style={styles.switcher}
          label={monthYearLabel(offset, language)}
          onPrev={() => shiftMonth(1)}
          onNext={() => shiftMonth(-1)}
          nextDisabled={offset === 0}
        />
        {person ? (
          <PersonMonthView
            person={person}
            monthKey={monthKey}
            offset={offset}
            todayKey={todayKey}
          />
        ) : (
          <PeopleMonthView
            people={people}
            monthKey={monthKey}
            offset={offset}
            onOpenPerson={(id) => safePush(peopleMonthRoute({ personId: id, offset }))}
          />
        )}
      </ScrollView>
    );
  }

  const title = person
    ? t('people.month.titleFor', { name: person.name })
    : personId
      ? undefined
      : t('people.month.title');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScreenHeader title={title} backLabel={t('people.detail.back')} />
      {renderContent()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: spacing.sm },
  missing: { marginTop: spacing.xl, paddingHorizontal: spacing.screen },
  switcher: {
    alignSelf: 'center',
    marginBottom: spacing.stackGap,
    borderRadius: radius.pill,
    borderWidth: borderWidth.strong,
    minHeight: minTouchTarget,
  },
});
