import type { ReactElement } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { HorizontalStrip } from '@/shared/ui/HorizontalStrip';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

export interface WalkSuggestionChipsProps {
  suggestions: string[];
  onSelect: (text: string) => void;
  disabled?: boolean;
}

export function WalkSuggestionChips({
  suggestions,
  onSelect,
  disabled = false,
}: WalkSuggestionChipsProps): ReactElement | null {
  const { theme } = useTheme();
  const { t } = useTranslation();

  if (suggestions.length === 0) return null;

  return (
    <HorizontalStrip
      contentContainerStyle={styles.row}
      accessibilityRole="list"
      accessibilityLabel={t('chat.walk.suggestionsLabel', { defaultValue: 'Walk suggestions' })}
    >
      {suggestions.map((s) => (
        <Pressable
          key={s}
          disabled={disabled}
          onPress={() => {
            onSelect(s);
          }}
          style={[
            styles.chip,
            { backgroundColor: theme.primaryTint, borderColor: theme.primaryBorderSubtle },
            disabled && styles.chipDisabled,
          ]}
          accessibilityRole="button"
          accessibilityHint={t('chat.walk.suggestionHint', {
            defaultValue: 'Sends this suggestion as your next prompt',
          })}
        >
          <Text style={[styles.chipText, { color: theme.primary }]}>{s}</Text>
        </Pressable>
      ))}
    </HorizontalStrip>
  );
}

const styles = StyleSheet.create({
  row: { gap: space['2'], paddingHorizontal: space['3'] },
  chip: {
    paddingVertical: space['2'],
    paddingHorizontal: space['3'],
    borderRadius: semantic.badge.radiusFull,
    borderWidth: semantic.input.borderWidth,
  },
  chipDisabled: { opacity: 0.5 },
  chipText: { fontSize: 14, fontWeight: '600' },
});
