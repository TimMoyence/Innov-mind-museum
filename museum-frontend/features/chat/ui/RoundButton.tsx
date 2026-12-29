import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

interface RoundButtonProps {
  readonly testID: string;
  readonly icon: ComponentProps<typeof Ionicons>['name'];
  readonly label: string;
  readonly hint?: string;
  readonly onPress: () => void;
  readonly isDisabled?: boolean;
  readonly isMain?: boolean;
  readonly size?: number;
}

export const RoundButton = ({
  testID,
  icon,
  label,
  hint,
  onPress,
  isDisabled = false,
  isMain = false,
  size = semantic.media.sendButtonSize,
}: RoundButtonProps) => {
  const { theme } = useTheme();
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        if (!isDisabled) onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: isDisabled }}
      style={[
        styles.button,
        { width: size, height: size, borderRadius: size / 2 },
        isMain && { backgroundColor: theme.primary },
        isDisabled && styles.disabled,
      ]}
    >
      <Ionicons
        name={icon}
        size={size * 0.5}
        color={isMain ? theme.primaryContrast : theme.textPrimary}
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
});
