import { ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { PaperProvider } from 'react-native-paper';

import { AppBootstrap } from '@/components/app-bootstrap';
import { migrateDatabase } from '@/database/migrate';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { createNavigationTheme } from '@/theme/create-navigation-theme';
import { createPaperTheme } from '@/theme/create-paper-theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Повторный вызов во время быстрой перезагрузки можно пропустить.
});

function RootNavigator() {
  const { isDark, palette } = useResolvedTheme();
  const paperTheme = createPaperTheme(palette, isDark);
  const navigationTheme = createNavigationTheme(palette, isDark);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.background);
  }, [palette.background]);

  return (
    <PaperProvider theme={paperTheme}>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: palette.background },
            headerShadowVisible: false,
            headerStyle: { backgroundColor: palette.card },
            headerTintColor: palette.text,
            headerTitleStyle: { color: palette.text },
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Настройки' }} />
          <Stack.Screen name="settings/prepare-test-db" options={{ title: 'Загрузить каталог' }} />
          <Stack.Screen name="profile-edit" options={{ title: 'Профиль' }} />
          <Stack.Screen name="directories/exercises" options={{ title: 'База упражнений' }} />
          <Stack.Screen name="directories/equipment" options={{ title: 'Тренажёры' }} />

          <Stack.Screen
            name="directories/reasons"
            options={{ title: 'Причины отмен и переносов' }}
          />
          <Stack.Screen name="exercises/new" options={{ title: 'Новое упражнение' }} />
          <Stack.Screen name="exercises/pick" options={{ title: 'Подбор упражнений' }} />
          <Stack.Screen name="exercises/[id]/index" options={{ title: 'Упражнение' }} />
          <Stack.Screen name="exercises/[id]/edit" options={{ title: 'Изменение упражнения' }} />
          <Stack.Screen name="equipment/new" options={{ title: 'Новый тренажёр' }} />
          <Stack.Screen name="equipment/[id]" options={{ title: 'Тренажёр' }} />
          <Stack.Screen name="programs/[id]" options={{ title: 'Программа' }} />
          <Stack.Screen name="schedule/[id]" options={{ title: 'Тренировка' }} />
          <Stack.Screen name="workout/[sessionId]" options={{ title: 'Тренировка' }} />
          <Stack.Screen name="workout/add-exercise" options={{ title: 'Добавить упражнение' }} />
          <Stack.Screen name="workout/summary/[sessionId]" options={{ title: 'Итоги тренировки' }} />
          <Stack.Screen name="workout/readiness/[sessionId]" options={{ title: 'Оценка' }} />
          <Stack.Screen name="workout/manual" options={{ title: 'Задним числом' }} />
        </Stack>
      </ThemeProvider>
    </PaperProvider>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="fitmind.db" onInit={migrateDatabase}>
      <AppBootstrap>
        <RootNavigator />
      </AppBootstrap>
    </SQLiteProvider>
  );
}
