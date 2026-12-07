import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SegmentedButtons, Text, TextInput } from 'react-native-paper';

import { FormField } from '@/components/form-field';
import { RatingScale } from '@/components/workout/rating-scale';
import type { ReadinessDraft, ReadinessPhase } from '@/domain/workout/readiness';
import {
  formatSleepHoursInput,
  formatSleepHoursLabel,
  parseSleepHoursInput,
  sanitizeSleepHoursInput,
} from '@/domain/workout/sleep-hours';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type ReadinessSurveyFormProps = {
  phase: ReadinessPhase;
  draft: ReadinessDraft;
  onChange: (draft: ReadinessDraft) => void;
  /** Общая сложность сессии (POST / итоги), 1–10. */
  overallDifficulty?: number | null;
  onOverallDifficultyChange?: (value: number | null) => void;
  showOverallDifficulty?: boolean;
};

/**
 * Субъективная оценка; не медицинское заключение.
 * При загрузке draft с сервера/БД перемонтируйте форму через key, чтобы сбросить sleepText.
 */
export function ReadinessSurveyForm({
  phase,
  draft,
  onChange,
  overallDifficulty = null,
  onOverallDifficultyChange,
  showOverallDifficulty = false,
}: ReadinessSurveyFormProps) {
  const { palette } = useResolvedTheme();
  // Локальный текст нужен, чтобы «7,» не превращалось в 7 до ввода дробной части.
  const [sleepText, setSleepText] = useState(() => formatSleepHoursInput(draft.sleepHours));

  const sleepParsed = parseSleepHoursInput(sleepText);
  const sleepLabel = formatSleepHoursLabel(
    sleepParsed.incomplete ? draft.sleepHours : (sleepParsed.hours ?? draft.sleepHours),
  );

  const painValue =
    draft.hasPain === null ? 'unspecified' : draft.hasPain ? 'yes' : 'no';

  return (
    <View style={styles.root}>
      {phase === 'PRE' ? (
        <View style={styles.block}>
          <View style={styles.sleepRow}>
            <View style={{ flex: 1 }}>
              <FormField
                label="Продолжительность сна"
                value={sleepText}
                onChangeText={(text) => {
                  const sanitized = sanitizeSleepHoursInput(text);
                  setSleepText(sanitized);
                  const parsed = parseSleepHoursInput(sanitized);
                  if (parsed.incomplete) {
                    return;
                  }
                  onChange({ ...draft, sleepHours: parsed.hours });
                }}
                keyboardType="decimal"
                placeholder="Например 7,5"
              />
            </View>
            <Text variant="bodyMedium" style={[styles.hoursUnit, { color: palette.textMuted }]}>
              часов
            </Text>
          </View>
          {sleepLabel ? (
            <Text variant="labelLarge" style={{ color: palette.primary }}>
              {sleepLabel}
            </Text>
          ) : null}
          <RatingScale
            label="Качество сна"
            value={draft.sleepQuality}
            max={5}
            lowLabel="Очень плохо"
            highLabel="Отлично"
            onChange={(sleepQuality) => onChange({ ...draft, sleepQuality })}
          />
        </View>
      ) : null}

      <RatingScale
        label="Энергия"
        value={draft.energyLevel}
        max={5}
        lowLabel="Нет энергии"
        highLabel="Много энергии"
        onChange={(energyLevel) => onChange({ ...draft, energyLevel })}
      />
      <RatingScale
        label="Усталость мышц"
        value={draft.muscleFatigue}
        max={5}
        lowLabel="Нет усталости"
        highLabel="Максимальная"
        onChange={(muscleFatigue) => onChange({ ...draft, muscleFatigue })}
      />
      <RatingScale
        label="Самочувствие"
        value={draft.overallFeeling}
        max={10}
        lowLabel="Очень плохо"
        highLabel="Отлично"
        onChange={(overallFeeling) => onChange({ ...draft, overallFeeling })}
      />

      {showOverallDifficulty && onOverallDifficultyChange ? (
        <RatingScale
          label="Общая сложность"
          value={overallDifficulty}
          max={10}
          lowLabel="Очень легко"
          highLabel="На пределе"
          onChange={onOverallDifficultyChange}
        />
      ) : null}

      <View style={styles.block}>
        <Text variant="titleSmall" style={{ color: palette.text }}>
          Боль или дискомфорт
        </Text>
        <SegmentedButtons
          value={painValue}
          onValueChange={(next) => {
            if (next === 'unspecified') {
              onChange({ ...draft, hasPain: null, painLocation: '' });
            } else if (next === 'no') {
              onChange({ ...draft, hasPain: false, painLocation: '' });
            } else {
              onChange({ ...draft, hasPain: true });
            }
          }}
          buttons={[
            { value: 'unspecified', label: 'Не указано' },
            { value: 'no', label: 'Нет' },
            { value: 'yes', label: 'Есть' },
          ]}
        />
        {draft.hasPain === true ? (
          <FormField
            label="Где ощущается"
            value={draft.painLocation}
            onChangeText={(painLocation) => onChange({ ...draft, painLocation })}
            autoCapitalize="sentences"
            placeholder="Необязательно"
          />
        ) : null}
      </View>

      <TextInput
        mode="outlined"
        label="Комментарий"
        value={draft.comment}
        onChangeText={(comment) => onChange({ ...draft, comment })}
        multiline
        placeholder="Необязательно"
        outlineColor={palette.border}
        activeOutlineColor={palette.primary}
        textColor={palette.text}
        style={{ backgroundColor: palette.card }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  block: { gap: 8 },
  sleepRow: { alignItems: 'flex-end', flexDirection: 'row', gap: 8 },
  hoursUnit: { marginBottom: 14, paddingBottom: 4 },
});
