import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import {
  TREADMILL_MODES,
  TREADMILL_MODE_LABEL,
  type TreadmillMode,
} from '@/domain/programs/constants';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import {
  avgSpeedKmh,
  formatPaceMmSs,
  formatSpeedKmh,
  treadmillActualParamsSchema,
  treadmillPaceSecondsPerKm,
  type TreadmillActualParams,
} from '@/domain/workout/cardio-params';
import type { CardioSession } from '@/domain/workout/schemas';
import { CardioProgressRow } from '@/components/workout/cardio-progress-row';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type CardioTreadmillPanelProps = {
  planParamsJson: string;
  cardio: CardioSession;
  canEdit: boolean;
  allowRunActions: boolean;
  busy: boolean;
  previousLabel: string | null;
  onConfirm: (actual: TreadmillActualParams) => void;
  onCompleteExercise: () => void;
};

function parseDraft(cardio: CardioSession, planParamsJson: string): TreadmillActualParams {
  const parsed = treadmillActualParamsSchema.safeParse(JSON.parse(cardio.actualParamsJson));
  const draft = parsed.success
    ? parsed.data
    : {
        kind: 'treadmill' as const,
        distanceMeters: null,
        durationSeconds: null,
        mode: null,
        inclinePercent: null,
        intensity: null,
        avgHeartRate: null,
        maxHeartRate: null,
        caloriesFromMachine: null,
        comment: null,
      };
  if (cardio.status !== 'PLANNED') {
    return draft;
  }
  const plan = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
  if (!plan.success || plan.data.kind !== 'treadmill' || plan.data.freeForm === true) {
    return draft;
  }
  return {
    ...draft,
    distanceMeters: draft.distanceMeters ?? plan.data.distanceMeters,
    durationSeconds: draft.durationSeconds ?? plan.data.durationSeconds,
    mode: draft.mode ?? plan.data.mode,
    inclinePercent: draft.inclinePercent ?? plan.data.inclinePercent,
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

export function CardioTreadmillPanel(props: CardioTreadmillPanelProps) {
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
  const [mode, setMode] = useState<TreadmillMode | null>(initial.mode);
  const [distanceKmText, setDistanceKmText] = useState(() =>
    metersToKmText(initial.distanceMeters),
  );
  const [durationMinText, setDurationMinText] = useState(() =>
    initial.durationSeconds != null ? String(Math.round(initial.durationSeconds / 60)) : '',
  );
  const [inclineText, setInclineText] = useState(() =>
    initial.inclinePercent != null ? String(initial.inclinePercent).replace('.', ',') : '',
  );
  const [inclineUnknown, setInclineUnknown] = useState(initial.inclinePercent == null);
  const [intensity, setIntensity] = useState<number | null>(initial.intensity);
  const [avgHr, setAvgHr] = useState(
    initial.avgHeartRate != null ? String(initial.avgHeartRate) : '',
  );
  const [maxHr, setMaxHr] = useState(
    initial.maxHeartRate != null ? String(initial.maxHeartRate) : '',
  );
  const [calories, setCalories] = useState(
    initial.caloriesFromMachine != null ? String(initial.caloriesFromMachine) : '',
  );
  const [comment, setComment] = useState(initial.comment ?? '');
  const [error, setError] = useState<string | null>(null);

  const planLabel = useMemo(() => {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    if (
      !parsed.success ||
      parsed.data.kind !== 'treadmill' ||
      parsed.data.freeForm === true
    ) {
      return null;
    }
    const parts: string[] = [];
    if (parsed.data.distanceMeters != null) {
      parts.push(`${parsed.data.distanceMeters / 1000} км`);
    }
    if (parsed.data.durationSeconds != null) {
      parts.push(`${Math.round(parsed.data.durationSeconds / 60)} мин`);
    }
    if (parts.length === 0) {
      return null;
    }
    parts.push(TREADMILL_MODE_LABEL[parsed.data.mode]);
    return `По плану: ${parts.join(' · ')}`;
  }, [planParamsJson]);

  const distanceMeters = parseKmToMeters(distanceKmText);
  const durationMinutes = durationMinText.trim()
    ? Number.parseInt(durationMinText.trim(), 10)
    : null;
  const durationSeconds =
    durationMinutes != null && Number.isFinite(durationMinutes)
      ? Math.max(0, durationMinutes) * 60
      : null;
  const speed = avgSpeedKmh(
    Number.isNaN(distanceMeters as number) ? null : distanceMeters,
    durationSeconds,
  );
  const pace = treadmillPaceSecondsPerKm(
    Number.isNaN(distanceMeters as number) ? null : distanceMeters,
    durationSeconds,
  );

  function parseIncline(): number | null | typeof Number.NaN {
    if (inclineUnknown) {
      return null;
    }
    const normalized = inclineText.trim().replace(',', '.');
    if (!normalized) {
      return null;
    }
    const value = Number.parseFloat(normalized);
    if (!Number.isFinite(value)) {
      return Number.NaN;
    }
    return value;
  }

  function buildActual(): TreadmillActualParams | null {
    if (Number.isNaN(distanceMeters as number)) {
      setError('Проверьте дистанцию.');
      return null;
    }
    if (durationMinText.trim() && (durationMinutes == null || !Number.isFinite(durationMinutes))) {
      setError('Проверьте время.');
      return null;
    }
    const incline = parseIncline();
    if (Number.isNaN(incline as number)) {
      setError('Проверьте наклон.');
      return null;
    }
    const actual: TreadmillActualParams = {
      kind: 'treadmill',
      distanceMeters,
      durationSeconds,
      mode,
      inclinePercent: incline,
      intensity,
      avgHeartRate: avgHr.trim() ? Number.parseInt(avgHr, 10) : null,
      maxHeartRate: maxHr.trim() ? Number.parseInt(maxHr, 10) : null,
      caloriesFromMachine: calories.trim() ? Number.parseFloat(calories.replace(',', '.')) : null,
      comment: comment.trim() || null,
    };
    const checked = treadmillActualParamsSchema.safeParse(actual);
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

      {treadmillActualParamsSchema.safeParse(JSON.parse(cardio.actualParamsJson)).success ? (
        <CardioProgressRow
          planParamsJson={planParamsJson}
          actual={treadmillActualParamsSchema.parse(JSON.parse(cardio.actualParamsJson))}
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

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Режим тренировки
      </Text>
      <View style={styles.modeRow}>
        {TREADMILL_MODES.map((value) => {
          const selected = mode === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              disabled={!canEdit || busy}
              onPress={() => setMode(value)}
              style={[
                styles.modeChip,
                {
                  backgroundColor: palette.card,
                  borderColor: selected ? palette.primary : palette.border,
                },
              ]}>
              <Text
                variant="labelLarge"
                style={{ color: selected ? palette.primary : palette.textMuted }}>
                {TREADMILL_MODE_LABEL[value]}
              </Text>
            </Pressable>
          );
        })}
      </View>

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
        Наклон дорожки, %
      </Text>
      <View style={styles.stepRow}>
        <Button
          mode="outlined"
          compact
          disabled={!canEdit || busy}
          onPress={() => {
            const current = inclineUnknown ? 0 : parseIncline();
            const base =
              typeof current === 'number' && !Number.isNaN(current) ? current : 0;
            setInclineUnknown(false);
            setInclineText(String(base - 1));
          }}>
          −
        </Button>
        <TextInput
          mode="outlined"
          dense
          keyboardType="decimal-pad"
          value={inclineUnknown ? '' : inclineText}
          editable={canEdit}
          placeholder={inclineUnknown ? 'Неизвестно' : '0'}
          placeholderTextColor={palette.textMuted}
          onChangeText={(text) => {
            setInclineUnknown(false);
            setInclineText(text);
          }}
          onFocus={() => {
            if (inclineUnknown) {
              setInclineUnknown(false);
              setInclineText('0');
            }
          }}
          outlineColor={palette.border}
          activeOutlineColor={palette.primary}
          textColor={palette.text}
          style={[styles.input, styles.inclineInput]}
        />
        <Button
          mode="outlined"
          compact
          disabled={!canEdit || busy}
          onPress={() => {
            const current = inclineUnknown ? 0 : parseIncline();
            const base =
              typeof current === 'number' && !Number.isNaN(current) ? current : 0;
            setInclineUnknown(false);
            setInclineText(String(base + 1));
          }}>
          +
        </Button>
      </View>
      <Button
        compact
        mode={inclineUnknown ? 'contained' : 'outlined'}
        disabled={!canEdit || busy}
        onPress={() => {
          setInclineUnknown(true);
          setInclineText('');
        }}>
        Наклон неизвестен
      </Button>

      <View style={styles.metricsRow}>
        <View
          style={[
            styles.metricBox,
            { backgroundColor: palette.background, borderColor: palette.border, flex: 1 },
          ]}>
          <Text variant="labelMedium" style={{ color: palette.textMuted }}>
            Средняя скорость
          </Text>
          <Text variant="headlineSmall" style={{ color: palette.primary }}>
            {formatSpeedKmh(speed) ?? '—'}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            км/ч
          </Text>
        </View>
        <View
          style={[
            styles.metricBox,
            { backgroundColor: palette.background, borderColor: palette.border, flex: 1 },
          ]}>
          <Text variant="labelMedium" style={{ color: palette.textMuted }}>
            Средний темп
          </Text>
          <Text variant="headlineSmall" style={{ color: palette.text }}>
            {formatPaceMmSs(pace) ?? '—'}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            мин/км
          </Text>
        </View>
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
          <Text variant="labelLarge" style={{ color: palette.textMuted }}>
            Калории с тренажёра
          </Text>
          <TextInput
            mode="outlined"
            dense
            keyboardType="decimal-pad"
            value={calories}
            editable={canEdit}
            onChangeText={setCalories}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={styles.input}
          />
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
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 40,
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4, minWidth: 0 },
  input: { backgroundColor: 'transparent' },
  stepRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  inclineInput: { flex: 1 },
  metricsRow: { flexDirection: 'row', gap: 8 },
  metricBox: { borderRadius: 10, borderWidth: 1, gap: 2, padding: 12 },
  extrasHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
  },
  extras: { gap: 8 },
  intensityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  intensityBtn: { minWidth: 40 },
});
