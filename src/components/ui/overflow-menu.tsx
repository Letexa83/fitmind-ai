import { useState, type ReactNode } from 'react';
import { IconButton, Menu } from 'react-native-paper';

import { useResolvedTheme } from '@/hooks/use-resolved-theme';

export type OverflowMenuItem = {
  key: string;
  title: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Короткая причина недоступности (добавляется к title). */
  disabledReason?: string;
};

type OverflowMenuProps = {
  accessibilityLabel?: string;
  items: readonly OverflowMenuItem[];
};

/** Контекстное меню «⋯» для карточек. */
export function OverflowMenu({
  accessibilityLabel = 'Действия',
  items,
}: OverflowMenuProps) {
  const { palette } = useResolvedTheme();
  const [open, setOpen] = useState(false);

  return (
    <Menu
      visible={open}
      onDismiss={() => setOpen(false)}
      anchor={
        <IconButton
          accessibilityLabel={accessibilityLabel}
          icon="dots-vertical"
          iconColor={palette.textMuted}
          size={22}
          style={{ margin: 0, minHeight: 48, minWidth: 48 }}
          onPress={() => setOpen(true)}
        />
      }>
      {items.map((item) => {
        const title =
          item.disabled && item.disabledReason
            ? `${item.title} · ${item.disabledReason}`
            : item.title;
        return (
          <Menu.Item
            key={item.key}
            disabled={item.disabled}
            onPress={() => {
              setOpen(false);
              if (!item.disabled) {
                item.onPress();
              }
            }}
            title={title}
            titleStyle={item.destructive && !item.disabled ? { color: palette.error } : undefined}
          />
        );
      })}
    </Menu>
  );
}

export function CardHeaderRow({ children }: { children: ReactNode }) {
  return children;
}
