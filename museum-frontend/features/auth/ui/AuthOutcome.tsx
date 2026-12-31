import type { ComponentProps } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic } from '@/shared/ui/tokens';

interface AuthOutcomeProps {
  title: string;
  iconName: ComponentProps<typeof Ionicons>['name'];
  isSuccess?: boolean;
  message: string;
  messageTestID?: string;
  action?: ComponentProps<typeof LiquidButton>;
}

export const AuthOutcome = ({
  title,
  iconName,
  isSuccess,
  message,
  messageTestID,
  action,
}: AuthOutcomeProps) => {
  const { theme } = useTheme();

  return (
    <LiquidScreen contentStyle={styles.screen}>
      <GlassCard style={styles.card}>
        <Text style={[styles.title, { color: theme.textPrimary }]} accessibilityRole="header">
          {title}
        </Text>
        <Ionicons
          name={iconName}
          size={48}
          color={isSuccess ? theme.success : theme.textPrimary}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <Text
          testID={messageTestID}
          style={[styles.message, { color: theme.textPrimary }]}
          accessibilityLiveRegion="polite"
          accessibilityRole="text"
        >
          {message}
        </Text>
        {action ? <LiquidButton {...action} /> : null}
      </GlassCard>
    </LiquidScreen>
  );
};

const styles = StyleSheet.create({
  screen: {
    paddingHorizontal: semantic.card.paddingLarge,
    justifyContent: 'center',
  },
  card: { alignItems: 'center' },
  title: {
    fontSize: fontSize['3xl'],
    fontWeight: '700',
    textAlign: 'auto',
  },
  message: {
    fontSize: fontSize.base,
    fontWeight: '600',
    textAlign: 'auto',
  },
});
