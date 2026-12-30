import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { RoundButton } from '@/shared/ui/RoundButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space, fontSize } from '@/shared/ui/tokens';

interface AiDisclosureSheetContentProps {
  close: () => void;
  onLearnMore?: () => void;
}

export const AiDisclosureSheetContent = ({ close, onLearnMore }: AiDisclosureSheetContentProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: theme.textPrimary }]} accessibilityRole="header">
          {t('voice.disclosure.modalTitle')}
        </Text>
        <RoundButton
          testID="ai-disclosure-close"
          icon="close"
          label={t('voice.disclosure.modalClose')}
          onPress={close}
        />
      </View>

      <ScrollView contentContainerStyle={styles.bodyContent}>
        <Text style={[styles.body, { color: theme.textSecondary }]}>
          {t('voice.disclosure.aiNotice')}
        </Text>
        {onLearnMore ? (
          <LiquidButton
            variant="secondary"
            size="sm"
            accessibilityRole="link"
            label={t('voice.disclosure.modalLearnMore')}
            onPress={onLearnMore}
          />
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexShrink: 1,
    padding: semantic.modal.padding,
    gap: semantic.form.gapLarge,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
  },
  bodyContent: {
    gap: space['3'],
  },
  body: {
    fontSize: fontSize['base-'],
    lineHeight: semantic.modal.padding,
  },
});
