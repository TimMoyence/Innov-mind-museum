import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, space } from '@/shared/ui/tokens';

export type SpeechState = 'idle' | 'loading' | 'playing' | 'failed' | 'low-data';

interface AssistantMetaActionsProps {
  speech: SpeechState;
  onToggleSpeech?: () => void;
  onCopy?: () => void;
  onShare?: () => void;
  onOpenMenu?: () => void;
}

interface ActionButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  isBusy?: boolean;
  onPress: () => void;
}

const ActionButton = ({ icon, label, isBusy = false, onPress }: ActionButtonProps) => {
  const { theme } = useTheme();
  return (
    <Pressable
      style={styles.button}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: isBusy }}
    >
      {isBusy ? (
        <ActivityIndicator size="small" color={theme.textSecondary} />
      ) : (
        <Ionicons name={icon} size={20} color={theme.textSecondary} />
      )}
    </Pressable>
  );
};

const unavailableTextOf = (speech: SpeechState) => {
  if (speech === 'failed') return 'chat.tts_unavailable';
  return speech === 'low-data' ? 'chat.tts.disabled_low_data' : null;
};

export const AssistantMetaActions = memo(function AssistantMetaActions({
  speech,
  onToggleSpeech,
  onCopy,
  onShare,
  onOpenMenu,
}: AssistantMetaActionsProps) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const unavailable = unavailableTextOf(speech);

  return (
    <View style={styles.row}>
      {onToggleSpeech && unavailable === null ? (
        <ActionButton
          icon={speech === 'playing' ? 'pause-outline' : 'volume-high-outline'}
          label={speech === 'playing' ? t('chat.listening') : t('chat.listen')}
          isBusy={speech === 'loading'}
          onPress={onToggleSpeech}
        />
      ) : null}
      {onCopy ? (
        <ActionButton icon="copy-outline" label={t('messageMenu.copy')} onPress={onCopy} />
      ) : null}
      {onShare ? (
        <ActionButton icon="share-outline" label={t('chat.share_response')} onPress={onShare} />
      ) : null}
      {onOpenMenu ? (
        <ActionButton
          icon="ellipsis-horizontal"
          label={t('messageMenu.more')}
          onPress={onOpenMenu}
        />
      ) : null}
      {onToggleSpeech && unavailable !== null ? (
        <Text style={[styles.unavailable, { color: theme.textSecondary }]}>{t(unavailable)}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginStart: -space['3'],
  },
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unavailable: {
    flex: 1,
    marginStart: space['3'],
    fontSize: fontSize['sm-'],
  },
});
