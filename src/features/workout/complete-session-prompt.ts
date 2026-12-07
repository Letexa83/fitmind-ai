import { Alert } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';

import { completeWorkoutSession } from '@/features/workout/complete-session';
import { discardWorkoutSession } from '@/features/workout/discard-session';
import { buildSessionCompletionSummary } from '@/features/workout/session-completion-summary';
import { errorMessage } from '@/utils/error-message';

function completionAlertMessage(summary: {
  confirmedResults: number;
  completedItems: number;
  remainingItems: number;
  canCompleteFully: boolean;
  canCompletePartially: boolean;
}): string {
  const lines = [
    `Подтверждено результатов: ${summary.confirmedResults}.`,
    `Упражнений выполнено: ${summary.completedItems}.`,
  ];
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
