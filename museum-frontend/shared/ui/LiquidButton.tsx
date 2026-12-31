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

const colorsOf = (variant: ButtonVariant, tint: LiquidButtonProps['tint'], primary: string) => {
  const { bg, text } = buttonTokens.variants[variant];
  const accent = tint?.primary ?? primary;
  if (variant === 'secondary') return { accent, text: accent, fill: bg, borderWidth: 1 };
  if (tint) return { accent, text: tint.primaryContrast, fill: accent, borderWidth: 0 };
  return { accent, text, fill: bg, borderWidth: 0 };
};

const ButtonContent = ({
  label,
  iconName,
  loading,
  color,
  fontSize,
}: Pick<LiquidButtonProps, 'label' | 'iconName' | 'loading'> & {
  color: string;
  fontSize: number;
}) =>
  loading ? (
    <ActivityIndicator color={color} size="small" />
  ) : (
    <>
      {iconName ? <Ionicons name={iconName} size={fontSize + 2} color={color} /> : null}
      <Text style={[styles.label, { color, fontSize }]}>{label}</Text>
    </>
  );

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

  const { accent, text: textColor, fill, borderWidth } = colorsOf(variant, tint, theme.primary);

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
      borderWidth,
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
        <ButtonContent
          label={label}
          iconName={iconName}
          loading={loading}
          color={textColor}
          fontSize={sizeTokens.fontSize}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontWeight: '600' },
});
