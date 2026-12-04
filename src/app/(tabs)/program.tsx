import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SegmentedButtons, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlanCalendarPanel } from '@/components/plan-calendar-panel';
import { ProgramListPanel } from '@/components/program-list-panel';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type PlanSection = 'program' | 'calendar';

export default function ProgramScreen() {
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();
  const [section, setSection] = useState<PlanSection>('program');

  return (
    <View style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text variant="headlineSmall" style={{ color: palette.text }}>
          План
        </Text>
        <SegmentedButtons
          value={section}
          onValueChange={(value) => setSection(value as PlanSection)}
          buttons={[
            { value: 'program', label: 'Программа' },
            { value: 'calendar', label: 'Календарь' },
          ]}
        />
        {section === 'program' ? <ProgramListPanel /> : <PlanCalendarPanel />}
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
});
