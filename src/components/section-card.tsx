import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Chip, Text } from 'react-native-paper';

import { palette } from '@/theme/palette';

type SectionCardProps = {
  title: string;
  children: ReactNode;
  accentColor?: string;
};

export function SectionCard({ title, children, accentColor }: SectionCardProps) {
  return (
    <Card
      mode="contained"
      style={[styles.card, accentColor ? { borderLeftColor: accentColor, borderLeftWidth: 4 } : null]}>
      <Card.Content style={styles.content}>
        <View style={styles.header}>
          <Text variant="titleMedium" style={styles.title}>
            {title}
          </Text>
          <Chip compact accessibilityLabel="Демонстрационные данные" style={styles.chip} textStyle={styles.chipText}>
            Демо
          </Chip>
        </View>
        {children}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.card,
  },
  content: {
    gap: 12,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  title: {
    color: palette.text,
    flex: 1,
  },
  chip: {
    backgroundColor: '#3B2F14',
  },
  chipText: {
    color: palette.warning,
  },
});
