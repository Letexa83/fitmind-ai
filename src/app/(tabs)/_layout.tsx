import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Tabs } from 'expo-router';
import { type ComponentProps } from 'react';
import { type ColorValue } from 'react-native';

import { palette } from '@/theme/palette';

type TabIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

function TabIcon({
  color,
  name,
  size,
}: {
  color: ColorValue;
  name: TabIconName;
  size: number;
}) {
  const iconColor = typeof color === 'string' ? color : palette.textMuted;
  return <MaterialCommunityIcons color={iconColor} name={name} size={size} />;
}

export default function TabsLayout() {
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
          minHeight: 64,
        },
        tabBarItemStyle: {
          minHeight: 56,
          paddingVertical: 4,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          marginTop: 2,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Сегодня',
          tabBarIcon: ({ color, size }) => (
            <TabIcon color={color} name="calendar-today" size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="program"
        options={{
          title: 'Программа',
          tabBarIcon: ({ color, size }) => (
            <TabIcon color={color} name="clipboard-text-outline" size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="exercises"
        options={{
          title: 'Упражнения',
          tabBarIcon: ({ color, size }) => <TabIcon color={color} name="dumbbell" size={size} />,
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Прогресс',
          tabBarIcon: ({ color, size }) => <TabIcon color={color} name="chart-line" size={size} />,
        }}
      />
      <Tabs.Screen
        name="coach"
        options={{
          title: 'ИИ-тренер',
          tabBarIcon: ({ color, size }) => (
            <TabIcon color={color} name="robot-outline" size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
