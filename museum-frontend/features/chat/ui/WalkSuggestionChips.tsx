import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { HorizontalStrip } from '@/shared/ui/HorizontalStrip';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { space } from '@/shared/ui/tokens';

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
  const { t } = useTranslation();

  if (suggestions.length === 0) return null;

  return (
    <HorizontalStrip
      contentContainerStyle={styles.row}
      accessibilityRole="list"
      accessibilityLabel={t('chat.walk.suggestionsLabel')}
    >
      {suggestions.map((s) => (
        <LiquidButton
          key={s}
          variant="secondary"
          size="sm"
          label={s}
          accessibilityHint={t('chat.walk.suggestionHint')}
          disabled={disabled}
          onPress={() => {
            onSelect(s);
          }}
        />
      ))}
    </HorizontalStrip>
  );
}

const styles = StyleSheet.create({
  row: { gap: space['2'], paddingHorizontal: space['3'] },
});
