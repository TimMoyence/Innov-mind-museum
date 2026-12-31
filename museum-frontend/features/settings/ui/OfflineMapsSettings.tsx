import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useOfflinePacks, CITY_CATALOG } from '@/features/museum';
import type { City } from '@/features/museum';
import { useAutoPreCachePreference } from '@/features/settings/application/useAutoPreCachePreference';
import { reportError } from '@/shared/observability/errorReporting';
import { GlassCard } from '@/shared/ui/GlassCard';
import { SwitchRow } from '@/shared/ui/SwitchRow';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from '@/shared/ui/tokens';

import { CityPackRow } from './CityPackRow';

export const OfflineMapsSettings = () => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const { packsByCity, isLoading, download, remove } = useOfflinePacks();
  const {
    enabled: autoPreCacheEnabled,
    isLoading: isAutoPreCacheLoading,
    setEnabled: setAutoPreCacheEnabled,
  } = useAutoPreCachePreference();

  const handleDownload = useCallback(
    (city: City) => {
      void download(city).catch((error: unknown) => {
        reportError(error, {
          component: 'OfflineMapsSettings',
          action: 'download',
          cityId: city.id,
        });
      });
    },
    [download],
  );

  const handleDelete = useCallback(
    (city: City) => {
      void remove(city.id).catch((error: unknown) => {
        reportError(error, {
          component: 'OfflineMapsSettings',
          action: 'remove',
          cityId: city.id,
        });
      });
    },
    [remove],
  );

  return (
    <>
      <Text style={[styles.intro, { color: theme.textSecondary }]}>{t('offlineMaps.intro')}</Text>

      <GlassCard>
        <SwitchRow
          label={t('offlineMaps.auto_precache')}
          hint={t('offlineMaps.auto_precache_hint')}
          value={autoPreCacheEnabled}
          onChange={(next) => {
            void setAutoPreCacheEnabled(next);
          }}
          isBusy={isAutoPreCacheLoading}
        />
      </GlassCard>

      {isLoading ? (
        <ActivityIndicator color={theme.primary} style={styles.loader} />
      ) : (
        <View style={styles.list}>
          {CITY_CATALOG.map((city) => (
            <CityPackRow
              key={city.id}
              city={city}
              state={packsByCity[city.id] ?? { status: 'absent' }}
              onDownload={handleDownload}
              onDelete={handleDelete}
            />
          ))}
        </View>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  intro: {
    fontSize: semantic.card.bodySize,
    lineHeight: semantic.card.bodySize * 1.4,
  },
  list: {
    gap: space['2'],
  },
  loader: {
    marginVertical: space['4'],
  },
});
