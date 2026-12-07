import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Menu, Text } from 'react-native-paper';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExercisePicker } from '@/components/exercise-picker';
import type { Exercise } from '@/domain/exercises/schemas';
import { addExerciseToDraftDay } from '@/features/programs/draft-days';
import {
  buildPlanParams,
  emptyPlanParamForm,
} from '@/features/programs/plan-param-form';
import { addExerciseToSession } from '@/features/workout/add-exercise-to-session';
import { replaceWorkoutExercise } from '@/features/workout/replace-and-skip';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { useExercisePickerStore } from '@/stores/exercise-picker-store';
import { errorMessage } from '@/utils/error-message';
import { appHref, oneParam } from '@/utils/route-params';

type PickScenario = 'program_add' | 'session_add' | 'session_replace';

function resolveScenario(raw: string | null): PickScenario {
  if (raw === 'session_replace' || raw === 'session_add' || raw === 'program_add') {
    return raw;
  }
  return 'session_add';
}

/**
 * Полноэкранный подбор упражнений (программа / тренировка / замена).
 * Редактор программы и экран сессии остаются в стеке — черновики и таймер не сбрасываются.
 */
export default function ExercisePickScreen() {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    scenario?: string | string[];
    templateId?: string | string[];
    sessionId?: string | string[];
    replaceItemId?: string | string[];
    subtitle?: string | string[];
  }>();

  const scenario = resolveScenario(oneParam(params.scenario));
  const templateId = oneParam(params.templateId);
  const sessionId = oneParam(params.sessionId);
  const replaceItemId = oneParam(params.replaceItemId);
  const subtitle = oneParam(params.subtitle);
  const mode = scenario === 'session_replace' ? 'single' : 'multi';
  const [message, setMessage] = useState<string | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const submittingRef = useRef(false);
  const clearSelected = useExercisePickerStore((state) => state.clearSelected);

  function openCreateExercise(prefillName?: string) {
    setCreateMenuOpen(false);
    const name = prefillName?.trim() ? encodeURIComponent(prefillName.trim()) : '';
    router.push(
      appHref(
        `/exercises/new?returnTo=back&scenario=${scenario}&autoSelect=1${
          name ? `&namePrefill=${name}` : ''
        }`,
      ),
    );
  }

  function openCreateEquipment() {
    setCreateMenuOpen(false);
    router.push(appHref('/equipment/new?returnTo=back'));
  }

  async function addToProgram(exercises: Exercise[]) {
    if (!templateId || submittingRef.current || exercises.length === 0) {
      return;
    }
    submittingRef.current = true;
    setMessage(null);
    try {
      for (const exercise of exercises) {
        const paramsPlan = buildPlanParams(exercise, emptyPlanParamForm(exercise));
        await addExerciseToDraftDay(db, templateId, {
          exerciseId: exercise.id,
          equipmentId: null,
          params: paramsPlan,
        });
      }
      clearSelected('program_add');
      router.back();
    } catch (error) {
      setMessage(errorMessage(error));
      submittingRef.current = false;
    }
  }

  async function addToSession(exercises: Exercise[]) {
    if (!sessionId || submittingRef.current || exercises.length === 0) {
      return;
    }
    submittingRef.current = true;
    setMessage(null);
    try {
      for (const exercise of exercises) {
        await addExerciseToSession(db, { sessionId, exerciseId: exercise.id });
      }
      clearSelected('session_add');
      router.replace(appHref(`/workout/${sessionId}`));
    } catch (error) {
      setMessage(errorMessage(error));
      submittingRef.current = false;
    }
  }

  async function replaceOne(exercise: Exercise) {
    if (!sessionId || !replaceItemId || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setMessage(null);
    try {
      await replaceWorkoutExercise(db, {
        workoutItemId: replaceItemId,
        newExerciseId: exercise.id,
      });
      clearSelected('session_replace');
      router.replace(appHref(`/workout/${sessionId}`));
    } catch (error) {
      setMessage(errorMessage(error));
      submittingRef.current = false;
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top + 56}>
      <Stack.Screen
        options={{
          title: 'Подбор упражнений',
          headerBackTitle: 'Назад',
          headerRight: () => (
            <Menu
              visible={createMenuOpen}
              onDismiss={() => setCreateMenuOpen(false)}
              anchor={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Создать"
                  onPress={() => setCreateMenuOpen(true)}
                  hitSlop={8}
                  style={styles.headerBtn}>
                  <MaterialCommunityIcons name="plus" size={26} color={palette.primary} />
                </Pressable>
              }>
              <Menu.Item title="Создать упражнение" onPress={() => openCreateExercise()} />
              <Menu.Item title="Создать тренажёр" onPress={openCreateEquipment} />
            </Menu>
          ),
        }}
      />
      <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}
        <ExercisePicker
          scenario={scenario}
          mode={mode}
          subtitle={subtitle}
          confirmLabel="Добавить упражнения"
          allowCreate
          onCreateExercise={openCreateExercise}
          onConfirmMulti={
            scenario === 'program_add'
              ? (items) => void addToProgram(items)
              : scenario === 'session_add'
                ? (items) => void addToSession(items)
                : undefined
          }
          onSelect={scenario === 'session_replace' ? (item) => void replaceOne(item) : undefined}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, gap: 6, paddingHorizontal: 12, paddingTop: 4 },
  headerBtn: { marginRight: 4, padding: 4 },
});
