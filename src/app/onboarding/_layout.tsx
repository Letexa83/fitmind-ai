import { Stack } from 'expo-router';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export default function OnboardingLayout() {
  const { palette } = useResolvedTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.background },
        animation: 'slide_from_right',
      }}
    />
  );
}
