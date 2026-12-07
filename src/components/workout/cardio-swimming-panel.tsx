import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Button, Menu, Text, TextInput } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import {
  CARDIO_SEGMENT_PRESET_LABEL,
  type CardioSegmentPreset,
  type CardioTotalsSource,
} from '@/domain/workout/constants';
import {
  distanceFromPoolLengths,
  formatPaceMmSs,
  fullPoolLengthsFromDistance,
  sumSegmentTotals,
  swimPaceSecondsPer100m,
  swimmingActualParamsSchema,
  type CardioIntervalDraft,
  type SwimmingActualParams,
} from '@/domain/workout/cardio-params';
import { SWIM_STROKE_LABEL, type SwimStroke } from '@/domain/programs/constants';
import { planLoadParamsSchema } from '@/domain/programs/load-params';
import type { CardioInterval, CardioSession } from '@/domain/workout/schemas';
import { CardioProgressRow } from '@/components/workout/cardio-progress-row';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { createId } from '@/utils/id';

type CardioSwimmingPanelProps = {
  planParamsJson: string;
  cardio: CardioSession;
  intervals: readonly CardioInterval[];
  preferredPoolLengthMeters: number | null;
  canEdit: boolean;
  allowRunActions: boolean;
  busy: boolean;
  previousLabel: string | null;
  onConfirm: (input: {
    actual: SwimmingActualParams;
    totalsSource: CardioTotalsSource;
    intervals: CardioIntervalDraft[];
  }) => void;
  onCompleteExercise: () => void;
};

const STROKES = Object.keys(SWIM_STROKE_LABEL) as SwimStroke[];
const QUICK_DISTANCES = [500, 600, 1000, 1200];

function parseDraft(cardio: CardioSession): SwimmingActualParams {
  const parsed = swimmingActualParamsSchema.safeParse(JSON.parse(cardio.actualParamsJson));
  if (parsed.success) {
    return parsed.data;
  }
  return {
    kind: 'swimming',
    poolLengthMeters: 25,
    distanceInputMode: 'meters',
    poolLengths: null,
    distanceMeters: null,
    durationSeconds: null,
    activeDurationSeconds: null,
    stroke: null,
    intensity: null,
    avgHeartRate: null,
    maxHeartRate: null,
    stopCount: null,
    comment: null,
  };
}

function intervalsToDrafts(intervals: readonly CardioInterval[]): CardioIntervalDraft[] {
  return intervals.map((interval) => ({
    id: interval.id,
    sortOrder: interval.sortOrder,
    preset: null,
    title: interval.title,
    distanceMeters: interval.distanceMeters,
    durationSeconds: interval.durationSeconds,
    stroke: interval.stroke,
    intensity: interval.intensity,
    fatigue: interval.fatigue,
    comment: interval.comment,
  }));
}

export function CardioSwimmingPanel(props: CardioSwimmingPanelProps) {
  const {
    planParamsJson,
    cardio,
    intervals,
    preferredPoolLengthMeters,
    canEdit,
    allowRunActions,
    busy,
    previousLabel,
    onConfirm,
    onCompleteExercise,
  } = props;
  const { palette } = useResolvedTheme();
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [segmentsOpen, setSegmentsOpen] = useState(false);
  const [strokeMenuOpen, setStrokeMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [poolLength, setPoolLength] = useState(25);
  const [customPool, setCustomPool] = useState(false);
  const [customPoolText, setCustomPoolText] = useState('');
  const [inputMode, setInputMode] = useState<'meters' | 'lengths'>('meters');
  const [distanceText, setDistanceText] = useState('');
  const [lengthsText, setLengthsText] = useState('');
  const [minutesText, setMinutesText] = useState('');
  const [secondsText, setSecondsText] = useState('0');
  const [stroke, setStroke] = useState<SwimStroke | null>(null);
  const [activeMinText, setActiveMinText] = useState('');
  const [activeSecText, setActiveSecText] = useState('');
  const [intensity, setIntensity] = useState<number | null>(null);
  const [avgHr, setAvgHr] = useState('');
  const [maxHr, setMaxHr] = useState('');
  const [stops, setStops] = useState('');
  const [comment, setComment] = useState('');
  const [totalsSource, setTotalsSource] = useState<CardioTotalsSource>('AGGREGATE');
  const [segmentDrafts, setSegmentDrafts] = useState<CardioIntervalDraft[]>([]);

  const planLabel = useMemo(() => {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    if (!parsed.success || parsed.data.kind !== 'swimming' || parsed.data.freeForm === true) {
      return null;
    }
    if (parsed.data.distanceMeters == null && parsed.data.durationSeconds == null) {
      return null;
    }
    const strokeLabel = SWIM_STROKE_LABEL[parsed.data.stroke];
    const distance =
      parsed.data.distanceMeters != null ? `${parsed.data.distanceMeters} м` : null;
    return [distance, strokeLabel].filter(Boolean).join(' · ');
  }, [planParamsJson]);

  const planDistance = useMemo(() => {
    const parsed = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    if (!parsed.success || parsed.data.kind !== 'swimming' || parsed.data.freeForm === true) {
      return null;
    }
    return parsed.data.distanceMeters;
  }, [planParamsJson]);

  // Панель пересоздаётся ключом cardio.updatedAt с родителя.
  useEffect(() => {
    const draft = parseDraft(cardio);
    const pool =
      draft.poolLengthMeters ||
      preferredPoolLengthMeters ||
      (() => {
        const plan = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
        return plan.success && plan.data.kind === 'swimming' ? plan.data.poolLengthMeters : 25;
      })();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync form draft from SQLite row
    setPoolLength(pool);
    setCustomPool(pool !== 25 && pool !== 50);
    setCustomPoolText(String(pool));
    const plan = planLoadParamsSchema.safeParse(JSON.parse(planParamsJson));
    const planSwim =
      plan.success && plan.data.kind === 'swimming' && plan.data.freeForm !== true
        ? plan.data
        : null;
    const exactPlanLengths =
      planSwim &&
      planSwim.distanceMeters != null &&
      planSwim.poolLengthMeters > 0 &&
      planSwim.distanceMeters % planSwim.poolLengthMeters === 0
        ? planSwim.distanceMeters / planSwim.poolLengthMeters
        : null;

    // PLANNED + кратный план: префилл «Дорожки», чтобы 20×25 не вводили как 20 м.
    const preferLengths =
      cardio.status === 'PLANNED' &&
      draft.distanceMeters == null &&
      draft.poolLengths == null &&
      exactPlanLengths != null;

    setInputMode(preferLengths ? 'lengths' : draft.distanceInputMode);
    setDistanceText(draft.distanceMeters != null ? String(Math.round(draft.distanceMeters)) : '');
    setLengthsText(
      draft.poolLengths != null
        ? String(draft.poolLengths)
        : preferLengths && exactPlanLengths != null
          ? String(exactPlanLengths)
          : '',
    );
    const duration = draft.durationSeconds ?? null;
    setMinutesText(duration != null ? String(Math.floor(duration / 60)) : '');
    setSecondsText(duration != null ? String(duration % 60) : '0');
    setStroke(draft.stroke ?? planSwim?.stroke ?? null);
    const active = draft.activeDurationSeconds;
    setActiveMinText(active != null ? String(Math.floor(active / 60)) : '');
    setActiveSecText(active != null ? String(active % 60) : '');
    setIntensity(draft.intensity);
    setAvgHr(draft.avgHeartRate != null ? String(draft.avgHeartRate) : '');
    setMaxHr(draft.maxHeartRate != null ? String(draft.maxHeartRate) : '');
    setStops(draft.stopCount != null ? String(draft.stopCount) : '');
    setComment(draft.comment ?? '');
    setTotalsSource(cardio.totalsSource);
    setSegmentDrafts(intervalsToDrafts(intervals));
    setSegmentsOpen(cardio.totalsSource === 'SEGMENTS' || intervals.length > 0);
    setError(null);

    if (
      cardio.status === 'PLANNED' &&
      draft.distanceMeters == null &&
      !preferLengths &&
      planDistance != null
    ) {
      setDistanceText(String(planDistance));
    }
  }, [cardio, intervals, planParamsJson, planDistance, preferredPoolLengthMeters]);

  const effectivePool = customPool
    ? Number.parseFloat(customPoolText.replace(',', '.')) || poolLength
    : poolLength;

  const distanceMeters = useMemo(() => {
    if (inputMode === 'lengths') {
      const lengths = Number.parseInt(lengthsText || '0', 10);
      if (!Number.isFinite(lengths) || lengths < 0) {
        return null;
      }
      return distanceFromPoolLengths(effectivePool, lengths);
    }
    if (!distanceText.trim()) {
      return null;
    }
    const value = Number.parseInt(distanceText, 10);
    return Number.isFinite(value) ? value : Number.NaN;
  }, [inputMode, lengthsText, distanceText, effectivePool]);

  const durationSeconds = useMemo(() => {
    if (!minutesText.trim() && !secondsText.trim()) {
      return null;
    }
    const minutes = Number.parseInt(minutesText || '0', 10);
    const seconds = Number.parseInt(secondsText || '0', 10);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) {
      return Number.NaN;
    }
    return Math.max(0, minutes) * 60 + Math.max(0, Math.min(59, seconds));
  }, [minutesText, secondsText]);

  const activeDurationSeconds = useMemo(() => {
    if (!activeMinText.trim() && !activeSecText.trim()) {
      return null;
    }
    const minutes = Number.parseInt(activeMinText || '0', 10);
    const seconds = Number.parseInt(activeSecText || '0', 10);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) {
      return Number.NaN;
    }
    return Math.max(0, minutes) * 60 + Math.max(0, Math.min(59, seconds));
  }, [activeMinText, activeSecText]);

  const lengthsInfo =
    typeof distanceMeters === 'number' && !Number.isNaN(distanceMeters)
      ? fullPoolLengthsFromDistance(effectivePool, distanceMeters)
      : null;

  const overallPace = swimPaceSecondsPer100m(
    typeof distanceMeters === 'number' && !Number.isNaN(distanceMeters) ? distanceMeters : null,
    typeof durationSeconds === 'number' && !Number.isNaN(durationSeconds) ? durationSeconds : null,
  );
  const activePace = swimPaceSecondsPer100m(
    typeof distanceMeters === 'number' && !Number.isNaN(distanceMeters) ? distanceMeters : null,
    typeof activeDurationSeconds === 'number' && !Number.isNaN(activeDurationSeconds)
      ? activeDurationSeconds
      : null,
  );

  function buildActual(): SwimmingActualParams | null {
    if (Number.isNaN(distanceMeters as number) || Number.isNaN(durationSeconds as number)) {
      setError('Проверьте дистанцию и время.');
      return null;
    }
    if (Number.isNaN(activeDurationSeconds as number)) {
      setError('Проверьте активное время.');
      return null;
    }
    const actual: SwimmingActualParams = {
      kind: 'swimming',
      poolLengthMeters: effectivePool,
      distanceInputMode: inputMode,
      poolLengths:
        inputMode === 'lengths'
          ? Number.parseInt(lengthsText || '0', 10)
          : lengthsInfo?.exact
            ? lengthsInfo.fullLengths
            : null,
      distanceMeters: distanceMeters as number | null,
      durationSeconds: durationSeconds as number | null,
      activeDurationSeconds: activeDurationSeconds as number | null,
      stroke,
      intensity,
      avgHeartRate: avgHr.trim() ? Number.parseInt(avgHr, 10) : null,
      maxHeartRate: maxHr.trim() ? Number.parseInt(maxHr, 10) : null,
      stopCount: stops.trim() ? Number.parseInt(stops, 10) : null,
      comment: comment.trim() || null,
    };
    const checked = swimmingActualParamsSchema.safeParse(actual);
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? 'Проверьте введённые данные.');
      return null;
    }
    setError(null);
    return checked.data;
  }

  function confirm() {
    const actual = buildActual();
    if (!actual) {
      return;
    }
    if (totalsSource === 'SEGMENTS') {
      const totals = sumSegmentTotals(segmentDrafts);
      if (segmentDrafts.length === 0) {
        setError('Добавьте сегмент или выберите общий результат.');
        return;
      }
      onConfirm({
        actual: {
          ...actual,
          distanceMeters: totals.distanceMeters,
          durationSeconds: totals.durationSeconds,
        },
        totalsSource,
        intervals: segmentDrafts,
      });
      return;
    }
    onConfirm({ actual, totalsSource: 'AGGREGATE', intervals: segmentDrafts });
  }

  function switchTotalsSource(next: CardioTotalsSource) {
    if (next === totalsSource) {
      return;
    }
    if (cardio.status === 'CONFIRMED') {
      Alert.alert(
        'Сменить источник итогов?',
        next === 'SEGMENTS'
          ? 'Итоги будут браться из сегментов. Общий результат не удаляется из истории сегментов.'
          : 'Итоги будут браться из общей формы. Сегменты сохранятся как детализация.',
        [
          { text: 'Отмена', style: 'cancel' },
          {
            text: 'Сменить',
            onPress: () => {
              setTotalsSource(next);
              if (next === 'SEGMENTS') {
                setSegmentsOpen(true);
              }
            },
          },
        ],
      );
      return;
    }
    setTotalsSource(next);
    if (next === 'SEGMENTS') {
      setSegmentsOpen(true);
    }
  }

  function addSegment(preset: CardioSegmentPreset) {
    setSegmentDrafts((current) => [
      ...current,
      {
        id: createId(),
        sortOrder: current.length,
        preset,
        title: CARDIO_SEGMENT_PRESET_LABEL[preset],
        distanceMeters: null,
        durationSeconds: null,
        stroke: stroke,
        intensity: null,
        fatigue: null,
        comment: null,
      },
    ]);
    setSegmentsOpen(true);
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
            {planLabel}
          </Text>
        </View>
      ) : null}

      {(() => {
        const parsed = swimmingActualParamsSchema.safeParse(
          JSON.parse(cardio.actualParamsJson),
        );
        const live: SwimmingActualParams | null =
          typeof distanceMeters === 'number' && !Number.isNaN(distanceMeters)
            ? {
                kind: 'swimming',
                poolLengthMeters: effectivePool > 0 ? effectivePool : 25,
                distanceInputMode: inputMode,
                poolLengths:
                  inputMode === 'lengths'
                    ? Number.parseInt(lengthsText || '0', 10)
                    : null,
                distanceMeters,
                durationSeconds:
                  typeof durationSeconds === 'number' && !Number.isNaN(durationSeconds)
                    ? durationSeconds
                    : null,
                activeDurationSeconds: null,
                stroke,
                intensity: null,
                avgHeartRate: null,
                maxHeartRate: null,
                stopCount: null,
                comment: null,
              }
            : parsed.success
              ? parsed.data
              : null;
        return live ? (
          <CardioProgressRow planParamsJson={planParamsJson} actual={live} />
        ) : null;
      })()}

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
        Длина бассейна
      </Text>
      <View style={styles.chipRow}>
        {[25, 50].map((value) => (
          <Button
            key={value}
            compact
            mode={!customPool && poolLength === value ? 'contained' : 'outlined'}
            disabled={!canEdit || busy}
            onPress={() => {
              setCustomPool(false);
              setPoolLength(value);
              if (inputMode === 'lengths') {
                const lengths = Number.parseInt(lengthsText || '0', 10);
                if (Number.isFinite(lengths) && lengths > 0) {
                  setDistanceText(String(distanceFromPoolLengths(value, lengths)));
                }
              }
            }}>
            {`${value} м`}
          </Button>
        ))}
        <Button
          compact
          mode={customPool ? 'contained' : 'outlined'}
          disabled={!canEdit || busy}
          onPress={() => setCustomPool(true)}>
          Своя
        </Button>
      </View>
      {customPool ? (
        <TextInput
          mode="outlined"
          dense
          keyboardType="decimal-pad"
          value={customPoolText}
          editable={canEdit}
          onChangeText={setCustomPoolText}
          outlineColor={palette.border}
          activeOutlineColor={palette.primary}
          textColor={palette.text}
          style={styles.input}
          placeholder="Длина, м"
        />
      ) : null}

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Стиль плавания
      </Text>
      <Menu
        visible={strokeMenuOpen}
        onDismiss={() => setStrokeMenuOpen(false)}
        anchor={
          <Button
            mode="outlined"
            disabled={!canEdit || busy}
            onPress={() => setStrokeMenuOpen(true)}>
            {stroke ? SWIM_STROKE_LABEL[stroke] : 'Не указан'}
          </Button>
        }>
        <Menu.Item
          onPress={() => {
            setStroke(null);
            setStrokeMenuOpen(false);
          }}
          title="Не указан"
        />
        {STROKES.map((value) => (
          <Menu.Item
            key={value}
            onPress={() => {
              setStroke(value);
              setStrokeMenuOpen(false);
            }}
            title={SWIM_STROKE_LABEL[value]}
          />
        ))}
      </Menu>

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Фактическая дистанция
      </Text>
      <View style={styles.chipRow}>
        <Button
          compact
          mode={inputMode === 'meters' ? 'contained' : 'outlined'}
          disabled={!canEdit || busy}
          onPress={() => setInputMode('meters')}>
          Метры
        </Button>
        <Button
          compact
          mode={inputMode === 'lengths' ? 'contained' : 'outlined'}
          disabled={!canEdit || busy}
          onPress={() => setInputMode('lengths')}>
          Дорожки
        </Button>
      </View>

      {inputMode === 'meters' ? (
        <View style={styles.stepRow}>
          <Button
            mode="outlined"
            compact
            disabled={!canEdit || busy}
            onPress={() =>
              setDistanceText((value) =>
                String(Math.max(0, (Number.parseInt(value || '0', 10) || 0) - 25)),
              )
            }>
            −
          </Button>
          <TextInput
            mode="outlined"
            dense
            keyboardType="number-pad"
            value={distanceText}
            editable={canEdit}
            onChangeText={setDistanceText}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={[styles.input, styles.flex]}
          />
          <Button
            mode="outlined"
            compact
            disabled={!canEdit || busy}
            onPress={() =>
              setDistanceText((value) =>
                String(Math.max(0, (Number.parseInt(value || '0', 10) || 0) + 25)),
              )
            }>
            +
          </Button>
        </View>
      ) : (
        <View style={styles.stepRow}>
          <Button
            mode="outlined"
            compact
            disabled={!canEdit || busy}
            onPress={() =>
              setLengthsText((value) =>
                String(Math.max(0, (Number.parseInt(value || '0', 10) || 0) - 1)),
              )
            }>
            −
          </Button>
          <TextInput
            mode="outlined"
            dense
            keyboardType="number-pad"
            value={lengthsText}
            editable={canEdit}
            onChangeText={setLengthsText}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={[styles.input, styles.flex]}
          />
          <Button
            mode="outlined"
            compact
            disabled={!canEdit || busy}
            onPress={() =>
              setLengthsText((value) =>
                String(Math.max(0, (Number.parseInt(value || '0', 10) || 0) + 1)),
              )
            }>
            +
          </Button>
        </View>
      )}

      <View style={styles.chipRow}>
        {QUICK_DISTANCES.map((value) => (
          <Button
            key={value}
            compact
            mode={distanceText === String(value) && inputMode === 'meters' ? 'contained' : 'outlined'}
            disabled={!canEdit || busy}
            onPress={() => {
              setInputMode('meters');
              setDistanceText(String(value));
            }}>
            {`${value} м`}
          </Button>
        ))}
        {planDistance ? (
          <Button
            compact
            mode="outlined"
            disabled={!canEdit || busy}
            onPress={() => {
              setInputMode('meters');
              setDistanceText(String(planDistance));
            }}>
            План
          </Button>
        ) : null}
      </View>

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Продолжительность — необязательно
      </Text>
      <View style={styles.row}>
        <View style={styles.col}>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            Минуты
          </Text>
          <TextInput
            mode="outlined"
            dense
            keyboardType="number-pad"
            value={minutesText}
            editable={canEdit && totalsSource === 'AGGREGATE'}
            onChangeText={setMinutesText}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={styles.input}
          />
        </View>
        <View style={styles.col}>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            Секунды
          </Text>
          <TextInput
            mode="outlined"
            dense
            keyboardType="number-pad"
            value={secondsText}
            editable={canEdit && totalsSource === 'AGGREGATE'}
            onChangeText={setSecondsText}
            outlineColor={palette.border}
            activeOutlineColor={palette.primary}
            textColor={palette.text}
            style={styles.input}
          />
        </View>
      </View>

      <View style={styles.metricsRow}>
        <View style={[styles.metricBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
          <Text variant="labelMedium" style={{ color: palette.textMuted }}>
            Дистанция
          </Text>
          <Text variant="titleLarge" style={{ color: palette.primary }}>
            {typeof distanceMeters === 'number' && !Number.isNaN(distanceMeters)
              ? `${Math.round(distanceMeters)} м`
              : '—'}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {lengthsInfo
              ? lengthsInfo.exact
                ? `${lengthsInfo.fullLengths} длин бассейна`
                : `${lengthsInfo.fullLengths} полных длин`
              : '—'}
          </Text>
        </View>
        <View style={[styles.metricBox, { backgroundColor: palette.background, borderColor: palette.border }]}>
          <Text variant="labelMedium" style={{ color: palette.textMuted }}>
            Темп на 100 м
          </Text>
          <Text variant="titleLarge" style={{ color: palette.text }}>
            {formatPaceMmSs(overallPace) ?? '—'}
          </Text>
          <Text variant="bodySmall" style={{ color: palette.textMuted }}>
            {overallPace != null ? 'По общему времени' : 'Нет данных'}
          </Text>
          {activePace != null ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {`Активный: ${formatPaceMmSs(activePace)}`}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.chipRow}>
        <Button
          compact
          mode={totalsSource === 'AGGREGATE' ? 'contained' : 'outlined'}
          disabled={!canEdit || busy}
          onPress={() => switchTotalsSource('AGGREGATE')}>
          Общий результат
        </Button>
        <Button
          compact
          mode={totalsSource === 'SEGMENTS' ? 'contained' : 'outlined'}
          disabled={!canEdit || busy}
          onPress={() => switchTotalsSource('SEGMENTS')}>
          По сегментам
        </Button>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => setSegmentsOpen((value) => !value)}
        style={styles.extrasHeader}>
        <MaterialCommunityIcons name="swim" size={18} color={palette.textMuted} />
        <Text variant="titleSmall" style={{ color: palette.text, flex: 1 }}>
          {`Сегменты${segmentDrafts.length ? ` · ${segmentDrafts.length}` : ''}`}
        </Text>
        <MaterialCommunityIcons
          name={segmentsOpen ? 'chevron-up' : 'chevron-down'}
          size={22}
          color={palette.textMuted}
        />
      </Pressable>
      {segmentsOpen ? (
        <View style={styles.extras}>
          {segmentDrafts.map((segment, index) => (
            <View
              key={segment.id ?? String(index)}
              style={[styles.segmentCard, { borderColor: palette.border }]}>
              <Text variant="titleSmall" style={{ color: palette.text }}>
                {segment.title || `Сегмент ${index + 1}`}
              </Text>
              <View style={styles.row}>
                <View style={styles.col}>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    Дистанция, м
                  </Text>
                  <TextInput
                    mode="outlined"
                    dense
                    keyboardType="number-pad"
                    value={
                      segment.distanceMeters != null ? String(Math.round(segment.distanceMeters)) : ''
                    }
                    editable={canEdit}
                    onChangeText={(text) => {
                      const value = text.trim() ? Number.parseInt(text, 10) : null;
                      setSegmentDrafts((current) =>
                        current.map((row, rowIndex) =>
                          rowIndex === index
                            ? {
                                ...row,
                                distanceMeters:
                                  value != null && Number.isFinite(value) ? value : null,
                              }
                            : row,
                        ),
                      );
                    }}
                    outlineColor={palette.border}
                    activeOutlineColor={palette.primary}
                    textColor={palette.text}
                    style={styles.input}
                  />
                </View>
                <View style={styles.col}>
                  <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                    Время, с
                  </Text>
                  <TextInput
                    mode="outlined"
                    dense
                    keyboardType="number-pad"
                    value={segment.durationSeconds != null ? String(segment.durationSeconds) : ''}
                    editable={canEdit}
                    onChangeText={(text) => {
                      const value = text.trim() ? Number.parseInt(text, 10) : null;
                      setSegmentDrafts((current) =>
                        current.map((row, rowIndex) =>
                          rowIndex === index
                            ? {
                                ...row,
                                durationSeconds:
                                  value != null && Number.isFinite(value) ? value : null,
                              }
                            : row,
                        ),
                      );
                    }}
                    outlineColor={palette.border}
                    activeOutlineColor={palette.primary}
                    textColor={palette.text}
                    style={styles.input}
                  />
                </View>
              </View>
              {canEdit ? (
                <Button
                  mode="text"
                  textColor={palette.error}
                  onPress={() =>
                    setSegmentDrafts((current) => current.filter((_, rowIndex) => rowIndex !== index))
                  }>
                  Удалить сегмент
                </Button>
              ) : null}
            </View>
          ))}
          {canEdit ? (
            <View style={styles.chipRow}>
              {(Object.keys(CARDIO_SEGMENT_PRESET_LABEL) as CardioSegmentPreset[]).map((preset) => (
                <Button key={preset} compact mode="outlined" onPress={() => addSegment(preset)}>
                  {`+ ${CARDIO_SEGMENT_PRESET_LABEL[preset]}`}
                </Button>
              ))}
            </View>
          ) : null}
          {totalsSource === 'SEGMENTS' ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              {(() => {
                const totals = sumSegmentTotals(segmentDrafts);
                const distanceLabel =
                  totals.distanceComplete && totals.distanceMeters != null
                    ? `${Math.round(totals.distanceMeters)} м`
                    : 'дистанция неполная';
                const durationLabel =
                  totals.durationComplete && totals.durationSeconds != null
                    ? `${Math.round(totals.durationSeconds / 60)} мин`
                    : 'время неполное';
                return `Итог сегментов: ${distanceLabel} · ${durationLabel}`;
              })()}
            </Text>
          ) : null}
        </View>
      ) : null}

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
            Активное время
          </Text>
          <View style={styles.row}>
            <View style={styles.col}>
              <TextInput
                mode="outlined"
                dense
                keyboardType="number-pad"
                value={activeMinText}
                editable={canEdit}
                onChangeText={setActiveMinText}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
                style={styles.input}
                placeholder="мин"
              />
            </View>
            <View style={styles.col}>
              <TextInput
                mode="outlined"
                dense
                keyboardType="number-pad"
                value={activeSecText}
                editable={canEdit}
                onChangeText={setActiveSecText}
                outlineColor={palette.border}
                activeOutlineColor={palette.primary}
                textColor={palette.text}
                style={styles.input}
                placeholder="сек"
              />
            </View>
          </View>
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
            Остановки
          </Text>
          <TextInput
            mode="outlined"
            dense
            keyboardType="number-pad"
            value={stops}
            editable={canEdit}
            onChangeText={setStops}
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
          onPress={confirm}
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4, minWidth: 0 },
  input: { backgroundColor: 'transparent' },
  stepRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  metricsRow: { flexDirection: 'row', gap: 8 },
  metricBox: { borderRadius: 10, borderWidth: 1, flex: 1, gap: 2, padding: 10 },
  extrasHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    minHeight: 44,
  },
  extras: { gap: 8 },
  segmentCard: { borderRadius: 10, borderWidth: 1, gap: 8, padding: 10 },
  intensityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  intensityBtn: { minWidth: 36 },
});
