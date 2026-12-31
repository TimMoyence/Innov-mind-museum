import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { RecommendationChips } from '@/features/chat/ui/RecommendationChips';
import { useKeyboardVisible } from '@/shared/ui/hooks/useKeyboardVisible';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, space } from '@/shared/ui/tokens';

interface ChatInviteProps {
  hasLocation: boolean;
  isAskDisabled: boolean;
  onCamera: () => void;
  onAsk: (question: string) => void;
}

export const ChatInvite = ({ hasLocation, isAskDisabled, onCamera, onAsk }: ChatInviteProps) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const isKeyboardOpen = useKeyboardVisible();

  return (
    <View style={styles.invite} testID="chat-empty-state">
      <Text style={[styles.title, { color: theme.textPrimary }]} accessibilityRole="header">
        {t('empty.chat.title')}
      </Text>
      <LiquidButton
        size="lg"
        label={t('empty.chat.actionLabel')}
        iconName="camera-outline"
        onPress={onCamera}
      />
      {isKeyboardOpen ? null : (
        <>
          <RecommendationChips
            recommendations={[
              t(hasLocation ? 'empty.chat.ask_nearby' : 'empty.chat.ask_how_to_look'),
              t('empty.chat.ask_artwork'),
            ]}
            onPress={onAsk}
            disabled={isAskDisabled}
          />
          <Text style={[styles.mention, { color: theme.textSecondary }]}>
            {t('ai_disclosure.chat_footer')}
          </Text>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  invite: {
    gap: space['6'],
    paddingVertical: space['8'],
  },
  title: {
    fontSize: fontSize['3xl'],
    fontWeight: '700',
    textAlign: 'center',
  },
  mention: {
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
});
