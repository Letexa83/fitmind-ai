import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import {
  bikeAvgSpeedKmh,
  bikeActualParamsSchema,
  formatSpeedKmh,
  type BikeActualParams,
} from '@/domain/workout/cardio-params';
import type { CardioSession } from '@/domain/workout/schemas';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import { CardioProgressRow } from '@/components/workout/cardio-progress-row';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { parseWeightInput } from '@/domain/workout/weight-step';

type CardioBikePanelProps = {
  planParamsJson: string;
  cardio: CardioSession;
  canEdit: boolean;
  allowRunActions: boolean;
  busy: boolean;
  previousLabel: string | null;
  onConfirm: (actual: BikeActualParams) => void;
  onCompleteExercise: () => void;
};

function parseDraft(cardio: CardioSession, planParamsJson: string): BikeActualParams {
  const parsed = bikeActualParamsSchema.safeParse(JSON.parse(cardio.actualParamsJson));
  const draft = parsed.success
    ? parsed.data
    : {
        kind: 'bike' as const,
        distanceMeters: null,
        durationSeconds: null,
        resistanceLevel: null,
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        powerWatts: null,
        cadenceRpm: null,
        comment: null,
      };
  if (cardio.status !== 'PLANNED') {
    return draft;
  }
  const plan = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
  if (!plan.success || plan.data.kind !== 'bike' || plan.data.freeForm === true) {
    return draft;
  }
  return {
    ...draft,
    distanceMeters: draft.distanceMeters ?? plan.data.distanceMeters,
    durationSeconds: draft.durationSeconds ?? plan.data.durationSeconds,
    resistanceLevel: draft.resistanceLevel ?? plan.data.resistanceLevel,
  };
}

function metersToKmText(meters: number | null): string {
  if (meters == null) {
    return '';
  }
  const km = meters / 1000;
  return String(Math.round(km * 1000) / 1000).replace('.', ',');
}

function parseKmToMeters(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!normalized) {
    return null;
  }
  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value) || value < 0) {
    return Number.NaN;
  }
  return Math.round(value * 1000);
}

export function CardioBikePanel(props: CardioBikePanelProps) {
  const {
    planParamsJson,
    cardio,
    canEdit,
    allowRunActions,
    busy,
    previousLabel,
    onConfirm,
    onCompleteExercise,
  } = props;
  const { palette } = useResolvedTheme();
  const initial = useMemo(
    () => parseDraft(cardio, planParamsJson),
    // Remount via key from parent when cardio.updatedAt changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cardio.id, cardio.updatedAt, planParamsJson],
  );
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [distanceKmText, setDistanceKmText] = useState(() =>
    metersToKmText(initial.distanceMeters),
  );
  const [durationMinText, setDurationMinText] = useState(() =>
    initial.durationSeconds != null ? String(Math.round(initial.durationSeconds / 60)) : '',
  );
  const [resistance, setResistance] = useState<number | null>(initial.resistanceLevel);
  const [intensity, setIntensity] = useState<number | null>(initial.intensity);
  const [avgHr, setAvgHr] = useState(
    initial.avgHeartRate != null ? String(initial.avgHeartRate) : '',
  );
  const [maxHr, setMaxHr] = useState(
    initial.maxHeartRate != null ? String(initial.maxHeartRate) : '',
  );
  const [power, setPower] = useState(
    initial.powerWatts != null ? String(initial.powerWatts) : '',
  );
  const [cadence, setCadence] = useState(
    initial.cadenceRpm != null ? String(initial.cadenceRpm) : '',
  );
  const [comment, setComment] = useState(initial.comment ?? '');
  const [error, setError] = useState<string | null>(null);

  const planLabel = useMemo(() => {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    if (!parsed.success || parsed.data.kind !== 'bike' || parsed.data.freeForm === true) {
      return null;
    }
    const parts: string[] = [];
    if (parsed.data.distanceMeters != null) {
      parts.push(`${parsed.data.distanceMeters / 1000} км`);
    }
    if (parsed.data.durationSeconds != null) {
      parts.push(`${Math.round(parsed.data.durationSeconds / 60)} мин`);
    }
    if (parsed.data.resistanceLevel != null) {
      parts.push(`Уровень ${parsed.data.resistanceLevel}`);
    }
    return parts.length > 0 ? `По плану: ${parts.join(' · ')}` : null;
  }, [planParamsJson]);

  const distanceMeters = parseKmToMeters(distanceKmText);
  const durationMinutes = durationMinText.trim()
    ? Number.parseInt(durationMinText.trim(), 10)
    : null;
  const durationSeconds =
    durationMinutes != null && Number.isFinite(durationMinutes)
      ? Math.max(0, durationMinutes) * 60
      : null;
  const speed = bikeAvgSpeedKmh(
    Number.isNaN(distanceMeters as number) ? null : distanceMeters,
    durationSeconds,
  );

  function buildActual(): BikeActualParams | null {
    if (Number.isNaN(distanceMeters as number)) {
      setError('Проверьте дистанцию.');
      return null;
    }
    if (durationMinText.trim() && (durationMinutes == null || !Number.isFinite(durationMinutes))) {
      setError('Проверьте время.');
      return null;
    }
    const actual: BikeActualParams = {
      kind: 'bike',
      distanceMeters,
      durationSeconds,
      resistanceLevel: resistance,
      intensity,
      avgHeartRate: avgHr.trim() ? Number.parseInt(avgHr, 10) : null,
      maxHeartRate: maxHr.trim() ? Number.parseInt(maxHr, 10) : null,
      powerWatts: power.trim() ? parseWeightInput(power) : null,
      cadenceRpm: cadence.trim() ? parseWeightInput(cadence) : null,
      comment: comment.trim() || null,
    };
    const checked = bikeActualParamsSchema.safeParse(actual);
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? 'Проверьте введённые данные.');
      return null;
    }
    setError(null);
    return checked.data;
  }

  return (
    <View style={styles.wrap}>
      {planLabel ? (
        <View
          style={[
            styles.planBox,
            { backgroundColor: palette.background, borderColor: palette.border },
          ]}>
          <Text variant="labelMedium" style={{ color: palette.textMuted }}>
            По плану
          </Text>
          <Text variant="titleSmall" style={{ color: palette.text }}>
            {planLabel.replace(/^По плану:\s*/, '')}
          </Text>
        </View>
      ) : null}

      {bikeActualParamsSchema.safeParse(JSON.parse(cardio.actualParamsJson)).success ? (
        <CardioProgressRow
          planParamsJson={planParamsJson}
          actual={bikeActualParamsSchema.parse(JSON.parse(cardio.actualParamsJson))}
        />
      ) : null}

      {previousLabel ? (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          {previousLabel}
        </Text>
      ) : (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          Нет предыдущих результатов
        </Text>
      )}

      <View style={styles.row}>
        <View style={styles.col}>
          <Text variant="labelLarge" style={{ color: palette.textMuted }}>
            Дистанция, км
          </Text>
          <TextInput
            mode="outlined"
            dense
            keyboardType="decimal-pad"
            value={distanceKmText}
            editable={canEdit}
            onChangeText={setDistanceKmText}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={styles.input}
          />
        </View>
        <View style={styles.col}>
          <Text variant="labelLarge" style={{ color: palette.textMuted }}>
            Время, мин
          </Text>
          <TextInput
            mode="outlined"
            dense
            keyboardType="number-pad"
            value={durationMinText}
            editable={canEdit}
            onChangeText={setDurationMinText}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={styles.input}
          />
        </View>
      </View>

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Уровень сопротивления
      </Text>
      <View style={styles.stepRow}>
        <Button
          mode="outlined"
          compact
          disabled={!canEdit || busy}
          onPress={() => setResistance((value) => Math.max(1, (value ?? 5) - 1))}>
          −
        </Button>
        <TextInput
          mode="outlined"
          dense
          keyboardType="number-pad"
          value={resistance != null ? String(resistance) : ''}
          editable={canEdit}
          onChangeText={(text) => {
            const next = Number.parseInt(text || '0', 10);
            setResistance(Number.isFinite(next) && next > 0 ? next : null);
          }}
          outlineColor={palette.border}
          activeOutlineColor={palette.primary}
          textColor={palette.text}
          style={[styles.input, styles.resistanceInput]}
        />
        <Button
          mode="outlined"
          compact
          disabled={!canEdit || busy}
          onPress={() => setResistance((value) => Math.min(100, (value ?? 0) + 1))}>
          +
        </Button>
      </View>

      <View style={[styles.metricBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
        <Text variant="labelMedium" style={{ color: palette.textMuted }}>
          Средняя скорость
        </Text>
        <Text variant="headlineSmall" style={{ color: palette.primary }}>
          {formatSpeedKmh(speed) ? `${formatSpeedKmh(speed)} км/ч` : '—'}
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setExtrasOpen((value) => !value)}
        style={styles.extrasHeader}>
        <MaterialCommunityIcons name="tune-vertical" size={18} color={palette.textMuted} />
        <Text variant="titleSmall" style={{ color: palette.text, flex: 1 }}>
          Дополнительные показатели
        </Text>
        <MaterialCommunityIcons
          name={extrasOpen ? 'chevron-up' : 'chevron-down'}
          size={22}
          color={palette.textMuted}
        />
      </Pressable>

      {extrasOpen ? (
        <View style={styles.extras}>
          <Text variant="labelLarge" style={{ color: palette.textMuted }}>
            Интенсивность 1–10
          </Text>
          <View style={styles.intensityRow}>
            {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
              <Button
                key={value}
                compact
                mode={intensity === value ? 'contained' : 'outlined'}
                disabled={!canEdit || busy}
                onPress={() => setIntensity(value)}
                style={styles.intensityBtn}>
                {String(value)}
              </Button>
            ))}
          </View>
          <View style={styles.row}>
            <View style={styles.col}>
              <Text variant="labelLarge" style={{ color: palette.textMuted }}>
                Пульс ср.
              </Text>
              <TextInput
                mode="outlined"
                dense
                keyboardType="number-pad"
                value={avgHr}
                editable={canEdit}
                onChangeText={setAvgHr}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
                style={styles.input}
              />
            </View>
            <View style={styles.col}>
              <Text variant="labelLarge" style={{ color: palette.textMuted }}>
                Пульс макс.
              </Text>
              <TextInput
                mode="outlined"
                dense
                keyboardType="number-pad"
                value={maxHr}
                editable={canEdit}
                onChangeText={setMaxHr}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
                style={styles.input}
              />
            </View>
          </View>
          <View style={styles.row}>
            <View style={styles.col}>
              <Text variant="labelLarge" style={{ color: palette.textMuted }}>
                Мощность, Вт
              </Text>
              <TextInput
                mode="outlined"
                dense
                keyboardType="decimal-pad"
                value={power}
                editable={canEdit}
                onChangeText={setPower}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
                style={styles.input}
              />
            </View>
            <View style={styles.col}>
              <Text variant="labelLarge" style={{ color: palette.textMuted }}>
                Каденс
              </Text>
              <TextInput
                mode="outlined"
                dense
                keyboardType="decimal-pad"
                value={cadence}
                editable={canEdit}
                onChangeText={setCadence}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
                style={styles.input}
              />
            </View>
          </View>
          <Text variant="labelLarge" style={{ color: palette.textMuted }}>
            Комментарий
          </Text>
          <TextInput
            mode="outlined"
            dense
            multiline
            value={comment}
            editable={canEdit}
            onChangeText={setComment}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={styles.input}
          />
        </View>
      ) : null}

      {error ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {error}
        </Text>
      ) : null}

      {canEdit ? (
        <Button
          mode="contained"
          icon="check"
          disabled={busy}
          onPress={() => {
            const actual = buildActual();
            if (actual) {
              onConfirm(actual);
            }
          }}
          contentStyle={{ minHeight: 48 }}>
          {cardio.status === 'CONFIRMED' ? 'Сохранить исправление' : 'Подтвердить результат'}
        </Button>
      ) : null}

      {allowRunActions ? (
        <Button
          mode="contained"
          disabled={busy || cardio.status !== 'CONFIRMED'}
          onPress={onCompleteExercise}
          contentStyle={{ minHeight: 48 }}>
          Завершить упражнение
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  planBox: { borderRadius: 10, borderWidth: 1, gap: 2, padding: 10 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4, minWidth: 0 },
  input: { backgroundColor: 'transparent' },
  stepRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  resistanceInput: { flex: 1 },
  metricBox: { borderRadius: 10, borderWidth: 1, gap: 2, padding: 12 },
  extrasHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
  },
  extras: { gap: 8 },
  intensityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  intensityBtn: { minWidth: 36 },
});
