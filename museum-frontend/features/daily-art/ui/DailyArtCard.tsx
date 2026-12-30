import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';

import type { DailyArtwork } from '../infrastructure/dailyArtApi';
import { GlassCard } from '@/shared/ui/GlassCard';
import { RoundButton } from '@/shared/ui/RoundButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

interface DailyArtCardProps {
  artwork: DailyArtwork;
  onDismiss: () => void;
}

export const DailyArtCard = ({ artwork, onDismiss }: DailyArtCardProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [isImageBroken, setIsImageBroken] = useState(false);
  const { title, artist, year, imageUrl, museum, funFact } = artwork;

  return (
    <GlassCard>
      <View style={styles.header} testID="daily-art-card">
        <Text style={[styles.heading, { color: theme.textSecondary }]}>{t('dailyArt.title')}</Text>
        <RoundButton
          testID="daily-art-dismiss"
          icon="close"
          label={t('dailyArt.skip')}
          onPress={onDismiss}
        />
      </View>
      {imageUrl && !isImageBroken ? (
        <Image
          source={{ uri: imageUrl }}
          style={styles.image}
          contentPosition="top"
          onError={() => {
            setIsImageBroken(true);
          }}
          accessibilityLabel={title}
        />
      ) : null}
      <Text style={[styles.title, { color: theme.textPrimary }]}>{title}</Text>
      <Text style={[styles.detail, { color: theme.textSecondary }]}>
        {t('dailyArt.by', { artist })}
        {year ? ` (${year})` : ''}
      </Text>
      {museum ? (
        <Text style={[styles.detail, { color: theme.textSecondary }]}>{museum}</Text>
      ) : null}
      {funFact ? (
        <Text style={[styles.detail, { color: theme.textSecondary }]}>{funFact}</Text>
      ) : null}
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { flex: 1, fontSize: semantic.card.captionSize, fontWeight: '700' },
  image: {
    width: '100%',
    height: semantic.media.artworkHeight,
    borderRadius: semantic.card.radiusCompact,
  },
  title: { fontSize: semantic.card.titleSize, fontWeight: '700' },
  detail: { fontSize: semantic.card.bodySize },
});
