import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IconButton, Menu, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarManagementPanel } from '@/components/calendar-management-panel';
import { PlanCalendarPanel } from '@/components/plan-calendar-panel';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [showExcluded, setShowExcluded] = useState(false);

  return (
    <View
      style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text variant="headlineSmall" style={{ color: palette.text, flex: 1 }}>
            Календарь
          </Text>
          <Menu
            visible={menuOpen}
            onDismiss={() => setMenuOpen(false)}
            anchor={
              <IconButton
                accessibilityLabel="Управление календарём"
                icon="cog-outline"
                iconColor={palette.text}
                onPress={() => setMenuOpen(true)}
              />
            }>
            <Menu.Item
              onPress={() => {
                setMenuOpen(false);
                setToolsOpen(true);
              }}
              title="Диагностика и очистка"
            />
            <Menu.Item
              onPress={() => {
                setShowExcluded((value) => !value);
                setMenuOpen(false);
              }}
              title={showExcluded ? 'Скрыть исключённые' : 'Показать исключённые'}
            />
            <Menu.Item
              onPress={() => {
                setToolsOpen(false);
                setMenuOpen(false);
              }}
              title="Закрыть инструменты"
            />
          </Menu>
        </View>

        {toolsOpen ? (
          <View style={[styles.tools, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <CalendarManagementPanel onChanged={() => setToolsOpen(true)} />
          </View>
        ) : null}

        <PlanCalendarPanel showExcluded={showExcluded} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: 12,
    paddingBottom: 24,
    paddingHorizontal: 16,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  tools: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
});
