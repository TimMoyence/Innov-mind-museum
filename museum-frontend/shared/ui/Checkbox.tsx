import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from './ThemeContext';
import { lineHeightPx, radius, semantic, space } from './tokens';

interface CheckboxProps {
  readonly checked: boolean;
  readonly onToggle: () => void;
  readonly label: string;
  readonly testID?: string;
  readonly boxTestID?: string;
  readonly children?: ReactNode;
}

export const Checkbox = ({
  checked,
  onToggle,
  label,
  testID,
  boxTestID,
  children = label,
}: CheckboxProps) => {
  const { theme } = useTheme();
  const colors = checked
    ? { backgroundColor: theme.primary, borderColor: theme.primary }
    : { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder };

  return (
    <Pressable
      style={styles.row}
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      testID={testID}
    >
      <View testID={boxTestID} style={[styles.box, colors]}>
        {checked ? <Ionicons name="checkmark" size={14} color={theme.primaryContrast} /> : null}
      </View>
      <Text style={[styles.text, { color: theme.textSecondary }]}>{children}</Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space['2.5'],
    marginTop: space['1'],
  },
  box: {
    width: semantic.chat.iconSize,
    height: semantic.chat.iconSize,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  text: { flex: 1, fontSize: semantic.badge.fontSize, lineHeight: lineHeightPx['18'] },
});
