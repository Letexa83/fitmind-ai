import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card, Chip, Text } from 'react-native-paper';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type SectionCardProps = {
  title: string;
  children: ReactNode;
  accentColor?: string;
  /** Показывать чип «Демо». Для реальных блоков оставлять false. */
  showDemoBadge?: boolean;
};

export function SectionCard({
  title,
  children,
  accentColor,
  showDemoBadge = false,
}: SectionCardProps) {
  const { palette } = useResolvedTheme();

  return (
    <Card
      mode="contained"
      style={[
        { backgroundColor: palette.card },
        accentColor ? { borderLeftColor: accentColor, borderLeftWidth: 3 } : null,
      ]}>
      <Card.Content style={styles.content}>
        <View style={styles.header}>
          <Text variant="titleSmall" style={{ color: palette.text, flex: 1 }}>
            {title}
          </Text>
          {showDemoBadge ? (
            <Chip
              compact
              accessibilityLabel="Демонстрационные данные"
              style={styles.chip}
              textStyle={{ color: palette.warning, fontSize: 11 }}>
              Демо
            </Chip>
          ) : null}
        </View>
        {children}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  chip: {
    backgroundColor: '#3B2F14',
    height: 28,
  },
});
