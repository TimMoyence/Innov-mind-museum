import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from './ThemeContext';
import { semantic, radius } from './tokens';

interface GlassCardProps {
  children?: ReactNode;
  title?: string;
  style?: StyleProp<ViewStyle>;
}

export const GlassCard = ({ children, title, style }: GlassCardProps) => {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.card,
        { borderColor: theme.cardBorder, backgroundColor: theme.cardBackground },
        style,
      ]}
    >
      {title ? (
        <Text accessibilityRole="header" style={[styles.title, { color: theme.textPrimary }]}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: radius['4xl'],
    borderWidth: semantic.input.borderWidth,
    overflow: 'hidden',
    padding: semantic.card.padding,
    gap: semantic.form.gap,
  },
  title: {
    fontWeight: '700',
    fontSize: semantic.card.titleSize,
  },
});
