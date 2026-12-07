import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { Image } from 'expo-image';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { ExerciseIcon } from '@/components/exercise-icon';
import { useResolvedTheme } from '@/hooks/use-resolved-theme';
import { checkPhotoAvailable, resolvePhotoUri } from '@/services/media/photo-service';

export type EntityPhotoThumbSize = 'compact' | 'expanded';

type EntityPhotoThumbProps = {
  relativePath: string | null;
  photoCount?: number;
  iconKey?: string | null;
  size?: EntityPhotoThumbSize;
  editable?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
};

const SIZE_DP: Record<EntityPhotoThumbSize, number> = {
  compact: 44,
  expanded: 72,
};

/**
 * Миниатюра фото сущности (упражнение / оборудование).
 * При недоступном файле — иконка упражнения или камера (если editable).
 */
export function EntityPhotoThumb({
  relativePath,
  photoCount = 0,
  iconKey = null,
  size = 'compact',
  editable = false,
  onPress,
  accessibilityLabel = 'Фото',
}: EntityPhotoThumbProps) {
  const { palette } = useResolvedTheme();
  const dp = SIZE_DP[size];
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function resolve() {
      if (!relativePath) {
        if (!cancelled) {
          setUri(null);
        }
        return;
      }
      const ok = await checkPhotoAvailable(relativePath);
      if (!cancelled) {
        setUri(ok ? resolvePhotoUri(relativePath) : null);
      }
    }
    void resolve();
    return () => {
      cancelled = true;
    };
  }, [relativePath]);

  const content = uri ? (
    <Image
      source={{ uri }}
      style={{ width: dp, height: dp, borderRadius: 10 }}
      contentFit="cover"
    />
  ) : editable && photoCount === 0 ? (
    <View
      style={[
        styles.fallback,
        {
          width: dp,
          height: dp,
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
      ]}>
      <MaterialCommunityIcons name="camera-outline" size={size === 'expanded' ? 28 : 22} color={palette.textMuted} />
    </View>
  ) : (
    <View
      style={[
        styles.fallback,
        {
          width: dp,
          height: dp,
          backgroundColor: palette.background,
          borderColor: palette.border,
        },
      ]}>
      <ExerciseIcon iconKey={iconKey} size={size === 'expanded' ? 28 : 22} color={palette.primary} />
    </View>
  );

  const badge =
    photoCount > 1 ? (
      <View style={[styles.badge, { backgroundColor: palette.primary }]}>
        <Text variant="labelSmall" style={{ color: palette.onPrimary, fontSize: 10 }}>
          {photoCount > 99 ? '99+' : String(photoCount)}
        </Text>
      </View>
    ) : null;

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={[styles.wrap, { width: dp, height: dp }]}>
        {content}
        {badge}
      </Pressable>
    );
  }

  return (
    <View style={[styles.wrap, { width: dp, height: dp }]}>
      {content}
      {badge}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    position: 'relative',
  },
  fallback: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
  },
  badge: {
    borderRadius: 8,
    minWidth: 18,
    paddingHorizontal: 4,
    paddingVertical: 1,
    position: 'absolute',
    right: 2,
    top: 2,
  },
});
