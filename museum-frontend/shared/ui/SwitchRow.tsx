import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';

import { useTheme } from './ThemeContext';
import { semantic, space } from './tokens';

interface SwitchRowProps {
  label: string;
  hint?: string | null;
  value: boolean;
  onChange: (value: boolean) => void;
  isBusy?: boolean;
  isDisabled?: boolean;
}

export const SwitchRow = ({ label, hint, value, onChange, isBusy, isDisabled }: SwitchRowProps) => {
  const { theme } = useTheme();

  return (
    <View style={styles.row}>
      <View style={styles.texts}>
        <Text style={[styles.label, { color: theme.textPrimary }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: theme.textSecondary }]}>{hint}</Text> : null}
      </View>
      {isBusy ? (
        <ActivityIndicator color={theme.primary} />
      ) : (
        <Switch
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
