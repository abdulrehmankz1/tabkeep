import * as Notifications from 'expo-notifications';
import { t } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';

const ID = 'monthly-report';
const CHANNEL_ID = 'monthly-report';
const REMINDER_HOUR = 10;

export const MONTHLY_REPORT_ROUTE = '/export-report?preset=lastMonth';

async function schedule(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: t('export.reminder.notifTitle'),
      body: t('export.reminder.notifBody'),
      data: { type: ID },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
      channelId: CHANNEL_ID,
      day: 1,
      hour: REMINDER_HOUR,
      minute: 0,
    },
  });
}

export async function enableMonthlyReminder(): Promise<boolean> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: t('export.reminder.title'),
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  let { granted } = await Notifications.getPermissionsAsync();
  if (!granted) ({ granted } = await Notifications.requestPermissionsAsync());
  if (granted) await schedule();
  useSettingsStore.getState().setMonthlyReminder(granted);
  return granted;
}

export async function disableMonthlyReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(ID);
  useSettingsStore.getState().setMonthlyReminder(false);
}

export async function refreshMonthlyReminder(): Promise<void> {
  if (!useSettingsStore.getState().monthlyReminder) return;
  if ((await Notifications.getPermissionsAsync()).granted) await schedule();
}

export function isMonthlyReportResponse(
  response: Notifications.NotificationResponse | null | undefined,
): boolean {
  return response?.notification.request.content.data?.type === ID;
}

export function showNotificationsInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}
