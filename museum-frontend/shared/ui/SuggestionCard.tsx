import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { GlassCard } from './GlassCard';
import { RoundButton } from './RoundButton';
import { useTheme } from './ThemeContext';
import { semantic, space } from './tokens';

interface SuggestionCardProps {
  readonly name: string;
  readonly icon: ComponentProps<typeof Ionicons>['name'];
  readonly title: string;
  readonly subtitle: string;
  readonly label: string;
  readonly hint: string;
  readonly dismissLabel: string;
  readonly onPress: () => void;
  readonly onDismiss: () => void;
  readonly children?: ReactNode;
}

export const SuggestionCard = ({
  name,
  icon,
  title,
  subtitle,
  label,
  hint,
  dismissLabel,
  onPress,
  onDismiss,
  children,
}: SuggestionCardProps) => {
  const { theme } = useTheme();

  return (
    <GlassCard>
      <View style={styles.row}>
        <Pressable
          testID={`${name}-banner`}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={hint}
          onPress={onPress}
          style={[styles.row, styles.main]}
        >
          <Ionicons name={icon} size={24} color={theme.primary} />
          <View style={styles.texts}>
            <Text testID={`${name}-title`} style={[styles.title, { color: theme.textPrimary }]}>
              {title}
            </Text>
            <Text
              testID={`${name}-subtitle`}
              style={[styles.subtitle, { color: theme.textSecondary }]}
            >
              {subtitle}
            </Text>
          </View>
        </Pressable>
        <RoundButton
          testID={`${name}-dismiss`}
          icon="close"
          label={dismissLabel}
          onPress={onDismiss}
        />
      </View>
      {children}
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  main: { flex: 1 },
  texts: { flex: 1, gap: space['1'] },
  title: { fontSize: semantic.form.labelSize, fontWeight: '600' },
  subtitle: { fontSize: semantic.section.captionSize },
});
