import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Checkbox, SegmentedButtons, Text } from 'react-native-paper';
import { Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import {
  buildPreparePreview,
  runPrepareTestDatabase,
  type PrepareMode,
  type PreparePreview,
  type PrepareResult,
} from '@/features/catalog/prepare-test-db';
import type { CleanupSelection } from '@/features/catalog/prepare-test-db-cleanup';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';

export default function PrepareTestDbScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [preview, setPreview] = useState<PreparePreview | null>(null);
  const [mode, setMode] = useState<PrepareMode>('import_only');
  const [selection, setSelection] = useState<CleanupSelection>({
    trainingData: false,
    catalogData: true,
    bodyMeasurements: false,
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<PrepareResult | null>(null);

  const load = useCallback(async () => {
    setPreview(await buildPreparePreview(db));
    setMessage(null);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void load().catch((error: unknown) => {
        if (!cancelled) {
          setMessage(errorMessage(error));
        }
      });
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  function confirmRun() {
    if (!preview) {
      return;
    }
    if (preview.validationBlocked) {
      Alert.alert('Каталог', 'Валидация каталога не пройдена. Импорт заблокирован.');
      return;
    }
    if (preview.stats.openSessions > 0) {
      Alert.alert('Открытая тренировка', 'Сначала завершите или отмените текущую сессию.');
      return;
    }

    const lines =
      mode === 'import_only'
        ? [
            'Будет выполнен импорт встроенного каталога упражнений и тренажёров.',
            `Добавится/обновится: ${preview.catalogExercises} упражнений, ${preview.catalogEquipment} шаблонов оборудования.`,
            'Профиль, настройки и тренировочные данные не изменятся.',
          ]
        : [
            'Будут удалены выбранные категории, затем импортирован каталог.',
            selection.trainingData
              ? `Тренировочные данные: программ ${preview.stats.programs}, циклов ${preview.stats.planningCycles}, слотов ${preview.stats.scheduledWorkouts}, сессий ${preview.stats.workoutSessions}.`
              : 'Тренировочные данные: не трогаем.',
            selection.catalogData
              ? `Справочники: упражнений ${preview.stats.exercises}, оборудования ${preview.stats.equipment}, фото ${preview.stats.exercisePhotos + preview.stats.equipmentPhotos}.`
              : 'Справочники: не трогаем.',
            selection.bodyMeasurements
              ? `Дневник веса: ${preview.stats.bodyMeasurements} записей.`
              : 'Дневник веса: сохраняем.',
            'Профиль и настройки сохраняются.',
          ];

    Alert.alert('Подтвердите действие', lines.join('\n\n'), [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Выполнить',
        style: 'destructive',
        onPress: () => {
          void run();
        },
      },
    ]);
  }

  async function run() {
    setBusy(true);
    setMessage(null);
    setResult(null);
    try {
      const next = await runPrepareTestDatabase(db, { mode, selection });
      setResult(next);
      setPreview(await buildPreparePreview(db));
      setMessage('Готово.');
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ title: 'Загрузить каталог' }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Загрузка встроенного списка упражнений и тренажёров. Можно только добавить/обновить
          карточки или сначала полностью очистить выбранные данные.
        </Text>

        <SegmentedButtons
          value={mode}
          onValueChange={(value) => setMode(value as PrepareMode)}
          buttons={[
            { value: 'import_only', label: 'Только импорт' },
            { value: 'clean_and_import', label: 'Очистить + импорт' },
          ]}
        />

        {mode === 'clean_and_import' ? (
          <View style={styles.block}>
            <Text variant="titleMedium" style={{ color: palette.text }}>
              Что очистить перед загрузкой
            </Text>
            <Checkbox.Item
              label="Программы, циклы, календарь, сессии, подходы, кардио"
              status={selection.trainingData ? 'checked' : 'unchecked'}
              onPress={() =>
                setSelection((current) => ({
                  ...current,
                  trainingData: !current.trainingData,
                }))
              }
            />
            <Checkbox.Item
              label="Справочники упражнений и оборудования (+ их фото)"
              status={selection.catalogData ? 'checked' : 'unchecked'}
              onPress={() =>
                setSelection((current) => ({
                  ...current,
                  catalogData: !current.catalogData,
                }))
              }
            />
            <Checkbox.Item
              label="Дневник веса"
              status={selection.bodyMeasurements ? 'checked' : 'unchecked'}
              onPress={() =>
                setSelection((current) => ({
                  ...current,
                  bodyMeasurements: !current.bodyMeasurements,
                }))
              }
            />
          </View>
        ) : null}

        {preview ? (
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text variant="titleMedium" style={{ color: palette.text }}>
              Сейчас в базе
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Программ: ${preview.stats.programs} · версий: ${preview.stats.programVersions}`}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Циклов: ${preview.stats.planningCycles} · слотов: ${preview.stats.scheduledWorkouts}`}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Сессий: ${preview.stats.workoutSessions} · подходов: ${preview.stats.strengthSets} · кардио: ${preview.stats.cardioSessions}`}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Упражнений: ${preview.stats.exercises} · оборудования: ${preview.stats.equipment}`}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Фото: ${preview.stats.exercisePhotos + preview.stats.equipmentPhotos} · открытых сессий: ${preview.stats.openSessions}`}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Каталог: ${preview.catalogExercises} упр. / ${preview.catalogEquipment} обор.`}
            </Text>
          </View>
        ) : (
          <Text style={{ color: palette.textMuted }}>Загрузка сводки…</Text>
        )}

        <Button mode="contained" loading={busy} disabled={busy || !preview} onPress={confirmRun}>
          Выполнить
        </Button>
        <Button mode="outlined" disabled={busy} onPress={() => void load()}>
          Обновить сводку
        </Button>

        {result ? (
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text variant="titleMedium" style={{ color: palette.text }}>
              Результат
            </Text>
            {result.cleanup ? (
              <Text style={{ color: palette.textMuted }}>
                {`Очистка: ${result.cleanup.categories.join('; ') || 'пусто'}. Фото-метаданных: ${result.cleanup.deletedPhotoRows}.`}
              </Text>
            ) : (
              <Text style={{ color: palette.textMuted }}>Очистка не выполнялась.</Text>
            )}
            <Text style={{ color: palette.text }}>
              {`Упражнения: +${result.imported.exercisesCreated} / обновлено ${result.imported.exercisesUpdated}`}
            </Text>
            <Text style={{ color: palette.text }}>
              {`Оборудование: +${result.imported.equipmentCreated} / обновлено ${result.imported.equipmentUpdated}`}
            </Text>
            <Text style={{ color: palette.text }}>
              {`Связей создано: ${result.imported.linksCreated}`}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Мест пропущено (нет модели): ${result.imported.placesSkipped}`}
            </Text>
            <Text style={{ color: palette.textMuted }}>
              {`Пропусков импорта: ${result.imported.importSkips.length}`}
            </Text>
            {result.imported.importSkips.slice(0, 8).map((skip) => (
              <Text key={`${skip.key}:${skip.reason}`} style={{ color: palette.warning }}>
                {`${skip.key}: ${skip.reason}`}
              </Text>
            ))}
            {result.imported.unmappedMuscles.length > 0 ? (
              <Text style={{ color: palette.warning }}>
                {`Несопоставленные мышцы: ${result.imported.unmappedMuscles.join(', ')}`}
              </Text>
            ) : null}
            <Text style={{ color: palette.textMuted }}>
              {`После: упражнений ${result.statsAfter.exercises}, оборудования ${result.statsAfter.equipment}`}
            </Text>
          </View>
        ) : null}

        {message ? (
          <Text
            variant="bodyMedium"
            style={{ color: message === 'Готово.' ? palette.success : palette.error }}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, padding: 16, paddingBottom: 40 },
  block: { gap: 4 },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    padding: 14,
  },
});
