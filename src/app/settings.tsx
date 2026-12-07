import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  Button,
  Divider,
  List,
  SegmentedButtons,
  Switch,
  Text,
  TextInput,
} from 'react-native-paper';

import type { ThemeMode, WeekStartsOn } from '@/domain/settings/schemas';
import {
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  SEX_OPTIONS,
} from '@/domain/profile/constants';
import { deleteProfileData } from '@/features/profile/delete-profile';
import {
  createPersistSettingsQueue,
  type SettingsPatch,
} from '@/features/settings/persist-settings';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';
import { useOnboardingStore } from '@/stores/onboarding-store';
import { formatWeightKg } from '@/utils/number-input';
import { appHref } from '@/utils/route-params';

function labelOf<T extends { id: string; label: string }>(
  options: readonly T[],
  id: string,
): string {
  return options.find((item) => item.id === id)?.label ?? id;
}

function parseRestSeconds(value: string): number | null {
  const seconds = Number(value.replace(/\D/g, ''));
  if (!Number.isFinite(seconds) || seconds < 15 || seconds > 600) {
    return null;
  }
  return seconds;
}

type Feedback = {
  kind: 'success' | 'error';
  text: string;
};

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const profile = useAppStore((state) => state.profile);
  const settings = useAppStore((state) => state.settings);
  const setProfile = useAppStore((state) => state.setProfile);
  const resetDraft = useOnboardingStore((state) => state.resetDraft);
  const [restText, setRestText] = useState(String(settings.defaultRestSeconds));
  const [warmupRestText, setWarmupRestText] = useState(
    String(settings.defaultWarmupRestSeconds),
  );
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [deletingProfile, setDeletingProfile] = useState(false);

  const restTextRef = useRef(restText);
  const warmupRestTextRef = useRef(warmupRestText);
  const skipFlushOnLeaveRef = useRef(false);
  const [queue] = useState(() =>
    createPersistSettingsQueue({
      db,
      getCurrent: () => useAppStore.getState().settings,
      onSaved: (next) => {
        useAppStore.getState().setSettings(next);
      },
      onError: () => {
        // Сообщение показываем в persistPatch / flushRestSeconds.
      },
    }),
  );

  useEffect(() => {
    restTextRef.current = restText;
  }, [restText]);

  useEffect(() => {
    warmupRestTextRef.current = warmupRestText;
  }, [warmupRestText]);

  useEffect(() => {
    queue.syncFromStore();
  }, [queue, settings]);

  const persistPatch = useCallback(
    async (patch: SettingsPatch, showSuccess = true) => {
      try {
        await queue.enqueue(patch);
        if (showSuccess) {
          setFeedback({ kind: 'success', text: 'Настройки сохранены.' });
        }
      } catch (error) {
        const text =
          error instanceof Error ? error.message : 'Не удалось сохранить настройки.';
        setFeedback({ kind: 'error', text });
      }
    },
    [queue],
  );

  const flushRestSeconds = useCallback(
    async (options?: { revertInvalid?: boolean; showMessage?: boolean }) => {
      const currentSettings = queue.getLatest();
      const seconds = parseRestSeconds(restTextRef.current);
      const warmupSeconds = parseRestSeconds(warmupRestTextRef.current);

      if (seconds === null || warmupSeconds === null) {
        setRestText(String(currentSettings.defaultRestSeconds));
        setWarmupRestText(String(currentSettings.defaultWarmupRestSeconds));
        if (options?.revertInvalid) {
          setFeedback({
            kind: 'error',
            text: 'Отдых должен быть от 15 до 600 секунд. Оставлено прежнее значение.',
          });
        }
        return currentSettings;
      }

      const patch: SettingsPatch = {};
      if (seconds !== currentSettings.defaultRestSeconds) {
        patch.defaultRestSeconds = seconds;
      }
      if (warmupSeconds !== currentSettings.defaultWarmupRestSeconds) {
        patch.defaultWarmupRestSeconds = warmupSeconds;
      }
      setRestText(String(seconds));
      setWarmupRestText(String(warmupSeconds));
      if (Object.keys(patch).length === 0) {
        return currentSettings;
      }

      await persistPatch(patch, options?.showMessage ?? true);
      return queue.getLatest();
    },
    [persistPatch, queue],
  );

  useFocusEffect(
    useCallback(() => {
      return () => {
        if (skipFlushOnLeaveRef.current) {
          return;
        }
        void flushRestSeconds({ showMessage: false });
      };
    }, [flushRestSeconds]),
  );

  function confirmDeleteProfile() {
    Alert.alert(
      'Сбросить профиль?',
      'Будут удалены профиль, записи веса, программы, циклы, календарь и все фактические тренировки. Справочник упражнений и тренажёров будет полностью очищен (без автозагрузки). Каталог можно загрузить отдельно в «Настройки → Загрузить каталог». Настройки приложения (тема, отдых) сохранятся. Затем откроется мастер первоначальной настройки.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            void handleDeleteProfile();
          },
        },
      ],
    );
  }

  async function handleDeleteProfile() {
    setDeletingProfile(true);
    setFeedback(null);
    try {
      skipFlushOnLeaveRef.current = true;
      await deleteProfileData(db);
      resetDraft();
      setProfile(null);
      router.replace('/onboarding');
    } catch (error) {
      skipFlushOnLeaveRef.current = false;
      const text =
        error instanceof Error ? error.message : 'Не удалось удалить профиль.';
      setFeedback({ kind: 'error', text });
    } finally {
      setDeletingProfile(false);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
      <Text variant="titleMedium" style={{ color: palette.text }}>
        Пользователь
      </Text>
      {profile ? (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          {profile.displayName ? (
            <Text variant="titleSmall" style={{ color: palette.text }}>
              {profile.displayName}
            </Text>
          ) : null}
          <Text variant="bodyLarge" style={{ color: palette.text }}>
            {`Возраст: ${profile.age}, рост: ${profile.heightCm} см, вес: ${formatWeightKg(profile.currentWeightKg)} кг`}
          </Text>
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            {`Пол: ${labelOf(SEX_OPTIONS, profile.sex)} · стаж: ${labelOf(EXPERIENCE_OPTIONS, profile.experienceLevel)}`}
          </Text>
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            {`Цели: ${profile.goals.map((goal) => labelOf(GOAL_OPTIONS, goal.id)).join(', ')}`}
          </Text>
          <Button mode="contained-tonal" onPress={() => router.push('/profile-edit')}>
            Изменить профиль
          </Button>
        </View>
      ) : (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Профиль ещё не создан.
        </Text>
      )}

      <Divider />

      <Text variant="titleMedium" style={{ color: palette.text }}>
        Справочники
      </Text>
      <List.Item
        title="База упражнений"
        description="Поиск, избранное, архив и карточки"
        titleStyle={{ color: palette.text }}
        descriptionStyle={{ color: palette.textMuted }}
        onPress={() => router.push(appHref('/directories/exercises'))}
        right={(props) => <List.Icon {...props} icon="chevron-right" color={palette.textMuted} />}
      />
      <List.Item
        title="Тренажёры и оборудование"
        description="Карточки тренажёров зала"
        titleStyle={{ color: palette.text }}
        descriptionStyle={{ color: palette.textMuted }}
        onPress={() => router.push(appHref('/directories/equipment'))}
        right={(props) => <List.Icon {...props} icon="chevron-right" color={palette.textMuted} />}
      />
      <List.Item
        title="Причины отмен и переносов"
        description="Системные и пользовательские причины"
        titleStyle={{ color: palette.text }}
        descriptionStyle={{ color: palette.textMuted }}
        onPress={() => router.push(appHref('/directories/reasons'))}
        right={(props) => <List.Icon {...props} icon="chevron-right" color={palette.textMuted} />}
      />
      <List.Item
        title="Загрузить каталог"
        description="Импорт упражнений и тренажёров из встроенного списка"
        titleStyle={{ color: palette.text }}
        descriptionStyle={{ color: palette.textMuted }}
        onPress={() => router.push(appHref('/settings/prepare-test-db'))}
        right={(props) => <List.Icon {...props} icon="chevron-right" color={palette.textMuted} />}
      />

      <Divider />

      <Text variant="titleMedium" style={{ color: palette.text }}>
        Тренировки
      </Text>
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        Настройки удобства проведения. Не являются рекомендациями по нагрузке.
      </Text>
      <Text variant="titleSmall" style={{ color: palette.text }}>
        Опросы самочувствия
      </Text>
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        Субъективные оценки. Не медицинское заключение. Не блокируют старт и завершение.
      </Text>
      <List.Item
        title="Опрос перед тренировкой"
        titleStyle={{ color: palette.text }}
        right={() => (
          <Switch
            value={settings.readinessSurveyPreEnabled}
            onValueChange={(value) => {
              void persistPatch({ readinessSurveyPreEnabled: value });
            }}
          />
        )}
      />
      <List.Item
        title="Опрос после тренировки"
        titleStyle={{ color: palette.text }}
        right={() => (
          <Switch
            value={settings.readinessSurveyPostEnabled}
            onValueChange={(value) => {
              void persistPatch({ readinessSurveyPostEnabled: value });
            }}
          />
        )}
      />
      <Text variant="titleSmall" style={{ color: palette.text }}>
        Таймер отдыха
      </Text>
      <List.Item
        title="Автозапуск после подтверждения подхода"
        titleStyle={{ color: palette.text }}
        right={() => (
          <Switch
            value={settings.autoStartRestTimer}
            onValueChange={(value) => {
              void persistPatch({ autoStartRestTimer: value });
            }}
          />
        )}
      />
      <List.Item
        title="После последнего планового подхода"
        description="Только для ровно последнего планового. Дополнительные подходы всегда получают отдых при включённом автозапуске"
        titleStyle={{ color: palette.text }}
        descriptionStyle={{ color: palette.textMuted }}
        right={() => (
          <Switch
            value={settings.autoStartRestAfterLastPlanned}
            onValueChange={(value) => {
              void persistPatch({ autoStartRestAfterLastPlanned: value });
            }}
          />
        )}
      />
      <TextInput
        mode="outlined"
        label="Отдых после рабочего, сек"
        value={restText}
        keyboardType="number-pad"
        returnKeyType="done"
        blurOnSubmit
        onChangeText={(value) => setRestText(value.replace(/\D/g, ''))}
        onBlur={() => {
          void flushRestSeconds({ revertInvalid: true });
        }}
        onSubmitEditing={() => {
          void flushRestSeconds({ revertInvalid: true });
        }}
        outlineColor={palette.border}
        activeOutlineColor={palette.primary}
        textColor={palette.text}
        style={{ backgroundColor: palette.card }}
      />
      <TextInput
        mode="outlined"
        label="Отдых после разминки, сек"
        value={warmupRestText}
        keyboardType="number-pad"
        returnKeyType="done"
        blurOnSubmit
        onChangeText={(value) => setWarmupRestText(value.replace(/\D/g, ''))}
        onBlur={() => {
          void flushRestSeconds({ revertInvalid: true });
        }}
        onSubmitEditing={() => {
          void flushRestSeconds({ revertInvalid: true });
        }}
        outlineColor={palette.border}
        activeOutlineColor={palette.primary}
        textColor={palette.text}
        style={{ backgroundColor: palette.card }}
      />
      <List.Item
        title="Звуковой сигнал окончания"
        titleStyle={{ color: palette.text }}
        right={() => (
          <Switch
            value={settings.soundEnabled}
            onValueChange={(value) => {
              void persistPatch({ soundEnabled: value });
            }}
          />
        )}
      />
      <List.Item
        title="Вибрация"
        titleStyle={{ color: palette.text }}
        right={() => (
          <Switch
            value={settings.vibrationEnabled}
            onValueChange={(value) => {
              void persistPatch({ vibrationEnabled: value });
            }}
          />
        )}
      />
      <List.Item
        title="Предлагать прошлые результаты"
        titleStyle={{ color: palette.text }}
        right={() => (
          <Switch
            value={settings.suggestPreviousResultsEnabled}
            onValueChange={(value) => {
              void persistPatch({ suggestPreviousResultsEnabled: value });
            }}
          />
        )}
      />
      <List.Item
        title="Не гасить экран на тренировке"
        description="Только пока открыт экран тренировки"
        titleStyle={{ color: palette.text }}
        descriptionStyle={{ color: palette.textMuted }}
        right={() => (
          <Switch
            value={settings.keepAwakeDuringWorkout}
            onValueChange={(value) => {
              void persistPatch({ keepAwakeDuringWorkout: value });
            }}
          />
        )}
      />
      <TextInput
        mode="outlined"
        label="Шаг веса гантелей, кг"
        value={String(settings.defaultDumbbellWeightStepKg)}
        keyboardType="decimal-pad"
        onChangeText={(value) => {
          const normalized = value.replace(',', '.');
          const parsed = Number.parseFloat(normalized);
          if (Number.isFinite(parsed) && parsed > 0 && parsed <= 50) {
            void persistPatch({ defaultDumbbellWeightStepKg: parsed }, false);
          }
        }}
        outlineColor={palette.border}
        activeOutlineColor={palette.primary}
        textColor={palette.text}
        style={{ backgroundColor: palette.card }}
      />

      <Divider />

      <Text variant="titleMedium" style={{ color: palette.text }}>
        Интерфейс и приложение
      </Text>

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Тема
      </Text>
      <SegmentedButtons
        value={settings.themeMode}
        onValueChange={(value) => {
          void persistPatch({ themeMode: value as ThemeMode });
        }}
        buttons={[
          { value: 'dark', label: 'Тёмная' },
          { value: 'light', label: 'Светлая' },
          { value: 'system', label: 'Система' },
        ]}
      />

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Начало недели
      </Text>
      <SegmentedButtons
        value={settings.weekStartsOn}
        onValueChange={(value) => {
          void persistPatch({ weekStartsOn: value as WeekStartsOn });
        }}
        buttons={[
          { value: 'monday', label: 'Понедельник' },
          { value: 'sunday', label: 'Воскресенье' },
        ]}
      />

      <Divider />

      <Text variant="titleMedium" style={{ color: palette.text }}>
        Настройки ИИ
      </Text>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          DeepSeek API появится на этапе ИИ-тренера. Ключ не будет храниться в SQLite.
        </Text>
      </View>

      <Divider />

      <Text variant="titleMedium" style={{ color: palette.text }}>
        Данные и резервное копирование
      </Text>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Экспорт и восстановление ZIP появятся на этапе 7. Сейчас данные хранятся только локально
          в SQLite на этом устройстве.
        </Text>
      </View>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.error }]}>
        <Text variant="titleMedium" style={{ color: palette.text }}>
          Сброс профиля
        </Text>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Удалит профиль, вес, программы, календарь и факт тренировок. Справочник упражнений
          и тренажёров будет полностью очищен. Каталог загрузите отдельно в меню
          «Загрузить каталог». Настройки приложения сохранятся. Мастер настройки откроется снова.
        </Text>
        <Button
          mode="contained"
          buttonColor={palette.error}
          textColor={palette.onPrimary}
          loading={deletingProfile}
          disabled={!profile || deletingProfile}
          onPress={confirmDeleteProfile}
          contentStyle={styles.deleteButtonContent}>
          Удалить профиль
        </Button>
      </View>

      <Divider />

      <Text variant="titleMedium" style={{ color: palette.text }}>
        О приложении
      </Text>
      <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
        FitMind AI · версия 0.3.3. Offline-first дневник тренировок.
      </Text>

      {feedback ? (
        <Text
          variant="bodyMedium"
          style={{ color: feedback.kind === 'error' ? palette.error : palette.success }}>
          {feedback.text}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 14,
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    padding: 16,
  },
  deleteButtonContent: {
    minHeight: 48,
  },
});
