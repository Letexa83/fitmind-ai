import { useMemo, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Button, SegmentedButtons, Text, TextInput } from 'react-native-paper';

import type { AppSettings } from '@/domain/settings/schemas';
import {
  EMPTY_REST_POLICY,
  resolveRestSettings,
  type RestPolicy,
} from '@/domain/workout/rest-policy';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';

type ProgramRestPolicySectionProps = {
  value: RestPolicy | null;
  appSettings: AppSettings;
  editable: boolean;
  busy?: boolean;
  onSave: (policy: RestPolicy | null) => void;
};

function secondsMode(value: number | null): 'inherit' | 'custom' {
  return value === null ? 'inherit' : 'custom';
}

function policyKey(value: RestPolicy | null): string {
  if (!value) {
    return 'null';
  }
  return `${value.autoStartRestTimer}:${value.workingRestSeconds}:${value.warmupRestSeconds}`;
}

function ProgramRestPolicyEditor({
  initial,
  appSettings,
  editable,
  busy,
  onSave,
}: {
  initial: RestPolicy;
  appSettings: AppSettings;
  editable: boolean;
  busy: boolean;
  onSave: (policy: RestPolicy | null) => void;
}) {
  const { palette } = useResolvedTheme();
  const [draft, setDraft] = useState<RestPolicy>(initial);
  const [workingText, setWorkingText] = useState(
    initial.workingRestSeconds !== null ? String(initial.workingRestSeconds) : '',
  );
  const [warmupText, setWarmupText] = useState(
    initial.warmupRestSeconds !== null ? String(initial.warmupRestSeconds) : '',
  );

  const resolved = useMemo(
    () =>
      resolveRestSettings({
        app: appSettings,
        program: draft,
        exercise: null,
        session: null,
        setType: 'WORKING',
        isLastPlannedWorkingSet: false,
      }),
    [appSettings, draft],
  );

  function commit() {
    let workingRestSeconds: number | null = null;
    let warmupRestSeconds: number | null = null;
    if (secondsMode(draft.workingRestSeconds) === 'custom') {
      const parsed = Number.parseInt(workingText, 10);
      if (!Number.isFinite(parsed) || parsed < 15 || parsed > 3600) {
        throw new Error('Рабочий отдых: от 15 до 3600 секунд.');
      }
      workingRestSeconds = parsed;
    }
    if (secondsMode(draft.warmupRestSeconds) === 'custom') {
      const parsed = Number.parseInt(warmupText, 10);
      if (!Number.isFinite(parsed) || parsed < 15 || parsed > 3600) {
        throw new Error('Разминочный отдых: от 15 до 3600 секунд.');
      }
      warmupRestSeconds = parsed;
    }
    const next: RestPolicy = {
      autoStartRestTimer: draft.autoStartRestTimer,
      workingRestSeconds,
      warmupRestSeconds,
    };
    if (
      next.autoStartRestTimer === null &&
      next.workingRestSeconds === null &&
      next.warmupRestSeconds === null
    ) {
      onSave(null);
      return;
    }
    onSave(next);
  }

  return (
    <View style={[styles.card, { borderColor: palette.border, backgroundColor: palette.card }]}>
      <Text variant="titleSmall" style={{ color: palette.text }}>
        Отдых между подходами
      </Text>
      <Text variant="bodySmall" style={{ color: palette.textMuted }}>
        {`Сейчас применяется: раб. ${resolved.workingRestSeconds} с · разм. ${resolved.warmupRestSeconds} с · автозапуск ${resolved.autoStart ? 'вкл.' : 'выкл.'}`}
      </Text>

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        Автозапуск таймера
      </Text>
      <SegmentedButtons
        value={
          draft.autoStartRestTimer === null
            ? 'inherit'
            : draft.autoStartRestTimer
              ? 'on'
              : 'off'
        }
        onValueChange={(value) => {
          if (!editable) {
            return;
          }
          setDraft((prev) => ({
            ...prev,
            autoStartRestTimer: value === 'inherit' ? null : value === 'on',
          }));
        }}
        buttons={[
          { value: 'inherit', label: 'Как в общих', disabled: !editable },
          { value: 'on', label: 'Вкл.', disabled: !editable },
          { value: 'off', label: 'Выкл.', disabled: !editable },
        ]}
      />

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        После рабочего подхода
      </Text>
      <SegmentedButtons
        value={secondsMode(draft.workingRestSeconds)}
        onValueChange={(value) => {
          if (!editable) {
            return;
          }
          if (value === 'inherit') {
            setDraft((prev) => ({ ...prev, workingRestSeconds: null }));
            setWorkingText('');
          } else {
            const seed = draft.workingRestSeconds ?? appSettings.defaultRestSeconds;
            setDraft((prev) => ({ ...prev, workingRestSeconds: seed }));
            setWorkingText(String(seed));
          }
        }}
        buttons={[
          { value: 'inherit', label: 'Общие', disabled: !editable },
          { value: 'custom', label: 'Своё', disabled: !editable },
        ]}
      />
      {draft.workingRestSeconds !== null ? (
        <TextInput
          mode="outlined"
          dense
          label="Секунды"
          keyboardType="number-pad"
          value={workingText}
          editable={editable}
          onChangeText={(text) => setWorkingText(text.replace(/\D/g, ''))}
          style={{ backgroundColor: palette.background }}
        />
      ) : null}

      <Text variant="labelLarge" style={{ color: palette.textMuted }}>
        После разминки
      </Text>
      <SegmentedButtons
        value={secondsMode(draft.warmupRestSeconds)}
        onValueChange={(value) => {
          if (!editable) {
            return;
          }
          if (value === 'inherit') {
            setDraft((prev) => ({ ...prev, warmupRestSeconds: null }));
            setWarmupText('');
          } else {
            const seed = draft.warmupRestSeconds ?? appSettings.defaultWarmupRestSeconds;
            setDraft((prev) => ({ ...prev, warmupRestSeconds: seed }));
            setWarmupText(String(seed));
          }
        }}
        buttons={[
          { value: 'inherit', label: 'Общие', disabled: !editable },
          { value: 'custom', label: 'Своё', disabled: !editable },
        ]}
      />
      {draft.warmupRestSeconds !== null ? (
        <TextInput
          mode="outlined"
          dense
          label="Секунды"
          keyboardType="number-pad"
          value={warmupText}
          editable={editable}
          onChangeText={(text) => setWarmupText(text.replace(/\D/g, ''))}
          style={{ backgroundColor: palette.background }}
        />
      ) : null}

      {editable ? (
        <Button
          mode="outlined"
          disabled={busy}
          onPress={() => {
            try {
              commit();
            } catch (error) {
              Alert.alert(
                'Проверьте значения',
                error instanceof Error ? error.message : 'Не удалось сохранить.',
              );
            }
          }}>
          Сохранить отдых программы
        </Button>
      ) : (
        <Text variant="bodySmall" style={{ color: palette.textMuted }}>
          Чтобы изменить — создайте черновик («Редактировать»).
        </Text>
      )}
    </View>
  );
}

export function ProgramRestPolicySection({
  value,
  appSettings,
  editable,
  busy = false,
  onSave,
}: ProgramRestPolicySectionProps) {
  const initial = value ?? EMPTY_REST_POLICY;
  return (
    <ProgramRestPolicyEditor
      key={policyKey(value)}
      initial={initial}
      appSettings={appSettings}
      editable={editable}
      busy={busy}
      onSave={onSave}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
});
