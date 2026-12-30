import type { ReactElement } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/shared/ui/ThemeContext';
import type { ThemePalette } from '@/shared/ui/themes';
import { buttonTokens } from '@/shared/ui/tokens';
import type { ButtonSize, ButtonVariant } from '@/shared/ui/tokens.generated';

export interface LiquidButtonProps {
  label: string;
  onPress: () => void | Promise<void>;
  tint?: Pick<ThemePalette, 'primary' | 'primaryContrast'>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconName?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  hapticOnPress?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'link';
}

const tick = async () => {
  try {
    await Haptics.selectionAsync();
  } catch {}
};

const colorsOf = (
  variant: ButtonVariant,
  tint: LiquidButtonProps['tint'],
  primary: string,
  isDisabled: boolean,
) => {
  const { bg, bgDisabled, text } = buttonTokens.variants[variant];
  const accent = tint?.primary ?? primary;
  if (variant === 'secondary') {
    return { accent, text: accent, fill: isDisabled && !tint ? bgDisabled : bg };
  }
  if (tint) return { accent, text: tint.primaryContrast, fill: accent };
  return { accent, text, fill: isDisabled ? bgDisabled : bg };
};

export function LiquidButton({
  label,
  onPress,
  tint,
  variant = 'primary',
  size = 'md',
  iconName,
  loading = false,
  disabled = false,
  hapticOnPress = true,
  testID,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
}: LiquidButtonProps): ReactElement {
  const { theme } = useTheme();
  const sizeTokens = buttonTokens.sizes[size];
  const isDisabled = disabled || loading;

  const { accent, text: textColor, fill } = colorsOf(variant, tint, theme.primary, isDisabled);

  const handlePress = () => {
    if (isDisabled) return;
    if (hapticOnPress) void tick();
    void onPress();
  };

  const containerStyle = [
    styles.base,
    {
      backgroundColor: fill,
      borderColor: accent,
      borderWidth: variant === 'secondary' ? 1 : 0,
      paddingVertical: sizeTokens.paddingV,
      paddingHorizontal: sizeTokens.paddingH,
      borderRadius: sizeTokens.radius,
      opacity: isDisabled ? 0.6 : 1,
    },
  ];

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={containerStyle}
    >
      <View style={styles.content}>
        {iconName && !loading ? (
          <Ionicons name={iconName} size={sizeTokens.fontSize + 2} color={textColor} />
        ) : null}
        {loading ? (
          <ActivityIndicator color={textColor} size="small" />
        ) : (
          <Text style={[styles.label, { color: textColor, fontSize: sizeTokens.fontSize }]}>
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontWeight: '600' },
});
