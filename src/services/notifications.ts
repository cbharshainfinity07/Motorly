import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const channelId = 'maintenance';
const odometerReminderId = 'motorly-weekly-odometer';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false
  })
});

export async function requestNotificationPermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: 'Maintenance reminders',
      importance: Notifications.AndroidImportance.DEFAULT
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  const next = await Notifications.requestPermissionsAsync();
  return next.status === 'granted';
}

export async function scheduleDateReminder(title: string, isoDate: string, ask = true) {
  const date = new Date(isoDate);
  date.setHours(9, 0, 0, 0);
  if (date.getTime() <= Date.now()) return null;
  const allowed = ask ? await requestNotificationPermission() : (await Notifications.getPermissionsAsync()).granted;
  if (!allowed) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title: 'Maintenance reminder', body: title },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId }
  });
}

export async function notifyMileage(title: string) {
  if (!(await Notifications.getPermissionsAsync()).granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Mileage reminder', body: title },
    trigger: Platform.OS === 'android' ? { channelId } : null
  });
  return true;
}

export async function cancelReminder(id: string | null) {
  if (id) await Notifications.cancelScheduledNotificationAsync(id);
}

export async function hasWeeklyOdometerReminder() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.some(request => request.identifier === odometerReminderId);
}

export async function setWeeklyOdometerReminder(enabled: boolean) {
  if (!enabled) {
    await cancelReminder(odometerReminderId);
    return;
  }
  if (!(await requestNotificationPermission())) {
    throw new Error('Allow Motorly notifications in your phone settings to turn on this reminder.');
  }
  if (await hasWeeklyOdometerReminder()) return;
  await Notifications.scheduleNotificationAsync({
    identifier: odometerReminderId,
    content: {
      title: 'Time to update your mileage',
      body: 'Open Motorly and update the odometer for any car you’ve driven.'
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: 1,
      hour: 18,
      minute: 0,
      channelId
    }
  });
}
