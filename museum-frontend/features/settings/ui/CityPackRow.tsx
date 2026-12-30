import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { City } from '@/features/museum/infrastructure/cityCatalog';
import type { CityPackState } from '@/features/museum/application/useOfflinePacks';
import { formatBytes } from '@/shared/lib/formatBytes';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

interface CityPackRowProps {
  city: City;
  state: CityPackState;
  onDownload: (city: City) => void;
  onDelete: (city: City) => void;
}

export const CityPackRow = ({ city, state, onDownload, onDelete }: CityPackRowProps) => {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const renderAction = () => {
    if (state.status === 'active') {
      return (
        <View style={styles.actionPlaceholder}>
          <ActivityIndicator color={theme.primary} />
          <Text style={[styles.percentage, { color: theme.textSecondary }]}>
            {`${Math.round(state.percentage).toString()}%`}
          </Text>
        </View>
      );
    }
    if (state.status === 'complete') {
      return (
        <LiquidButton
          variant="secondary"
          size="sm"
          label={t('offlineMaps.delete')}
          accessibilityLabel={t('offlineMaps.delete_a11y', { city: city.name })}
          onPress={() => {
            onDelete(city);
          }}
        />
      );
    }
    return (
      <LiquidButton
        size="sm"
        label={t('offlineMaps.download')}
        accessibilityLabel={t('offlineMaps.download_a11y', { city: city.name })}
        onPress={() => {
          onDownload(city);
        }}
      />
    );
  };

  return (
    <GlassCard style={styles.card}>
      <View style={styles.info}>
        <Text style={[styles.name, { color: theme.textPrimary }]}>{city.name}</Text>
        {state.status === 'complete' ? (
          <Text style={[styles.detail, { color: theme.textSecondary }]}>
            {t('offlineMaps.ready_size', { size: formatBytes(state.bytesOnDisk) })}
          </Text>
        ) : null}
        {state.status === 'active' ? (
          <Text style={[styles.detail, { color: theme.textSecondary }]}>
            {t('offlineMaps.downloading')}
          </Text>
        ) : null}
        {state.status === 'absent' ? (
          <Text style={[styles.detail, { color: theme.textSecondary }]}>
            {t('offlineMaps.absent')}
          </Text>
        ) : null}
      </View>
      {renderAction()}
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: semantic.card.padding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space['2'],
  },
  info: {
    flex: 1,
    gap: space['0.5'],
  },
  name: {
    fontWeight: '700',
    fontSize: semantic.card.bodySize,
  },
  detail: {
    fontSize: semantic.card.captionSize,
  },
  actionPlaceholder: {
    alignItems: 'center',
    gap: space['0.5'],
  },
  percentage: {
    fontSize: semantic.card.captionSize,
    fontVariant: ['tabular-nums'],
  },
});
