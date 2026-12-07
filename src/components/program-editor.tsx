import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { DateInput } from '@/components/date-input';
import { EntityPhotoThumb } from '@/components/entity-photo-thumb';
import { FormField } from '@/components/form-field';
import { ProgramRestPolicySection } from '@/components/program-rest-policy-section';
import { PublishSyncDialog } from '@/components/publish-sync-dialog';
import { TemplateItemDialog } from '@/components/template-item-dialog';
import { getExercise } from '@/database/repositories/exercises-repository';
import {
  mapExercisePhotoThumbs,
  type EntityPhotoThumbInfo,
} from '@/database/repositories/photo-thumbs-repository';
import { getProgram } from '@/database/repositories/programs-repository';
import {
  getDraftProgramVersion,
  getLatestPublishedProgramVersion,
  getProgramVersionTree,
  updateDraftProgramVersion,
} from '@/database/repositories/program-versions-repository';
import { getAppSettings } from '@/database/repositories/settings-repository';
import type { AppSettings } from '@/domain/settings/schemas';
import type { RestPolicy } from '@/domain/workout/rest-policy';
import { PROGRAM_SCHEDULE_MODE_LABEL } from '@/domain/programs/constants';
import type {
  Program,
  ProgramVersionTree,
  WorkoutTemplateItem,
} from '@/domain/programs/schemas';
import {
  activateProgram,
  copyPublishedProgramAsDraft,
} from '@/features/programs/program-lifecycle';
import { discardProgramDraft } from '@/features/programs/program-admin';
import { updateProgramMeta } from '@/features/programs/update-program-meta';
import {
  addProgramDay,
  assignTemplateWeekdays,
  removeDraftDayItem,
  removeProgramDay,
  renameProgramDay,
} from '@/features/programs/draft-days';
import { describePlanParams } from '@/features/programs/describe-plan-params';
import { resolvePlanningHorizonDays } from '@/features/schedule/horizon-plan';
import { weekdayShortLabel } from '@/features/schedule/local-dates';
import { advanceFloatingQueue } from '@/features/schedule/schedule-floating';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useExercisePickerStore } from '@/stores/exercise-picker-store';
import { errorMessage } from '@/utils/error-message';
import { appHref } from '@/utils/route-params';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

type ItemTarget = {
  templateId: string;
  item: WorkoutTemplateItem | null;
};

type ProgramEditorProps = {
  programId: string;
};

export function ProgramEditor({ programId }: ProgramEditorProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [program, setProgram] = useState<Program | null>(null);
  const [draftTree, setDraftTree] = useState<ProgramVersionTree | null>(null);
  const [publishedTree, setPublishedTree] = useState<ProgramVersionTree | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dayName, setDayName] = useState('');
  const [dayWeekdays, setDayWeekdays] = useState<number[]>([]);
  const [itemTarget, setItemTarget] = useState<ItemTarget | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [startDraft, setStartDraft] = useState<string | null>(null);
  const [durationDraft, setDurationDraft] = useState('');
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null);
  const [iconByExerciseId, setIconByExerciseId] = useState<Record<string, string | null>>({});
  const [thumbByExerciseId, setThumbByExerciseId] = useState<
    Record<string, EntityPhotoThumbInfo>
  >({});

  const load = useCallback(async () => {
    setAppSettings(await getAppSettings(db));
    const current = await getProgram(db, programId);
    setProgram(current);
    if (!current) {
      setDraftTree(null);
      setPublishedTree(null);
      setIconByExerciseId({});
      setThumbByExerciseId({});
      setLoaded(true);
      return;
    }
    setNameDraft(current.name);
    setStartDraft(current.startDate);
    setDurationDraft(
      current.durationDays !== null
        ? String(current.durationDays)
        : current.cycleLengthWeeks !== null
          ? String(current.cycleLengthWeeks * 7)
          : '',
    );
    const draft = await getDraftProgramVersion(db, programId);
    const published = await getLatestPublishedProgramVersion(db, programId);
    const nextDraft = draft ? await getProgramVersionTree(db, draft.id) : null;
    const nextPublished = published ? await getProgramVersionTree(db, published.id) : null;
    setDraftTree(nextDraft);
    setPublishedTree(nextPublished);
    const treeForIcons = nextDraft ?? nextPublished;
    const iconMap: Record<string, string | null> = {};
    const exerciseIds = [
      ...new Set(
        (treeForIcons?.templates ?? []).flatMap((template) =>
          template.items.map((item) => item.exerciseId),
        ),
      ),
    ];
    await Promise.all(
      exerciseIds.map(async (exerciseId) => {
        const exercise = await getExercise(db, exerciseId);
        iconMap[exerciseId] = exercise?.iconKey ?? null;
      }),
    );
    setIconByExerciseId(iconMap);
    setThumbByExerciseId(await mapExercisePhotoThumbs(db, exerciseIds));
    setLoaded(true);
  }, [db, programId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void load().catch((error: unknown) => {
        if (!cancelled) {
          setLoaded(true);
          setMessage(errorMessage(error));
        }
      });
      return () => {
        cancelled = true;
      };
    }, [load]),
  );

  const tree = draftTree ?? publishedTree;
  const editable = draftTree !== null;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await load();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) {
    return (
      <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
        Загрузка программы…
      </Text>
    );
  }

  if (!program) {
    return (
      <View style={styles.block}>
        <Text variant="bodyLarge" style={{ color: palette.textMuted }}>
          Программа не найдена.
        </Text>
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
      </View>
    );
  }

  const horizonDays = resolvePlanningHorizonDays(program);

  return (
    <View style={styles.block}>
      <Stack.Screen options={{ title: program.name }} />
      <FormField
        label="Название программы"
        value={nameDraft}
        onChangeText={setNameDraft}
        autoCapitalize="sentences"
        editable={!program.isArchived && !busy}
      />
      <DateInput
        label="Дата старта"
        value={startDraft}
        onChange={setStartDraft}
        optional
        disabled={program.isArchived || busy}
        helperText="С этой даты календарь начнёт создавать тренировки."
      />
      <FormField
        label="Длительность программы, дней"
        value={durationDraft}
        onChangeText={(value) => setDurationDraft(value.replace(/\D/g, ''))}
        keyboardType="numeric"
        editable={!program.isArchived && !busy}
        helperText={`Сколько дней заполнять календарь. Сейчас горизонт: ${horizonDays} дн.`}
      />
      <Button
        mode="outlined"
        disabled={busy || program.isArchived}
        onPress={() =>
          void run(async () => {
            const trimmedDuration = durationDraft.trim();
            let durationDays: number | null = null;
            if (trimmedDuration.length > 0) {
              durationDays = Number(trimmedDuration);
              if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 730) {
                throw new Error('Длительность: целое число дней от 1 до 730.');
              }
            }
            await updateProgramMeta(db, program.id, {
              name: nameDraft,
              startDate: startDraft,
              durationDays,
            });
          })
        }>
        Сохранить название и сроки
      </Button>
      <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
        {PROGRAM_SCHEDULE_MODE_LABEL[program.scheduleMode]}
        {program.isActive ? ' · активная' : ' · не активная'}
      </Text>

      {appSettings && tree ? (
        <ProgramRestPolicySection
          value={tree.version.restPolicy}
          appSettings={appSettings}
          editable={editable}
          busy={busy}
          onSave={(policy: RestPolicy | null) => {
            void run(async () => {
              if (!draftTree) {
                throw new Error('Сначала создайте черновик программы.');
              }
              await updateDraftProgramVersion(db, {
                ...draftTree.version,
                restPolicy: policy,
              });
            });
          }}
        />
      ) : null}
      {program.scheduleMode === 'floating' ? (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          {`Очередь: ${program.sequencePosition}. Цель — ${program.targetWorkoutsPerWeek} в неделю. Даты плавающего графика сами не создаются — назначьте их в календаре или на экране «Сегодня».`}
        </Text>
      ) : (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          Дни недели задают календарь. При публикации можно обновить будущие слоты до новой версии.
        </Text>
      )}
      {draftTree && publishedTree ? (
        <Text variant="bodySmall" style={{ color: palette.warning }}>
          Есть неопубликованные изменения. В календаре пока последняя опубликованная версия.
        </Text>
      ) : null}
      {draftTree && !publishedTree ? (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          Черновик ещё не публиковался. После публикации можно обновить календарь.
        </Text>
      ) : null}

      <View style={styles.row}>
        {!program.isActive ? (
          <Button
            mode="contained"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                const result = await activateProgram(db, program.id);
                setMessage(result.message);
              })
            }>
            Сделать активной
          </Button>
        ) : null}
        {draftTree ? (
          <>
            <Button mode="contained" disabled={busy} onPress={() => setPublishOpen(true)}>
              {publishedTree ? 'Опубликовать изменения' : 'Опубликовать'}
            </Button>
            {publishedTree ? (
              <Button
                mode="outlined"
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    await discardProgramDraft(db, program.id);
                  })
                }>
                Отменить черновик
              </Button>
            ) : null}
          </>
        ) : (
          <Button
            mode="outlined"
            disabled={busy}
            onPress={() => void run(() => copyPublishedProgramAsDraft(db, program.id).then(() => undefined))}>
            Редактировать
          </Button>
        )}
        {program.scheduleMode === 'floating' && program.isActive ? (
          <Button
            mode="outlined"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await advanceFloatingQueue(db, program.id);
              })
            }>
            Следующий день очереди
          </Button>
        ) : null}
      </View>

      <PublishSyncDialog
        visible={publishOpen}
        programId={program.id}
        onDismiss={() => setPublishOpen(false)}
        onPublished={() => {
          void load();
          setMessage('Версия опубликована. Календарь обновлён по выбранному режиму.');
        }}
      />

      {tree?.templates.map((template) => (
        <View key={template.id} style={[styles.day, { borderColor: palette.border, backgroundColor: palette.card }]}>
          {editable ? (
            <TextInput
              mode="outlined"
              label="Название дня"
              defaultValue={template.name}
              key={`${template.id}-${template.name}`}
              onEndEditing={(event) => {
                const nextName = event.nativeEvent.text;
                if (nextName.trim() === template.name) {
                  return;
                }
                void run(() => renameProgramDay(db, template.id, nextName).then(() => undefined));
              }}
            />
          ) : (
            <Text variant="titleMedium" style={{ color: palette.text }}>
              {template.name}
            </Text>
          )}
          {program.scheduleMode === 'fixed_weekly' ? (
            <View style={styles.row}>
              {WEEKDAYS.map((weekday) => {
                const selected = template.weekdays.includes(weekday);
                return (
                  <Pressable
                    key={weekday}
                    accessibilityRole="button"
                    accessibilityLabel={`${weekdayShortLabel(weekday)}, ${selected ? 'выбран' : 'не выбран'}`}
                    disabled={!editable || busy}
                    onPress={() => {
                      const next = selected
                        ? template.weekdays.filter((day) => day !== weekday)
                        : [...template.weekdays, weekday];
                      void run(() => assignTemplateWeekdays(db, template.id, next).then(() => undefined));
                    }}
                    style={[
                      styles.weekday,
                      {
                        backgroundColor: selected ? palette.primary : palette.background,
                        borderColor: palette.border,
                      },
                    ]}>
                    <Text style={{ color: selected ? palette.onPrimary : palette.text }}>
                      {weekdayShortLabel(weekday)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {template.items.map((item) => (
            <View key={item.id} style={styles.item}>
              <EntityPhotoThumb
                relativePath={thumbByExerciseId[item.exerciseId]?.relativePath ?? null}
                photoCount={thumbByExerciseId[item.exerciseId]?.photoCount ?? 0}
                iconKey={iconByExerciseId[item.exerciseId] ?? null}
                size="compact"
              />
              <View style={styles.itemText}>
                <Text variant="bodyLarge" style={{ color: palette.text }} numberOfLines={2}>
                  {item.exerciseNameSnapshot}
                </Text>
                <Text variant="bodySmall" style={{ color: palette.textMuted }}>
                  {describePlanParams(item.params)}
                </Text>
              </View>
              {editable ? (
                <View style={styles.row}>
                  <Button compact onPress={() => setItemTarget({ templateId: template.id, item })}>
                    Изменить
                  </Button>
                  <Button
                    compact
                    onPress={() =>
                      void run(() => removeDraftDayItem(db, item.id))
                    }>
                    Удалить
                  </Button>
                </View>
              ) : null}
            </View>
          ))}
          {template.items.length === 0 ? (
            <Text variant="bodySmall" style={{ color: palette.textMuted }}>
              В этом дне пока нет упражнений.
            </Text>
          ) : null}
          {editable ? (
            <View style={styles.row}>
              <Button
                mode="outlined"
                disabled={busy}
                onPress={() => {
                  useExercisePickerStore.getState().clearSelected('program_add');
                  const dayLabel = template.name;
                  const programLabel = program?.name ?? 'Программа';
                  router.push(
                    appHref(
                      `/exercises/pick?scenario=program_add&templateId=${template.id}&subtitle=${encodeURIComponent(`${programLabel} • ${dayLabel}`)}`,
                    ),
                  );
                }}>
                Добавить упражнения
              </Button>
              <Button
                mode="text"
                disabled={busy}
                textColor={palette.error}
                onPress={() =>
                  Alert.alert('Удалить день?', template.name, [
                    { text: 'Оставить', style: 'cancel' },
                    {
                      text: 'Удалить',
                      style: 'destructive',
                      onPress: () => {
                        void run(() => removeProgramDay(db, template.id));
                      },
                    },
                  ])
                }>
                Удалить день
              </Button>
            </View>
          ) : null}
        </View>
      ))}

      {tree && tree.templates.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          Добавьте хотя бы один тренировочный день, затем опубликуйте программу.
        </Text>
      ) : null}

      {editable ? (
        <View style={[styles.day, { borderColor: palette.border }]}>
          <Text variant="titleSmall" style={{ color: palette.text }}>
            Новый день
          </Text>
          <TextInput
            mode="outlined"
            label="Название"
            value={dayName}
            onChangeText={setDayName}
          />
          {program.scheduleMode === 'fixed_weekly' ? (
            <View style={styles.row}>
              {WEEKDAYS.map((weekday) => {
                const selected = dayWeekdays.includes(weekday);
                return (
                  <Pressable
                    key={weekday}
                    accessibilityRole="button"
                    accessibilityLabel={`${weekdayShortLabel(weekday)}, ${selected ? 'выбран' : 'не выбран'}`}
                    onPress={() =>
                      setDayWeekdays((current) =>
                        current.includes(weekday)
                          ? current.filter((day) => day !== weekday)
                          : [...current, weekday],
                      )
                    }
                    style={[
                      styles.weekday,
                      {
                        backgroundColor: selected ? palette.primary : palette.background,
                        borderColor: palette.border,
                      },
                    ]}>
                    <Text style={{ color: selected ? palette.onPrimary : palette.text }}>
                      {weekdayShortLabel(weekday)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <Button
            mode="contained"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                if (!draftTree) {
                  return;
                }
                await addProgramDay(db, draftTree.version.id, {
                  name: dayName,
                  weekdays: dayWeekdays,
                });
                setDayName('');
                setDayWeekdays([]);
              })
            }>
            Добавить день
          </Button>
        </View>
      ) : null}

      {message ? (
        <Text variant="bodyMedium" style={{ color: palette.error }}>
          {message}
        </Text>
      ) : null}
      <TemplateItemDialog
        templateId={itemTarget?.templateId ?? null}
        editing={itemTarget?.item ?? null}
        onDismiss={() => setItemTarget(null)}
        onSaved={() => {
          setItemTarget(null);
          void run(async () => undefined);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  day: {
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  weekday: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 40,
    minWidth: 40,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  item: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
});
