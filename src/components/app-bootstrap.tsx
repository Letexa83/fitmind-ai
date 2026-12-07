import { ReactNode, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';
import * as SplashScreen from 'expo-splash-screen';

import {
  getUserProfile,
  ProfileCorruptError,
} from '@/database/repositories/profile-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import { deleteProfileData } from '@/features/profile/delete-profile';
import { runScheduleMaintenance } from '@/features/schedule/maintain-schedule';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { flushPendingPhotoDeletes } from '@/services/media/photo-service';
import { useAppStore } from '@/stores/app-store';
import { useOnboardingStore } from '@/stores/onboarding-store';

type AppBootstrapProps = {
  children: ReactNode;
};

type BootstrapError = {
  kind: 'corrupt_profile' | 'generic';
  message: string;
};

export function AppBootstrap({ children }: AppBootstrapProps) {
  const db = useSQLiteContext();
  const setBootstrap = useAppStore((state) => state.setBootstrap);
  const isReady = useAppStore((state) => state.isReady);
  const resetDraft = useOnboardingStore((state) => state.resetDraft);
  const { palette } = useResolvedTheme();
  const [error, setError] = useState<BootstrapError | null>(null);
  const [recovering, setRecovering] = useState(false);

  const loadBootstrap = useCallback(async () => {
    setError(null);
    try {
      const settings = await getAppSettings(db);
      let profile = null;
      try {
        profile = await getUserProfile(db);
      } catch (profileError) {
        if (profileError instanceof ProfileCorruptError) {
          // Не помечаем приложение готовым: покажем экран восстановления без входа во вкладки.
          setError({
            kind: 'corrupt_profile',
            message: profileError.message,
          });
          useAppStore.setState({ settings });
          return;
        }
        throw profileError;
      }

      try {
        await runScheduleMaintenance(db);
      } catch {
        // Ошибка календаря не блокирует профиль и настройки.
      }
      try {
        await flushPendingPhotoDeletes(db);
      } catch {
        // Очистка orphan-файлов не блокирует запуск.
      }
      setBootstrap({ profile, settings });
    } catch (bootstrapError) {
      const message =
        bootstrapError instanceof Error
          ? bootstrapError.message
          : 'Не удалось открыть локальную базу данных.';
      setError({ kind: 'generic', message });
    } finally {
      await SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [db, setBootstrap]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      if (cancelled) {
        return;
      }
      await loadBootstrap();
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [loadBootstrap]);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void runScheduleMaintenance(db).catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, [db, isReady]);

  async function handleResetCorruptProfile() {
    setRecovering(true);
    try {
      await deleteProfileData(db);
      resetDraft();
      const settings = await getAppSettings(db);
      setBootstrap({ profile: null, settings });
      setError(null);
    } catch (resetError) {
      const message =
        resetError instanceof Error
          ? resetError.message
          : 'Не удалось удалить повреждённый профиль.';
      setError({ kind: 'corrupt_profile', message });
    } finally {
      setRecovering(false);
    }
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <Text variant="titleMedium" style={{ color: palette.error }}>
          {error.kind === 'corrupt_profile' ? 'Профиль повреждён' : 'Ошибка запуска'}
        </Text>
        <Text variant="bodyMedium" style={{ color: palette.textMuted, textAlign: 'center' }}>
          {error.message}
        </Text>
        {error.kind === 'corrupt_profile' ? (
          <>
            <Text variant="bodySmall" style={{ color: palette.textMuted, textAlign: 'center' }}>
              Можно удалить повреждённые данные профиля и пройти мастер настройки заново.
              Настройки темы сохранятся.
            </Text>
            <Button
              mode="contained"
              buttonColor={palette.error}
              textColor={palette.onPrimary}
              loading={recovering}
              disabled={recovering}
              onPress={() => {
                void handleResetCorruptProfile();
              }}
              contentStyle={styles.buttonContent}>
              Удалить профиль и начать заново
            </Button>
          </>
        ) : (
          <Button
            mode="contained"
            loading={recovering}
            disabled={recovering}
            onPress={() => {
              void loadBootstrap();
            }}
            contentStyle={styles.buttonContent}>
            Повторить
          </Button>
        )}
      </View>
    );
  }

  if (!isReady) {
    return (
      <View style={[styles.center, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.primary} size="large" />
        <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
          Подготовка локальных данных…
        </Text>
      </View>
    );
  }

  return children;
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    flex: 1,
    gap: 12,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  buttonContent: {
    minHeight: 48,
  },
});
