import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { NotoNastaliqUrdu_400Regular } from '@expo-google-fonts/noto-nastaliq-urdu/400Regular';
import { NotoNastaliqUrdu_600SemiBold } from '@expo-google-fonts/noto-nastaliq-urdu/600SemiBold';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { AnimatedSplash } from '../src/components/AnimatedSplash';
import { ConfirmDialog } from '../src/components/ConfirmDialog';
import { stackAnimation } from '../src/components/motion/tokens';
import { useEntryRequestContinuation } from '../src/components/people/useEntryRequestContinuation';
import { Snackbar } from '../src/components/ui/Snackbar';
import { getDatabaseSetupError } from '../src/db';
import { removeDemoData } from '../src/db/seed';
import { applyGlobalFont } from '../src/lib/applyGlobalFont';
import { parseAuthTokensFromUrl } from '../src/lib/authDeepLink';
import {
  isMonthlyReportResponse,
  MONTHLY_REPORT_ROUTE,
  refreshMonthlyReminder,
  showNotificationsInForeground,
} from '../src/lib/monthlyReminder';
import { hydrateFinance, watchFinanceSync } from '../src/store/financeHydration';
import { useAppFlowStore } from '../src/store/useAppFlowStore';
import { useDialogStore } from '../src/store/useDialogStore';
import { useExpensesStore } from '../src/store/useExpensesStore';
import { useLogSheetsStore } from '../src/store/useLogSheetsStore';
import { usePeopleStore } from '../src/store/usePeopleStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { useResolvedTheme, useTheme } from '../src/theme';

SplashScreen.preventAutoHideAsync();
showNotificationsInForeground();

let routerReady = false;
let pendingRecoveryRoute = false;

function openResetPassword() {
  if (routerReady) router.replace('/reset-password');
  else pendingRecoveryRoute = true;
}

function handleAuthDeepLink(url: string) {
  const tokens = parseAuthTokensFromUrl(url);
  if (!tokens || tokens.type !== 'recovery') return;
  useAppFlowStore
    .getState()
    .beginPasswordRecovery(tokens.accessToken, tokens.refreshToken)
    .then(({ error }) => {
      if (!error) openResetPassword();
    })
    .catch((error) => console.error('[auth] password recovery link failed', error));
}

export default function RootLayout() {
  const isSignedIn = useAppFlowStore((s) => s.isSignedIn);
  const passwordRecovery = useAppFlowStore((s) => s.passwordRecovery);
  const authReady = useAppFlowStore((s) => s.authReady);
  const [authTimedOut, setAuthTimedOut] = useState(false);
  const [appFlowReady, setAppFlowReady] = useState(useAppFlowStore.persist.hasHydrated());
  const colors = useTheme();
  const resolvedTheme = useResolvedTheme();
  const reduceMotion = useReducedMotion();
  const push = stackAnimation('slide_from_right', reduceMotion);
  const fade = stackAnimation('fade', reduceMotion);
  const rise = stackAnimation('slide_from_bottom', reduceMotion);
  const hydrateExpenses = useExpensesStore((s) => s.hydrate);
  const hydratePeople = usePeopleStore((s) => s.hydrate);
  const hydrateLogSheets = useLogSheetsStore((s) => s.hydrate);
  const [dbReady, setDbReady] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const finishIntro = useCallback(() => setIntroDone(true), []);
  const [settingsReady, setSettingsReady] = useState(useSettingsStore.persist.hasHydrated());
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    NotoNastaliqUrdu_400Regular,
    NotoNastaliqUrdu_600SemiBold,
  });

  useEffect(() => {
    removeDemoData()
      .catch(() => {})
      .then(() => Promise.all([hydrateExpenses(), hydratePeople(), hydrateLogSheets(), hydrateFinance()]))
      .catch((error) => console.error('[startup] database hydrate failed', error))
      .finally(() => {
        setDbReady(true);
        const error = getDatabaseSetupError();
        if (error) {
          setTimeout(() => {
            useDialogStore.getState().show({
              title: "Couldn't open your data",
              message: `TabKeep couldn't open its database, so nothing can be saved right now. Please send this to support:

${error.message}`,
              confirmText: 'OK',
              onConfirm: () => {},
            });
          }, 500);
        }
      });
  }, [hydrateExpenses, hydratePeople, hydrateLogSheets]);

  useEffect(() => watchFinanceSync(), []);

  useEffect(() => {
    const fallback = setTimeout(() => setSettingsReady(true), 3000);
    const unsubscribe = useSettingsStore.persist.onFinishHydration(() => setSettingsReady(true));
    return () => {
      clearTimeout(fallback);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const fallback = setTimeout(() => {
      setAppFlowReady(true);
      setAuthTimedOut(true);
    }, 5000);
    const unsubscribe = useAppFlowStore.persist.onFinishHydration(() => setAppFlowReady(true));
    return () => {
      clearTimeout(fallback);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    Linking.getInitialURL()
      .then((url) => {
        if (url) handleAuthDeepLink(url);
      })
      .catch((error) => console.error('[auth] reading initial link failed', error));
    const subscription = Linking.addEventListener('url', ({ url }) => handleAuthDeepLink(url));
    return () => subscription.remove();
  }, []);

  const ready =
    fontsLoaded && dbReady && settingsReady && appFlowReady && (authReady || authTimedOut);

  useEffect(() => {
    if (ready) {
      applyGlobalFont();
      SplashScreen.hideAsync();
      routerReady = true;
      if (pendingRecoveryRoute) {
        pendingRecoveryRoute = false;
        setTimeout(() => router.replace('/reset-password'), 0);
      }
    }
  }, [ready]);

  useEntryRequestContinuation(ready, isSignedIn && !passwordRecovery);

  const notificationResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !isSignedIn || passwordRecovery) return;
    if (!isMonthlyReportResponse(notificationResponse)) return;
    Notifications.clearLastNotificationResponse();
    setTimeout(() => router.push(MONTHLY_REPORT_ROUTE), 0);
  }, [ready, isSignedIn, passwordRecovery, notificationResponse]);

  useEffect(() => {
    if (!settingsReady) return;
    refreshMonthlyReminder().catch((error) => console.warn('[reminder] refresh failed', error));
  }, [settingsReady]);

  if (!ready) {
    return null;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={{ flex: 1, backgroundColor: colors.bgPrimary }}>
      <StatusBar style={resolvedTheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: push,
          contentStyle: { backgroundColor: colors.bgPrimary },
        }}
      >
        <Stack.Protected guard={!isSignedIn || passwordRecovery}>
          <Stack.Screen name="(auth)" options={{ animation: fade }} />
        </Stack.Protected>
        <Stack.Protected guard={isSignedIn && !passwordRecovery}>
          <Stack.Screen name="(tabs)" options={{ animation: fade }} />
          <Stack.Screen name="history" />
          <Stack.Screen name="report-detail" />
          <Stack.Screen name="export-report" />
          <Stack.Screen name="expense-list" />
          <Stack.Screen name="daily-average" />
          <Stack.Screen name="bin" />
          <Stack.Screen name="currency" />
          <Stack.Screen name="theme" />
          <Stack.Screen name="language" />
          <Stack.Screen name="calculator" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="about" />
          <Stack.Screen name="backup" />
          <Stack.Screen name="expense/[id]" />
          <Stack.Screen name="income-list" />
          <Stack.Screen name="income/[id]" />
          <Stack.Screen name="person/[id]" />
          <Stack.Screen name="entry-request" />
          <Stack.Screen name="people-month" />
          <Stack.Screen name="goals" />
          <Stack.Screen name="goal/[id]" />
          <Stack.Screen name="accounts" />
          <Stack.Screen name="account/[id]" />
          <Stack.Screen
            name="scan-receipt"
            options={{ presentation: 'fullScreenModal', animation: rise }}
          />
          <Stack.Screen name="receipt-review" />
          <Stack.Screen name="log-sheets" />
          <Stack.Screen name="log-sheet/[id]" />
          <Stack.Screen name="log-sheet-review" />
          <Stack.Screen name="log-sheet-columns" />
          <Stack.Screen name="log-sheet-batch" />
          <Stack.Screen name="log-sheet-merge" />
          <Stack.Screen
            name="scan-log-sheet-batch"
            options={{ presentation: 'fullScreenModal', animation: rise }}
          />
          <Stack.Screen
            name="scan-log-sheet"
            options={{ presentation: 'fullScreenModal', animation: rise }}
          />
          <Stack.Screen
            name="add-expense"
            options={{
              presentation: 'modal',
              animation: rise,
              contentStyle: { backgroundColor: colors.bgPrimary },
            }}
          />
          <Stack.Screen
            name="add-income"
            options={{
              presentation: 'modal',
              animation: rise,
              contentStyle: { backgroundColor: colors.bgPrimary },
            }}
          />
          <Stack.Screen
            name="add-goal"
            options={{
              presentation: 'modal',
              animation: rise,
              contentStyle: { backgroundColor: colors.bgPrimary },
            }}
          />
          <Stack.Screen
            name="add-account"
            options={{
              presentation: 'modal',
              animation: rise,
              contentStyle: { backgroundColor: colors.bgPrimary },
            }}
          />
          <Stack.Screen
            name="transfer"
            options={{
              presentation: 'modal',
              animation: rise,
              contentStyle: { backgroundColor: colors.bgPrimary },
            }}
          />
          <Stack.Screen
            name="add-person"
            options={{
              presentation: 'modal',
              animation: rise,
              contentStyle: { backgroundColor: colors.bgPrimary },
            }}
          />
          <Stack.Screen
            name="add-transaction"
            options={{
              presentation: 'modal',
              animation: rise,
              contentStyle: { backgroundColor: colors.bgPrimary },
            }}
          />
        </Stack.Protected>
      </Stack>
      <Snackbar />
      <ConfirmDialog />
      {!introDone && <AnimatedSplash onDone={finishIntro} />}
    </SafeAreaProvider>
  );
}
