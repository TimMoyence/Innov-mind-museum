import type { ComponentProps } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from './ThemeContext';
import { semantic, space } from './tokens';

interface SwitchRowProps {
  label: string;
  badge?: string;
  hint?: string | null;
  value: boolean;
  onChange: (value: boolean) => void;
  isBusy?: boolean;
  isDisabled?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
  testID?: string;
}

export const SwitchRow = ({
  label,
  badge,
  hint,
  value,
  onChange,
  isBusy,
  isDisabled,
  icon,
  testID,
}: SwitchRowProps) => {
  const { theme } = useTheme();

  return (
    <View style={styles.row}>
      {icon ? <Ionicons name={icon} size={20} color={theme.primary} /> : null}
      <View style={styles.texts}>
        <Text style={[styles.label, { color: theme.textPrimary }]}>
          {badge ? `${label} ${badge}` : label}
        </Text>
        {hint ? <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text> : null}
      </View>
      {isBusy ? (
        <ActivityIndicator color={theme.primary} />
      ) : (
        <Switch
          testID={testID}
          value={value}
          onValueChange={onChange}
          disabled={isDisabled}
          trackColor={{ false: theme.cardBorder, true: theme.primary }}
          accessibilityRole="switch"
          accessibilityLabel={label}
          accessibilityState={{ checked: value, disabled: isDisabled }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: semantic.card.gap },
  texts: { flex: 1, gap: space['0.5'] },
  label: { fontSize: semantic.card.bodySize, fontWeight: '600' },
  hint: { fontSize: semantic.form.labelSize },
});
