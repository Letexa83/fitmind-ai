import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, IconButton, Snackbar, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DemoNotice } from '@/components/demo-notice';
import { SectionCard } from '@/components/section-card';
import {
  demoCoach,
  demoDayStatusLabel,
  demoPlannedWorkout,
  demoWeekActivity,
  demoWeekStatuses,
  type DemoDayStatus,
} from '@/features/today/demo-today';
import { palette } from '@/theme/palette';
import { formatLongDate, getCurrentWeek } from '@/utils/calendar';

const statusColor: Record<DemoDayStatus, string> = {
  completed: palette.success,
  planned: palette.primary,
  missed: palette.warning,
  empty: palette.textMuted,
};

export default function TodayScreen() {
  const insets = useSafeAreaInsets();
  const [snackbarVisible, setSnackbarVisible] = useState(false);
  const today = useMemo(() => new Date(), []);
  const week = useMemo(() => getCurrentWeek(today), [today]);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 8, paddingBottom: 24 },
        ]}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="headlineMedium" style={styles.title}>
              FitMind AI
            </Text>
            <Text variant="bodyLarge" style={styles.date}>
              {formatLongDate(today)}
            </Text>
          </View>
          <IconButton
            accessibilityLabel="Настройки"
            icon="cog-outline"
            iconColor={palette.text}
            mode="contained"
            onPress={() => router.push('/settings')}
            size={24}
            style={styles.settingsButton}
          />
        </View>

        <DemoNotice />

        <SectionCard title="Запланированная тренировка">
          <Text variant="bodyLarge" style={styles.value}>
            {demoPlannedWorkout.programName}
          </Text>
          <Text variant="labelLarge" style={styles.muted}>
            Упражнения
          </Text>
          {demoPlannedWorkout.exercises.map((exercise) => (
            <Text key={exercise} variant="bodyLarge" style={styles.value}>
              {`• ${exercise}`}
            </Text>
          ))}
        </SectionCard>

        <Button
          contentStyle={styles.startButtonContent}
          mode="contained"
          onPress={() => setSnackbarVisible(true)}
          style={styles.startButton}>
          Начать тренировку
        </Button>

        <SectionCard title="Недельная активность">
          <Text variant="bodyMedium" style={styles.muted}>
            {`Тренировки: ${demoWeekActivity.completedWorkouts} из ${demoWeekActivity.plannedWorkouts}`}
          </Text>
          <Text variant="bodyMedium" style={styles.muted}>
            {`Продолжительность: ${demoWeekActivity.durationMinutes} мин`}
          </Text>
          <Text variant="bodyMedium" style={styles.muted}>
            {`Силовой объём: ${demoWeekActivity.strengthVolumeKg} кг`}
          </Text>
          <Text variant="bodyMedium" style={styles.muted}>
            {`Плавание: ${demoWeekActivity.swimMeters} м`}
          </Text>
          <Text variant="bodyMedium" style={styles.muted}>
            {`Велотренажёр: ${demoWeekActivity.bikeKm} км`}
          </Text>
          <Text variant="bodyMedium" style={styles.muted}>
            {`Последний вес: ${demoWeekActivity.lastWeightKg} кг`}
          </Text>

          <View style={styles.weekRow}>
            {week.map((day, index) => {
              const status = demoWeekStatuses[index] ?? 'empty';
              return (
                <View
                  accessibilityLabel={`${day.label}, ${demoDayStatusLabel[status]}`}
                  key={day.label}
                  style={[styles.weekDay, day.isToday ? styles.weekDayToday : null]}>
                  <Text variant="labelMedium" style={styles.weekLabel}>
                    {day.label}
                  </Text>
                  <Text variant="titleSmall" style={styles.value}>
                    {day.dayNumber}
                  </Text>
                  <View style={[styles.statusDot, { backgroundColor: statusColor[status] }]} />
                  <Text variant="labelSmall" style={{ color: statusColor[status] }}>
                    {demoDayStatusLabel[status]}
                  </Text>
                </View>
              );
            })}
          </View>
        </SectionCard>

        <SectionCard accentColor={palette.ai} title="ИИ-тренер">
          <Text variant="bodyLarge" style={styles.value}>
            {demoCoach.hasNewRecommendation
              ? 'Есть новая рекомендация'
              : 'Новых рекомендаций нет'}
          </Text>
          <Text variant="bodyMedium" style={styles.muted}>
            {demoCoach.summary}
          </Text>
        </SectionCard>
      </ScrollView>

      <Snackbar
        duration={4000}
        onDismiss={() => setSnackbarVisible(false)}
        visible={snackbarVisible}
        wrapperStyle={{ paddingBottom: 8 }}>
        Запись тренировки ещё не реализована. Это демонстрационный экран.
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: palette.background,
    flex: 1,
  },
  content: {
    gap: 16,
    paddingHorizontal: 16,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  title: {
    color: palette.text,
  },
  date: {
    color: palette.textMuted,
  },
  settingsButton: {
    backgroundColor: palette.card,
    height: 48,
    margin: 0,
    width: 48,
  },
  value: {
    color: palette.text,
  },
  muted: {
    color: palette.textMuted,
  },
  startButton: {
    borderRadius: 12,
  },
  startButtonContent: {
    minHeight: 48,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 4,
  },
  weekDay: {
    alignItems: 'center',
    borderRadius: 8,
    flex: 1,
    gap: 2,
    paddingVertical: 6,
  },
  weekDayToday: {
    backgroundColor: '#243044',
  },
  weekLabel: {
    color: palette.textMuted,
  },
  statusDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
});
