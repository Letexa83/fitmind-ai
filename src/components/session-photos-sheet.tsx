import { useCallback, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { Button, SegmentedButtons, Text } from 'react-native-paper';
import { useSQLiteContext } from 'expo-sqlite';

import { PhotoGalleryEditor } from '@/components/photo-gallery-editor';
import { listEquipmentPhotos } from '@/database/repositories/equipment-photos-repository';
import { listExercisePhotos } from '@/database/repositories/exercise-photos-repository';
import type { EquipmentPhoto, ExercisePhoto } from '@/domain/media/schemas';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { errorMessage } from '@/utils/error-message';

type SessionPhotosSheetProps = {
  visible: boolean;
  exerciseId: string;
  exerciseName: string;
  equipmentId: string | null;
  equipmentName: string | null;
  editable?: boolean;
  onClose: () => void;
};

export function SessionPhotosSheet({
  visible,
  exerciseId,
  exerciseName,
  equipmentId,
  equipmentName,
  editable = true,
  onClose,
}: SessionPhotosSheetProps) {
  const db = useSQLiteContext();
  const { palette } = useResolvedTheme();
  const [tab, setTab] = useState<'exercise' | 'equipment'>('exercise');
  const [exercisePhotos, setExercisePhotos] = useState<ExercisePhoto[]>([]);
  const [equipmentPhotos, setEquipmentPhotos] = useState<EquipmentPhoto[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setExercisePhotos(await listExercisePhotos(db, exerciseId));
      setEquipmentPhotos(
        equipmentId ? await listEquipmentPhotos(db, equipmentId) : [],
      );
      setMessage(null);
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }, [db, equipmentId, exerciseId]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => {
        void load();
      }}>
      <View style={[styles.screen, { backgroundColor: palette.background }]}>
        <Text variant="titleLarge" style={{ color: palette.text }}>
          Фотографии
        </Text>
        <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
          {exerciseName}
          {equipmentName ? ` · ${equipmentName}` : ''}
        </Text>

        <SegmentedButtons
          value={tab}
          onValueChange={(value) => setTab(value as 'exercise' | 'equipment')}
          buttons={[
            { value: 'exercise', label: 'Упражнение' },
            {
              value: 'equipment',
              label: 'Тренажёр',
              disabled: !equipmentId,
            },
          ]}
        />

        {tab === 'exercise' ? (
          <PhotoGalleryEditor
            owner={{ kind: 'exercise', ownerId: exerciseId, photos: exercisePhotos }}
            editable={editable}
            onChanged={load}
          />
        ) : equipmentId ? (
          <PhotoGalleryEditor
            owner={{ kind: 'equipment', ownerId: equipmentId, photos: equipmentPhotos }}
            editable={editable}
            onChanged={load}
          />
        ) : (
          <Text variant="bodyMedium" style={{ color: palette.textMuted }}>
            Для этого упражнения тренажёр не выбран.
          </Text>
        )}

        {message ? (
          <Text variant="bodyMedium" style={{ color: palette.error }}>
            {message}
          </Text>
        ) : null}

        <Button mode="contained" onPress={onClose}>
          Вернуться к тренировке
        </Button>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 12,
    padding: 16,
    paddingTop: 48,
  },
});
