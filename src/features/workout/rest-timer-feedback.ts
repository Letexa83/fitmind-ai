import { AppState } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';

import type { AppSettings } from '@/domain/settings/schemas';

let lastCompletionSignalAt = 0;
let scheduledNotificationId: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function cancelRestTimerNotification(): Promise<void> {
  if (!scheduledNotificationId) {
    return;
  }
  try {
    await Notifications.cancelScheduledNotificationAsync(scheduledNotificationId);
  } catch {
    // Expo Go / разрешения — не блокируем тренировку.
  }
  scheduledNotificationId = null;
}

/** Планирует локальное уведомление после успешного сохранения таймера. */
export async function scheduleRestTimerNotification(input: {
  endsAtIso: string;
  settings: AppSettings;
}): Promise<void> {
  await cancelRestTimerNotification();
  if (!input.settings.soundEnabled && !input.settings.vibrationEnabled) {
    return;
  }

  try {
    const endsAt = Date.parse(input.endsAtIso);
    const seconds = Math.max(1, Math.ceil((endsAt - Date.now()) / 1000));
    if (!Number.isFinite(seconds) || seconds <= 0) {
      return;
    }

    const { status } = await Notifications.getPermissionsAsync();
    let finalStatus = status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }
    if (finalStatus !== 'granted') {
      return;
    }

    scheduledNotificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Отдых завершён',
        body: 'Можно переходить к следующему подходу.',
        sound: input.settings.soundEnabled,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        repeats: false,
      },
    });
  } catch {
    scheduledNotificationId = null;
  }
}

/** Сигнал окончания: один раз, не при каждом возврате в приложение. */
export async function signalRestTimerCompleted(settings: AppSettings): Promise<void> {
  const now = Date.now();
  if (now - lastCompletionSignalAt < 4000) {
    return;
  }
  lastCompletionSignalAt = now;
  await cancelRestTimerNotification();

  if (settings.vibrationEnabled) {
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // ignore
    }
  }

  // Звук через системное уведомление уже мог прозвучать в фоне.
  // В foreground — короткая вибрация достаточна в Expo Go без отдельного аудиофайла.
  if (settings.soundEnabled && AppState.currentState === 'active') {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      // ignore
    }
  }
}
