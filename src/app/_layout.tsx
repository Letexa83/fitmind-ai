import { ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { PaperProvider } from 'react-native-paper';

import { navigationTheme } from '@/theme/navigation-theme';
import { palette } from '@/theme/palette';
import { paperTheme } from '@/theme/paper-theme';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Повторный вызов во время быстрой перезагрузки можно пропустить.
});

void SystemUI.setBackgroundColorAsync(palette.background);

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {
      // Экран загрузки уже скрыт.
    });
  }, []);

  return (
    <PaperProvider theme={paperTheme}>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: palette.background },
            headerShadowVisible: false,
            headerStyle: { backgroundColor: palette.card },
            headerTintColor: palette.text,
            headerTitleStyle: { color: palette.text },
          }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="settings" options={{ title: 'Настройки' }} />
        </Stack>
      </ThemeProvider>
    </PaperProvider>
  );
}
