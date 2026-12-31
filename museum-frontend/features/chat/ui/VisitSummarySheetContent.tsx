import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import type { VisitSummary } from '@/features/chat/application/chatSessionLogic.pure';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { RoundButton } from '@/shared/ui/RoundButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space, radius, fontSize } from '@/shared/ui/tokens';

import { VisitPosterPreview } from './VisitPosterPreview';

interface VisitSummarySheetContentProps {
  summary: VisitSummary;
  close: () => void;
}

const THUMBNAIL_SIZE = semantic.chat.thumbnailSize;

export const VisitSummarySheetContent = React.memo(function VisitSummarySheetContent({
  summary,
  close,
}: VisitSummarySheetContentProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [isSharing, setIsSharing] = useState(false);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerTitleArea}>
          <Ionicons name="document-text-outline" size={22} color={theme.primary} />
          <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
            {summary.museumName ?? t('visitSummary.visitSummary')}
          </Text>
        </View>
        <RoundButton
          testID="visit-summary-close"
          icon="close"
          label={t('common.close')}
          onPress={close}
        />
      </View>

      {isSharing ? (
        <VisitPosterPreview posters={summary.posters} />
      ) : (
        <SummaryDetails summary={summary} />
      )}
      {summary.posters.length > 0 && !isSharing ? (
        <View style={styles.share}>
          <LiquidButton
            testID="visit-summary-share"
            iconName="share-outline"
            label={t('chat.share_response')}
            onPress={() => {
              setIsSharing(true);
            }}
          />
        </View>
      ) : null}
    </View>
  );
});

function SummaryDetails({ summary }: { summary: VisitSummary }) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {summary.artworks.length > 0 ? (
        <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          {t('visitSummary.artworksDiscussed')}
        </Text>
      ) : null}
      {summary.artworks.map((artwork) => (
        <View
          key={artwork.title}
          style={[styles.artworkRow, { borderBottomColor: theme.separator }]}
        >
          {artwork.imageUrl ? <Thumbnail uri={artwork.imageUrl} label={artwork.title} /> : null}
          <View style={styles.artworkInfo}>
            <Text style={[styles.artworkTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              {artwork.title}
            </Text>
            {artwork.artist ? (
              <Text style={[styles.artworkDetail, { color: theme.textTertiary }]} numberOfLines={1}>
                {artwork.artist}
              </Text>
            ) : null}
            {artwork.room ? (
              <Text style={[styles.artworkDetail, { color: theme.textTertiary }]} numberOfLines={1}>
                {artwork.room}
              </Text>
            ) : null}
          </View>
        </View>
      ))}

      {summary.roomsVisited.length > 0 ? (
        <>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            {t('visitSummary.roomsVisited')}
          </Text>
          <View style={styles.chipRow}>
            {summary.roomsVisited.map((room) => (
              <View
                key={room}
                style={[
                  styles.chip,
                  {
                    backgroundColor: theme.primaryTint,
                    borderColor: theme.primaryBorderSubtle,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: theme.primary }]}>{room}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <View style={styles.statsRow}>
        {summary.duration.minutes > 0 ? (
          <StatItem
            icon="time-outline"
            label={t('carnet.minutesShort', { count: summary.duration.minutes })}
            color={theme.textPrimary}
            iconColor={theme.primary}
          />
        ) : null}
        <StatItem
          icon="chatbubbles-outline"
          label={t('visitSummary.messages', { count: summary.messageCount })}
          color={theme.textPrimary}
          iconColor={theme.primary}
        />
        {summary.expertiseLevel ? (
          <StatItem
            icon="school-outline"
            label={t(`guideLevel.${summary.expertiseLevel}`)}
            color={theme.textPrimary}
            iconColor={theme.primary}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

function Thumbnail({ uri, label }: { uri: string; label: string }) {
  const [isMissing, setIsMissing] = useState(false);
  if (isMissing) return null;
  return (
    <Image
      source={{ uri }}
      style={styles.thumbnail}
      contentPosition="top"
      accessibilityLabel={label}
      onError={() => {
        setIsMissing(true);
      }}
    />
  );
}

function StatItem({
  icon,
  label,
  color,
  iconColor,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  color: string;
  iconColor: string;
}) {
  return (
    <View style={styles.statItem}>
      <Ionicons name={icon} size={18} color={iconColor} />
      <Text style={[styles.statText, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: semantic.screen.padding,
    paddingVertical: space['3.5'],
  },
  headerTitleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.chat.gap,
    marginEnd: semantic.card.gap,
  },
  title: {
    fontSize: semantic.card.titleSize,
    fontWeight: '700',
    flexShrink: 1,
  },
  scroll: {
    flexShrink: 1,
  },
  share: {
    paddingHorizontal: semantic.screen.padding,
    paddingBottom: semantic.modal.padding,
  },
  scrollContent: {
    paddingHorizontal: semantic.screen.padding,
    paddingBottom: semantic.modal.padding,
  },
  sectionTitle: {
    fontSize: semantic.form.labelSize,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: semantic.screen.padding,
    marginBottom: semantic.section.gapSmall,
  },
  artworkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space['2'],
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: space['2.5'],
  },
  thumbnail: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: radius.sm,
  },
  artworkInfo: {
    flex: 1,
  },
  artworkTitle: {
    fontSize: fontSize['base-'],
    fontWeight: '600',
  },
  artworkDetail: {
    fontSize: fontSize.xs,
    marginTop: space['0.5'],
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: semantic.chat.gap,
  },
  chip: {
    paddingHorizontal: semantic.card.paddingCompact,
    paddingVertical: semantic.chat.gapSmall,
    borderRadius: semantic.chat.bubbleRadius,
    borderWidth: semantic.input.borderWidth,
  },
  chipText: {
    fontSize: semantic.form.labelSize,
    fontWeight: '500',
  },
  statsRow: {
    marginTop: semantic.screen.padding,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: semantic.screen.gap,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.chat.gapSmall,
  },
  statText: {
    fontSize: fontSize.sm,
  },
});
