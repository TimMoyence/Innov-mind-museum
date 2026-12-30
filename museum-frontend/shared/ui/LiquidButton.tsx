import type { ReactElement } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/shared/ui/ThemeContext';
import { buttonTokens } from '@/shared/ui/tokens';

export interface LiquidButtonProps {
  label: string;
  onPress: () => void | Promise<void>;
  variant?: 'primary' | 'secondary' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  iconName?: keyof typeof Ionicons.glyphMap;
  iconPosition?: 'leading' | 'trailing';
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

export function LiquidButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  iconName,
  iconPosition = 'leading',
  loading = false,
  disabled = false,
  hapticOnPress = true,
  testID,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
}: LiquidButtonProps): ReactElement {
  const { theme } = useTheme();
  const variantTokens = buttonTokens.variants[variant];
  const isOutlined = variant === 'secondary';
  const textColor = isOutlined ? theme.primary : variantTokens.text;
  const sizeTokens = buttonTokens.sizes[size];
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    if (hapticOnPress) void tick();
    void onPress();
  };

  const containerStyle = [
    styles.base,
    {
      backgroundColor: isDisabled ? variantTokens.bgDisabled : variantTokens.bg,
      borderColor: theme.primary,
      borderWidth: isOutlined ? 1 : 0,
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
        {iconName && iconPosition === 'leading' && !loading ? (
          <Ionicons name={iconName} size={sizeTokens.fontSize + 2} color={textColor} />
        ) : null}
        {loading ? (
          <ActivityIndicator color={textColor} size="small" />
        ) : (
          <Text style={[styles.label, { color: textColor, fontSize: sizeTokens.fontSize }]}>
            {label}
          </Text>
        )}
        {iconName && iconPosition === 'trailing' && !loading ? (
          <Ionicons name={iconName} size={sizeTokens.fontSize + 2} color={textColor} />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontWeight: '600' },
});
