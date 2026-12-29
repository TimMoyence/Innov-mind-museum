import { memo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import {
  decideMarkdownLinkAction,
  type CitationSource,
} from '@/features/chat/application/chatSessionLogic.pure';
import { forceOpaque } from '@/shared/ui/colorUtils';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic, space } from '@/shared/ui/tokens';

interface SourceCitationProps {
  sources: readonly CitationSource[];
  onLinkPress?: (url: string) => boolean;
}

const SourceSummary = ({ source }: { source: CitationSource }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.summary}>
      <Text style={[styles.sourceTitle, { color: theme.textPrimary }]}>{source.title}</Text>
      {source.quote ? (
        <Text style={[styles.quote, { color: theme.textSecondary }]}>{source.quote}</Text>
      ) : null}
    </View>
  );
};

export const SourceCitation = memo(function SourceCitation({
  sources,
  onLinkPress,
}: SourceCitationProps) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  const distinct = sources.filter(
    ({ url }, index) => sources.findIndex((source) => source.url === url) === index,
  );
  if (distinct.length === 0) return null;

  const label = t('chat.sources.count', { count: distinct.length });
  const close = () => {
    setIsOpen(false);
  };

  return (
    <>
      <Pressable
        onPress={() => {
          setIsOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={styles.marker}
        testID="source-citation-marker"
      >
        <Ionicons name="book-outline" size={16} color={theme.primary} />
        <Text style={[styles.markerText, { color: theme.primary }]}>{label}</Text>
      </Pressable>

      <Modal
        animationType="slide"
        transparent
        visible={isOpen}
        onRequestClose={close}
        statusBarTranslucent
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: theme.modalOverlay }]}
          onPress={close}
          accessibilityLabel={t('chat.sources.closeSheet')}
        />
        <SafeAreaView
          edges={['bottom']}
          style={[
            styles.sheet,
            { backgroundColor: forceOpaque(theme.cardBackground), borderColor: theme.cardBorder },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.separator }]} />
          <View style={styles.sheetHeader}>
            <Text
              style={[styles.title, { color: theme.textPrimary }]}
              accessibilityRole="header"
              testID="source-citation-title"
            >
              {label}
            </Text>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={t('chat.sources.closeSheet')}
              hitSlop={12}
              testID="source-citation-close"
            >
              <Ionicons name="close" size={24} color={theme.textPrimary} />
            </Pressable>
          </View>

          <ScrollView>
            {distinct.map((source) =>
              onLinkPress && decideMarkdownLinkAction(source.url) === 'in-app' ? (
                <Pressable
                  key={source.url}
                  onPress={() => {
                    close();
                    onLinkPress(source.url);
                  }}
                  accessibilityRole="link"
                  accessibilityLabel={source.title}
                  style={[styles.source, { borderBottomColor: theme.separator }]}
                  testID="source-citation-open-url"
                >
                  <SourceSummary source={source} />
                  <Ionicons name="open-outline" size={18} color={theme.primary} />
                </Pressable>
              ) : (
                <View
                  key={source.url}
                  style={[styles.source, { borderBottomColor: theme.separator }]}
                >
                  <SourceSummary source={source} />
                </View>
              ),
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
});

const styles = StyleSheet.create({
  marker: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: semantic.chat.gapSmall,
    minHeight: 44,
  },
  markerText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheet: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    borderTopLeftRadius: semantic.card.radius,
    borderTopRightRadius: semantic.card.radius,
    paddingHorizontal: semantic.screen.padding,
    paddingTop: space['2'],
    paddingBottom: semantic.screen.paddingLarge,
    borderWidth: semantic.input.borderWidth,
    maxHeight: '70%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: space['2'],
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space['2'],
    gap: space['2'],
  },
  title: {
    flex: 1,
    fontSize: fontSize.lg,
    fontWeight: '700',
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: 48,
    paddingVertical: space['3'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  summary: {
    flex: 1,
    gap: space['1'],
  },
  sourceTitle: {
    fontSize: fontSize.base,
    fontWeight: '600',
  },
  quote: {
    fontSize: fontSize.sm,
    lineHeight: fontSize.sm * 1.5,
  },
});
