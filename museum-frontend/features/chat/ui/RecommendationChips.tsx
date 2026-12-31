import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, radius, semantic, space } from '@/shared/ui/tokens';

const MAX_FOLLOW_UPS = 2;

interface RecommendationChipsProps {
  recommendations: string[];
  onPress: (text: string) => void;
  disabled?: boolean;
}

export const RecommendationChips = ({
  recommendations,
  onPress,
  disabled = false,
}: RecommendationChipsProps) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  if (!recommendations.length) return null;

  return (
    <View style={styles.container}>
      {recommendations.slice(0, MAX_FOLLOW_UPS).map((recommendation) => (
        <Pressable
          key={recommendation}
          style={[
            styles.chip,
            { borderColor: theme.separator, backgroundColor: theme.surface },
            disabled && styles.chipDisabled,
          ]}
          onPress={() => {
            onPress(recommendation);
          }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={recommendation}
          accessibilityHint={t('chat.walk.suggestionHint')}
        >
          <Text style={[styles.chipText, { color: theme.textPrimary }]}>{recommendation}</Text>
          <Ionicons name="arrow-up" size={16} color={theme.primary} />
        </Pressable>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: semantic.chat.gap,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['3'],
    minHeight: 48,
    borderRadius: radius['2xl'],
    borderWidth: semantic.input.borderWidth,
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
  },
  chipDisabled: {
    opacity: 0.5,
  },
  chipText: {
    flexShrink: 1,
    fontSize: fontSize['base-'],
    fontWeight: '500',
  },
});
