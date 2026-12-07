import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Switch, Text } from 'react-native-paper';

import { FormField } from '@/components/form-field';
import type { EquipmentDraft } from '@/features/equipment/equipment-draft';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type EquipmentFormProps = {
  draft: EquipmentDraft;
  onChange: (draft: EquipmentDraft) => void;
  showArchive?: boolean;
  header?: ReactNode;
};

export function EquipmentForm({
  draft,
  onChange,
  showArchive = false,
  header,
}: EquipmentFormProps) {
  const { palette } = useResolvedTheme();

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      {header}
      <FormField
        label="Название"
        value={draft.name}
        onChangeText={(name) => onChange({ ...draft, name })}
        autoCapitalize="sentences"
      />
      <FormField
        label="Производитель"
        value={draft.manufacturer}
        onChangeText={(manufacturer) => onChange({ ...draft, manufacturer })}
        autoCapitalize="words"
      />
      <FormField
        label="Модель"
        value={draft.model}
        onChangeText={(model) => onChange({ ...draft, model })}
        autoCapitalize="sentences"
      />
      <FormField
        label="Зал"
        value={draft.gymName}
        onChangeText={(gymName) => onChange({ ...draft, gymName })}
        autoCapitalize="sentences"
      />
      <FormField
        label="Где стоит"
        value={draft.locationLabel}
        onChangeText={(locationLabel) => onChange({ ...draft, locationLabel })}
        autoCapitalize="sentences"
      />
      <FormField
        label="Сиденье"
        value={draft.seatPosition}
        onChangeText={(seatPosition) => onChange({ ...draft, seatPosition })}
        autoCapitalize="sentences"
      />
      <FormField
        label="Спинка"
        value={draft.backrestPosition}
        onChangeText={(backrestPosition) => onChange({ ...draft, backrestPosition })}
        autoCapitalize="sentences"
      />
      <FormField
        label="Рукоятки и настройки"
        value={draft.handleSettings}
        onChangeText={(handleSettings) => onChange({ ...draft, handleSettings })}
        autoCapitalize="sentences"
        multiline
      />
      <FormField
        label="Вес от, кг"
        value={draft.weightMinKg}
        onChangeText={(weightMinKg) => onChange({ ...draft, weightMinKg })}
        keyboardType="decimal"
      />
      <FormField
        label="Вес до, кг"
        value={draft.weightMaxKg}
        onChangeText={(weightMaxKg) => onChange({ ...draft, weightMaxKg })}
        keyboardType="decimal"
      />
      <FormField
        label="Шаг веса, кг"
        value={draft.weightStepKg}
        onChangeText={(weightStepKg) => onChange({ ...draft, weightStepKg })}
        keyboardType="decimal"
      />
      <FormField
        label="Доступные веса"
        value={draft.availableWeightsKg}
        onChangeText={(availableWeightsKg) => onChange({ ...draft, availableWeightsKg })}
        autoCapitalize="none"
        helperText="Через запятую, например 5, 7,5, 10."
      />
      <FormField
        label="Комментарий"
        value={draft.comments}
        onChangeText={(comments) => onChange({ ...draft, comments })}
        autoCapitalize="sentences"
        multiline
      />
      {showArchive ? (
        <View style={styles.switchRow}>
          <Text variant="bodyLarge" style={{ color: palette.text, flex: 1 }}>
            В архиве
          </Text>
          <Switch
            value={draft.isArchived}
            onValueChange={(isArchived) => onChange({ ...draft, isArchived })}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    gap: 16,
    padding: 16,
    paddingBottom: 32,
  },
  switchRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 48,
  },
});
