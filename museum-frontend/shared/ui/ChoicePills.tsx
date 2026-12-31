import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from './ThemeContext';
import { semantic } from './tokens';

interface Choice<T extends string> {
  value: T;
  label: string;
  accessibilityLabel?: string;
}

interface ChoicePillsProps<T extends string> {
  choices: readonly Choice<T>[];
  selected: T;
  onSelect: (value: T) => void;
  testID?: string;
}

export const ChoicePills = <T extends string>({
  choices,
  selected,
  onSelect,
  testID,
}: ChoicePillsProps<T>) => {
  const { theme } = useTheme();

  return (
    <View style={styles.row} testID={testID}>
      {choices.map(({ value, label, accessibilityLabel }) => {
        const isSelected = value === selected;
        return (
          <Pressable
            key={value}
            onPress={() => {
              onSelect(value);
            }}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? label}
            accessibilityState={{ selected: isSelected }}
            style={[
              styles.pill,
              {
                borderColor: isSelected ? theme.primary : theme.cardBorder,
                backgroundColor: isSelected ? theme.primary : theme.cardBackground,
              },
            ]}
          >
            <Text
              style={[
                styles.label,
                { color: isSelected ? theme.primaryContrast : theme.textPrimary },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: semantic.card.gapSmall,
  },
  pill: {
    minHeight: semantic.button.heightApple,
    justifyContent: 'center',
    borderRadius: semantic.button.radiusSmall,
    borderWidth: semantic.input.borderWidth,
    paddingVertical: semantic.button.paddingY,
    paddingHorizontal: semantic.card.paddingCompact,
  },
  label: {
    fontWeight: '700',
    fontSize: semantic.form.labelSize,
  },
});
