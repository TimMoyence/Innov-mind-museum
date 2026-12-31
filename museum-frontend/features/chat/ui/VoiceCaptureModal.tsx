import { useEffect, useState } from 'react';
import { AccessibilityInfo, Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import type { VoicePhase, VoiceStatus } from '@/features/chat/application/useAudioRecorder';
import { useReducedMotion } from '@/shared/ui/hooks/useReducedMotion';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, space } from '@/shared/ui/tokens';

import { RoundButton } from '@/shared/ui/RoundButton';

interface VoiceCaptureModalProps {
  readonly phase: VoicePhase;
  readonly isSendDisabled: boolean;
  readonly readStatus: () => VoiceStatus;
  readonly onSend: () => void;
  readonly onCancel: () => void;
}

const REFRESH_MS = 100;
const MIN_DURATION_MS = 1_000;
const BAR_COUNT = 19;
const BAR_MIN = 8;
const BAR_MAX = 120;

const formatDuration = (milliseconds: number): string => {
  const seconds = Math.floor(milliseconds / 1_000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
};

export const VoiceCaptureModal = ({
  phase,
  isSendDisabled,
  readStatus,
  onSend,
  onCancel,
}: VoiceCaptureModalProps) => {
  const isRecording = phase === 'recording';
  const isLeaving = phase === 'leaving';
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [liveDurationMs, setLiveDurationMs] = useState(0);
  const durationMs = isRecording ? liveDurationMs : readStatus().durationMs;
  const [levels, setLevels] = useState<number[]>(() => Array<number>(BAR_COUNT).fill(0));

  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      const status = readStatus();
      setLiveDurationMs(status.durationMs);
      if (!reduceMotion) setLevels((previous) => [...previous.slice(1), status.level]);
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [isRecording, readStatus, reduceMotion]);

  useEffect(() => {
    if (phase === 'stopped') AccessibilityInfo.announceForAccessibility(t('chat.voice_ready'));
  }, [phase, t]);

  return (
    <Modal animationType="fade" statusBarTranslucent visible onRequestClose={onCancel}>
      <View
        style={[
          styles.screen,
          {
            backgroundColor: theme.pageGradient[0],
            paddingTop: insets.top + space['6'],
            paddingBottom: insets.bottom + space['12'],
          },
        ]}
      >
        <View style={styles.center}>
          <Text style={[styles.title, { color: theme.textPrimary }]} accessibilityRole="header">
            {isRecording ? t('chat.voice_listening') : t('chat.voice_ready')}
          </Text>
          <View
            style={styles.wave}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {levels.map((level, index) => (
              <View
                key={index}
                style={[
                  styles.bar,
                  {
                    backgroundColor: theme.primary,
                    height: BAR_MIN + level * (BAR_MAX - BAR_MIN),
                  },
                ]}
              />
            ))}
          </View>
          <Text style={[styles.duration, { color: theme.textSecondary }]}>
            {formatDuration(durationMs)}
          </Text>
        </View>
        <View style={styles.actions}>
          <RoundButton
            testID="voice-capture-cancel"
            icon="close"
            label={t('common.cancel')}
            onPress={onCancel}
            isDisabled={isLeaving}
            size={64}
          />
          <RoundButton
            testID="voice-capture-send"
            icon="arrow-up"
            label={t('a11y.chat.send')}
            onPress={onSend}
            isDisabled={isSendDisabled || isLeaving || durationMs < MIN_DURATION_MS}
            isMain
            size={84}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space['12'] },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space['8'] },
  title: { fontSize: fontSize['3xl'], fontWeight: '600', textAlign: 'center' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: space['1.5'], height: BAR_MAX },
  bar: { width: 6, borderRadius: 3 },
  duration: { fontSize: fontSize.xl, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
