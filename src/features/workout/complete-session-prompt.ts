import { Alert } from 'react-native';
import { router } from 'expo-router';
import type { SQLiteDatabase } from 'expo-sqlite';

import { completeWorkoutSession } from '@/features/workout/complete-session';
import { discardWorkoutSession } from '@/features/workout/discard-session';
import { buildSessionCompletionSummary } from '@/features/workout/session-completion-summary';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

function completionAlertMessage(summary: {
  confirmedResults: number;
  completedItems: number;
  remainingItems: number;
  canCompleteFully: boolean;
  canCompletePartially: boolean;
  confirmedStrengthSets: number;
  swimDistanceMeters: number | null;
  swimDurationSeconds: number | null;
  bikeDistanceMeters: number | null;
  bikeDurationSeconds: number | null;
  treadmillDistanceMeters: number | null;
  treadmillDurationSeconds: number | null;
}): string {
  const lines = [
    `Подтверждено результатов: ${summary.confirmedResults}.`,
    `Упражнений выполнено: ${summary.completedItems}.`,
  ];
  if (summary.confirmedStrengthSets > 0) {
    lines.push(`Силовые подходы: ${summary.confirmedStrengthSets}.`);
  }
  if (summary.swimDistanceMeters != null || summary.swimDurationSeconds != null) {
    const swim: string[] = [];
    if (summary.swimDistanceMeters != null) {
      swim.push(`${Math.round(summary.swimDistanceMeters)} м`);
    }
    if (summary.swimDurationSeconds != null) {
      swim.push(`${Math.round(summary.swimDurationSeconds / 60)} мин`);
    }
    lines.push(`Плавание: ${swim.join(' · ')}.`);
  }
  if (summary.bikeDistanceMeters != null || summary.bikeDurationSeconds != null) {
    const bike: string[] = [];
    if (summary.bikeDistanceMeters != null) {
      bike.push(`${Math.round((summary.bikeDistanceMeters / 1000) * 10) / 10} км`);
    }
    if (summary.bikeDurationSeconds != null) {
      bike.push(`${Math.round(summary.bikeDurationSeconds / 60)} мин`);
    }
    lines.push(`Велотренажёр: ${bike.join(' · ')}.`);
  }
  if (summary.treadmillDistanceMeters != null || summary.treadmillDurationSeconds != null) {
    const treadmill: string[] = [];
    if (summary.treadmillDistanceMeters != null) {
      treadmill.push(`${Math.round((summary.treadmillDistanceMeters / 1000) * 10) / 10} км`);
    }
    if (summary.treadmillDurationSeconds != null) {
      treadmill.push(`${Math.round(summary.treadmillDurationSeconds / 60)} мин`);
    }
    lines.push(`Беговая дорожка: ${treadmill.join(' · ')}.`);
  }
  if (summary.remainingItems > 0) {
    lines.push(`Осталось элементов: ${summary.remainingItems}.`);
  }
  if (summary.canCompletePartially && !summary.canCompleteFully) {
    lines.push('Полное завершение недоступно — остались незавершённые плановые упражнения.');
  }
  return lines.join('\n');
}

/**
 * Диалог завершения сессии (те же варианты, что на экране тренировки).
 */
export async function promptCompleteWorkoutSession(
  db: SQLiteDatabase,
  input: {
    sessionId: string;
    onAfterComplete: () => void | Promise<void>;
    onDiscard?: () => void | Promise<void>;
    onAddExercise?: () => void;
  },
): Promise<void> {
  try {
    const summary = await buildSessionCompletionSummary(db, input.sessionId);
    if (summary.isEmpty) {
      Alert.alert(
        'Завершение недоступно',
        'Нет сохранённых результатов. Добавьте упражнение и подтвердите подход либо аннулируйте запуск.',
        [
          ...(input.onAddExercise
            ? [{ text: 'Добавить упражнение', onPress: input.onAddExercise }]
            : []),
          {
            text: 'Аннулировать',
            style: 'destructive' as const,
            onPress: () => {
              void (async () => {
                try {
                  await discardWorkoutSession(db, input.sessionId);
                  await input.onDiscard?.();
                } catch (error) {
                  Alert.alert('Ошибка', errorMessage(error));
                }
              })();
            },
          },
          { text: 'Отмена', style: 'cancel' },
        ],
      );
      return;
    }

    const buttons: {
      text: string;
      style?: 'cancel' | 'destructive' | 'default';
      onPress?: () => void;
    }[] = [{ text: 'Продолжить', style: 'cancel' }];

    if (summary.canCompleteFully) {
      buttons.push({
        text: 'Завершить полностью',
        onPress: () => {
          void (async () => {
            try {
              await completeWorkoutSession(db, { sessionId: input.sessionId });
              await input.onAfterComplete();
              router.replace(appHref(`/workout/summary/${input.sessionId}`));
            } catch (error) {
              Alert.alert('Ошибка', errorMessage(error));
            }
          })();
        },
      });
    }
    if (summary.canCompletePartially) {
      buttons.push({
        text: 'Завершить частично',
        onPress: () => {
          void (async () => {
            try {
              await completeWorkoutSession(db, {
                sessionId: input.sessionId,
                forcePartial: true,
              });
              await input.onAfterComplete();
              router.replace(appHref(`/workout/summary/${input.sessionId}`));
            } catch (error) {
              Alert.alert('Ошибка', errorMessage(error));
            }
          })();
        },
      });
    }

    Alert.alert('Завершить тренировку?', completionAlertMessage(summary), buttons);
  } catch (error) {
    Alert.alert('Ошибка', errorMessage(error));
  }
}
