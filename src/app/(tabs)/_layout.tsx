import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Redirect, Tabs } from 'expo-router';
import { type ComponentProps } from 'react';
import { Text, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useAppStore } from '@/stores/app-store';

type TabIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const TAB_BAR_CONTENT_HEIGHT = 52;

function TabIcon({
  color,
  name,
  size,
  fallbackColor,
}: {
  color: ColorValue;
  name: TabIconName;
  size: number;
  fallbackColor: string;
}) {
  const iconColor = typeof color === 'string' ? color : fallbackColor;
  return <MaterialCommunityIcons color={iconColor} name={name} size={size} />;
}

export default function TabsLayout() {
  const isReady = useAppStore((state) => state.isReady);
  const hasProfile = useAppStore((state) => state.hasProfile);
  const { palette } = useResolvedTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 8);

  if (isReady && !hasProfile) {
    return <Redirect href="/onboarding" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          backgroundColor: palette.background,
          borderTopColor: palette.border,
          height: TAB_BAR_CONTENT_HEIGHT + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 4,
        },
        tabBarItemStyle: {
          paddingVertical: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          marginBottom: 2,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Сегодня',
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              color={color}
              fallbackColor={palette.textMuted}
              name="calendar-today"
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="program"
        options={{
          title: 'План',
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              color={color}
              fallbackColor={palette.textMuted}
              name="clipboard-text-outline"
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Календарь',
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              color={color}
              fallbackColor={palette.textMuted}
              name="calendar-month-outline"
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Прогресс',
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              color={color}
              fallbackColor={palette.textMuted}
              name="chart-line"
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="coach"
        options={{
          title: 'ИИ-тренер',
          tabBarLabel: ({ color }) => (
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              numberOfLines={1}
              style={{ color, fontSize: 11, textAlign: 'center' }}>
              ИИ-тренер
            </Text>
          ),
          tabBarIcon: ({ color, size }) => (
            <TabIcon
              color={color}
              fallbackColor={palette.textMuted}
              name="robot-outline"
              size={size}
            />
          ),
        }}
      />
      {/* Справочник перенесён в Настройки — маршрут скрыт из нижней навигации. */}
      <Tabs.Screen
        name="exercises"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
