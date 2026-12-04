import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { HelperText, Text, TextInput } from 'react-native-paper';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type FormFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  /**
   * decimal — цифровая клавиатура с точкой.
   * На Android запятую система часто блокирует, поэтому точка в поле
   * сразу заменяется на запятую (98.4 → 98,4).
   */
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'decimal' | 'number-pad';
  error?: string;
  placeholder?: string;
  helperText?: string;
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  editable?: boolean;
  right?: ReactNode;
};

function resolveKeyboardType(
  keyboardType: FormFieldProps['keyboardType'],
): 'default' | 'numeric' | 'decimal-pad' | 'number-pad' {
  if (keyboardType === 'decimal') {
    return 'decimal-pad';
  }
  return keyboardType ?? 'default';
}

export function FormField({
  label,
  value,
  onChangeText,
  keyboardType = 'default',
  error,
  placeholder,
  helperText,
  multiline = false,
  autoCapitalize = 'none',
  editable = true,
  right,
}: FormFieldProps) {
  const { palette } = useResolvedTheme();
  const resolvedKeyboardType = resolveKeyboardType(keyboardType);

  return (
    <View style={styles.block}>
      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        {label}
      </Text>
      <TextInput
        mode="outlined"
        value={value}
        onChangeText={onChangeText}
        keyboardType={resolvedKeyboardType}
        placeholder={placeholder}
        multiline={multiline}
        error={Boolean(error)}
        editable={editable}
        autoCorrect={false}
        autoCapitalize={autoCapitalize}
        outlineColor={palette.border}
        activeOutlineColor={palette.primary}
        textColor={palette.text}
        style={[styles.input, { backgroundColor: palette.card }]}
        contentStyle={multiline ? styles.multiline : undefined}
        right={right}
      />
      {error ? <HelperText type="error">{error}</HelperText> : null}
      {!error && helperText ? (
        <HelperText type="info" style={{ color: palette.textMuted }}>
          {helperText}
        </HelperText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 4,
  },
  input: {
    minHeight: 48,
  },
  multiline: {
    minHeight: 96,
  },
});
