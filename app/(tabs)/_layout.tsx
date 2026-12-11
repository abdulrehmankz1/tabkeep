import { Tabs } from 'expo-router';
import { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { TAB_FADE_DURATION } from '../../src/components/motion/tokens';
import { ADD_ROUTE, BottomNav } from '../../src/components/ui/BottomNav';
import { useT } from '../../src/i18n';
import { haptics } from '../../src/lib/haptics';
import { safePush } from '../../src/lib/navGuard';
import { useTheme } from '../../src/theme';

const FAB_DEBOUNCE_MS = 400;

export default function TabsLayout() {
  const t = useT();
  const colors = useTheme();
  const lastPress = useRef(0);
  const reduceMotion = useReducedMotion();

  const openAddExpense = useCallback(() => {
    const now = Date.now();
    if (now - lastPress.current < FAB_DEBOUNCE_MS) return;
    lastPress.current = now;
    haptics.tap();
    safePush('/add-expense');
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgPrimary }}>
      <Tabs
        tabBar={(props) => <BottomNav {...props} onAddPress={openAddExpense} />}
        screenListeners={{ tabPress: () => haptics.select() }}
        screenOptions={{
          headerShown: false,
          animation: reduceMotion ? 'none' : 'fade',
          transitionSpec: { animation: 'timing', config: { duration: TAB_FADE_DURATION } },
          sceneStyle: { backgroundColor: colors.bgPrimary },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t('nav.home') }} />
        <Tabs.Screen name="people" options={{ title: t('nav.people') }} />
        <Tabs.Screen
          name={ADD_ROUTE}
          options={{ title: '' }}
          listeners={{ tabPress: (e) => e.preventDefault() }}
        />
        <Tabs.Screen name="reports" options={{ title: t('nav.reports') }} />
        <Tabs.Screen name="account" options={{ title: t('nav.account') }} />
      </Tabs>
    </View>
  );
}
