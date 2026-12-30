import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { useStartConversation } from '@/features/chat/application/useStartConversation';
import { useGeofencePreCache } from '@/features/museum/application/useGeofencePreCache';
import { useLocation } from '@/features/museum/application/useLocation';
import type { MuseumWithDistance } from '@/features/museum/application/useMuseumDirectory';
import { useMuseumDirectory } from '@/features/museum/application/useMuseumDirectory';
import { MuseumDirectoryList } from '@/features/museum/ui/MuseumDirectoryList';
import { MuseumMapView } from '@/features/museum/ui/MuseumMapView';
import { ViewModeToggle } from '@/features/museum/ui/ViewModeToggle';
import { getErrorMessage } from '@/shared/lib/errors';
import { ErrorState } from '@/shared/ui/ErrorState';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, fontSize } from '@/shared/ui/tokens';

type ViewMode = 'list' | 'map';

const openMuseum = (museum: MuseumWithDistance) => {
  const known = Object.entries(museum).filter(([, value]) => value != null);
  router.push({
    pathname: '/(stack)/museum-detail',
    params: Object.fromEntries(known.map(([key, value]) => [key, String(value)])),
  });
};

export default function MuseumsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const { latitude, longitude, status } = useLocation();
  useGeofencePreCache({ latitude, longitude });

  const [mapBbox, setMapBbox] = useState<[number, number, number, number] | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const { isCreating: isStartingChat, error, setError, startConversation } = useStartConversation();

  const {
    museums,
    isLoading,
    loadError,
    searchQuery,
    setSearchQuery,
    refresh,
    retry,
    searchInBounds,
  } = useMuseumDirectory(latitude, longitude);
  const isUnknown = isLoading || Boolean(loadError);

  const previousCountRef = useRef<number | null>(null);
  useEffect(() => {
    if (isLoading) return;
    const count = museums.length;
    if (previousCountRef.current === null) {
      previousCountRef.current = count;
      return;
    }
    if (previousCountRef.current !== count) {
      previousCountRef.current = count;
      AccessibilityInfo.announceForAccessibility(t('a11y.museum.results_count', { count }));
    }
  }, [museums, isLoading, t]);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    if (mode === 'list') setMapBbox(null);
  };

  const handleMapMoved = useCallback(
    (_lat: number, _lng: number, bbox: [number, number, number, number]) => {
      setMapBbox(bbox);
    },
    [],
  );

  const handleSearchInVisibleArea = useCallback(() => {
    if (mapBbox) {
      searchInBounds(mapBbox);
    }
  }, [mapBbox, searchInBounds]);

  const showSearchAreaChip = viewMode === 'map' && mapBbox !== null;

  return (
    <LiquidScreen
      contentStyle={[styles.screen, { paddingTop: insets.top + semantic.screen.gapSmall }]}
    >
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.textPrimary }]}>
          {t('museumDirectory.title')}
        </Text>
        {status === 'denied' && (
          <Text
            style={[styles.locationDenied, { color: theme.error }]}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {t('museumDirectory.location_denied')}
          </Text>
        )}
        {error ? (
          <ErrorState
            title={error}
            onDismiss={() => {
              setError(null);
            }}
          />
        ) : null}
        {loadError ? (
          <ErrorState
            title={getErrorMessage(loadError)}
            onRetry={retry}
            testID="museums-load-error"
          />
        ) : null}
        <LiquidButton
          variant="secondary"
          iconName="walk-outline"
          label={t('museumDirectory.walk')}
          testID="museums-walk-button"
          disabled={isStartingChat}
          onPress={() => {
            void startConversation({ intent: 'walk' });
          }}
        />
        <ViewModeToggle mode={viewMode} onToggle={handleViewModeChange} />
      </View>

      <View style={styles.contentContainer}>
        {viewMode === 'list' ? (
          <MuseumDirectoryList
            museums={museums}
            isLoading={isLoading}
            isUnknown={isUnknown}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onMuseumPress={openMuseum}
            onRefresh={refresh}
          />
        ) : (
          <View style={styles.mapContainer}>
            <MuseumMapView
              museums={museums}
              isUnknown={isUnknown}
              userLatitude={latitude}
              userLongitude={longitude}
              onMapMoved={handleMapMoved}
              onMuseumSelect={openMuseum}
            />
            {showSearchAreaChip ? (
              <View style={styles.searchArea}>
                <LiquidButton
                  size="sm"
                  iconName="locate-outline"
                  label={t('museumDirectory.search_this_area')}
                  onPress={handleSearchInVisibleArea}
                />
              </View>
            ) : null}
          </View>
        )}
      </View>
    </LiquidScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingHorizontal: semantic.card.paddingLarge,
  },
  header: {
    gap: semantic.card.gapSmall,
    paddingBottom: semantic.card.gapSmall,
  },
  title: {
    fontSize: fontSize['2xl'],
    fontWeight: '700',
    textAlign: 'center',
  },
  locationDenied: {
    textAlign: 'center',
    fontSize: semantic.card.captionSize,
    fontWeight: '600',
  },
  contentContainer: {
    flex: 1,
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  searchArea: { position: 'absolute', top: semantic.card.gap, alignSelf: 'center' },
});
