import { StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from './ThemeContext';
import { semantic, space } from './tokens';

interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  label: string;
}

export const SearchField = ({ value, onChangeText, placeholder, label }: SearchFieldProps) => {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.container,
        { borderColor: theme.cardBorder, backgroundColor: theme.cardBackground },
      ]}
    >
      <Ionicons name="search-outline" size={16} color={theme.placeholderText} style={styles.icon} />
      <TextInput
        style={[styles.input, { color: theme.textPrimary }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.placeholderText}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        accessibilityRole="search"
        accessibilityLabel={label}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: semantic.input.radiusSmall,
    borderWidth: semantic.input.borderWidth,
    paddingHorizontal: semantic.input.paddingCompact,
  },
  icon: {
    marginEnd: space['2'],
  },
  input: {
    flex: 1,
    paddingVertical: space['2.5'],
    fontSize: semantic.card.bodySize,
  },
});
