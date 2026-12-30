import { defer } from '@/shared/lib/defer';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useTranslation } from 'react-i18next';

import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic, space } from '@/shared/ui/tokens';
import { reportError } from '@/shared/observability/errorReporting';

import { SheetPage } from './SheetPage';

interface VoiceSessionIntroSheetContentProps {
  close: () => void;
  locale: string;
  onAcknowledge?: () => void;
}

export const VoiceSessionIntroSheetContent = ({
  close,
  locale,
  onAcknowledge,
}: VoiceSessionIntroSheetContentProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [audioStatus, setAudioStatus] = useState<'idle' | 'speaking' | 'unavailable'>('speaking');

  useEffect(() => {
    try {
      Speech.speak(t('voice.disclosure.audioGreeting'), {
        language: locale,
        onDone: () => {
          setAudioStatus('idle');
        },
        onError: (error) => {
          reportError(error, { component: 'VoiceSessionIntroSheetContent', action: 'speak' });
          setAudioStatus('unavailable');
        },
      });
    } catch (error) {
      reportError(error, { component: 'VoiceSessionIntroSheetContent', action: 'speak' });
      defer(() => {
        setAudioStatus('unavailable');
      });
    }

    return () => {
      void Speech.stop().catch((error: unknown) => {
        reportError(error, {
          component: 'VoiceSessionIntroSheetContent',
          action: 'stop-on-unmount',
        });
      });
    };
  }, [locale, t]);

  const handleAcknowledge = (): void => {
    onAcknowledge?.();
    close();
  };

  return (
    <SheetPage
      icon="mic"
      title={t('voice.disclosure.title')}
      footer={
        <LiquidButton
          label={t('voice.disclosure.startButton')}
          onPress={handleAcknowledge}
          size="lg"
          testID="voice-disclosure-start"
        />
      }
    >
      <Text style={[styles.notice, { color: theme.textPrimary }]} accessibilityLiveRegion="polite">
        {t('voice.disclosure.aiNotice')}
      </Text>
      <GlassCard>
        <View style={styles.audio} accessibilityLiveRegion="polite">
          <Ionicons
            name={audioStatus === 'speaking' ? 'volume-high' : 'volume-mute-outline'}
            size={20}
            color={audioStatus === 'speaking' ? theme.primary : theme.textSecondary}
          />
          <Text style={[styles.audioText, { color: theme.textSecondary }]}>
            {audioStatus === 'unavailable'
              ? t('voice.disclosure.audioFallback')
              : t('voice.disclosure.audioPreparing')}
          </Text>
        </View>
      </GlassCard>
    </SheetPage>
  );
};

const styles = StyleSheet.create({
  notice: {
    fontSize: fontSize['base-'],
    lineHeight: semantic.chat.iconSize,
    textAlign: 'center',
    fontWeight: '600',
  },
  audio: { flexDirection: 'row', alignItems: 'center', gap: space['2.5'] },
  audioText: { flex: 1, fontSize: fontSize.sm },
});
