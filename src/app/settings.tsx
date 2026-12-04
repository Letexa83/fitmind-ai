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
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [deletingProfile, setDeletingProfile] = useState(false);

  const restTextRef = useRef(restText);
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

      if (seconds === null) {
        setRestText(String(currentSettings.defaultRestSeconds));
        if (options?.revertInvalid) {
          setFeedback({
            kind: 'error',
            text: 'Отдых должен быть от 15 до 600 секунд. Оставлено прежнее значение.',
          });
        }
        return currentSettings;
      }

      if (seconds === currentSettings.defaultRestSeconds) {
        setRestText(String(seconds));
        return currentSettings;
      }

      await persistPatch({ defaultRestSeconds: seconds }, options?.showMessage ?? true);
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
      'Удалить профиль?',
      'Будут удалены профиль и записи веса. После этого снова откроется мастер первоначальной настройки. Тема и остальные настройки приложения сохранятся.',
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
        Профиль
      </Text>
      {profile ? (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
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
        Оформление и тренировка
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

      <TextInput
        mode="outlined"
        label="Отдых по умолчанию, сек"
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
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        От 15 до 600 секунд. Сохраняется при выходе из настроек.
      </Text>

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
        title="Звуковые уведомления"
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
        title="Не гасить экран на тренировке"
        titleStyle={{ color: palette.text }}
        right={() => (
          <Switch
            value={settings.keepAwakeDuringWorkout}
            onValueChange={(value) => {
              void persistPatch({ keepAwakeDuringWorkout: value });
            }}
          />
        )}
      />

      <Divider />

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text variant="titleMedium" style={{ color: palette.text }}>
          ИИ-тренер
        </Text>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Настройки DeepSeek API появятся на следующем этапе. Ключ не хранится в SQLite.
        </Text>
      </View>

      <Divider />

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.error }]}>
        <Text variant="titleMedium" style={{ color: palette.text }}>
          Сброс профиля
        </Text>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Удалит профиль и записи веса на этом телефоне. Мастер настройки откроется снова.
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
