import { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type WizardScaffoldProps = {
  title: string;
  subtitle?: string;
  step: number;
  totalSteps: number;
  children: ReactNode;
  onBack?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  loading?: boolean;
};

export function WizardScaffold({
  title,
  subtitle,
  step,
  totalSteps,
  children,
  onBack,
  onNext,
  nextLabel = 'Далее',
  nextDisabled = false,
  loading = false,
}: WizardScaffoldProps) {
  const insets = useSafeAreaInsets();
  const { palette } = useResolvedTheme();

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
        ]}>
        <Text variant="labelLarge" style={{ color: palette.textMuted }}>
          {`Шаг ${step} из ${totalSteps}`}
        </Text>
        <Text variant="headlineSmall" style={{ color: palette.text }}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
            {subtitle}
          </Text>
        ) : null}
        <View style={styles.body}>{children}</View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            borderTopColor: palette.border,
            backgroundColor: palette.background,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}>
        {onBack ? (
          <Button mode="outlined" onPress={onBack} style={styles.footerButton}>
            Назад
          </Button>
        ) : (
          <View style={styles.footerButton} />
        )}
        {onNext ? (
          <Button
            mode="contained"
            onPress={onNext}
            disabled={nextDisabled || loading}
            loading={loading}
            contentStyle={styles.nextContent}
            style={styles.footerButton}>
            {nextLabel}
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: 12,
    paddingHorizontal: 16,
  },
  body: {
    gap: 16,
    marginTop: 8,
  },
  footer: {
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  footerButton: {
    flex: 1,
  },
  nextContent: {
    minHeight: 48,
  },
});
