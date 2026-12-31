import {
  Camera,
  type CameraRef,
  Map,
  type PressEventWithFeatures,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import type { GeoJSONSourceRef } from '@maplibre/maplibre-react-native';
import type { FeatureCollection, Geometry, Point } from 'geojson';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NativeSyntheticEvent } from 'react-native';
import { ActivityIndicator, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PerfOverlay } from '@/features/diagnostics/PerfOverlay';
import { perfStore } from '@/features/diagnostics/perfStore';
import { reportError } from '@/shared/observability/errorReporting';
import { useReducedMotion } from '@/shared/ui/hooks/useReducedMotion';
import { useConnectivity } from '@/shared/infrastructure/connectivity/useConnectivity';
import { useTheme } from '@/shared/ui/ThemeContext';

import type { MuseumFeatureProperties } from '../application/buildMuseumFeatureCollection';
import { computeMuseumMapFitTarget, FIT_PADDING } from '../application/computeMuseumMapFitTarget';
import { useMapInitialViewState } from '../application/useMapInitialViewState';
import { useMuseumCollection } from '../application/useMuseumCollection';
import type { MuseumWithDistance } from '../application/useMuseumDirectory';
import { useNearestCity } from '../application/useNearestCity';
import { useOfflinePackPromptTrigger } from '../application/useOfflinePackPromptTrigger';
import { mapCameraCache } from '../infrastructure/mapCameraCache';
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from '../infrastructure/mapStyleUrl';
import { offlinePackManager } from '../infrastructure/offlinePackManager';
import { museumMapViewStyles as styles } from './museumMapView.styles';
import { MuseumMapMarkers } from './MuseumMapMarkers';
import { MuseumMapStatusOverlay } from './MuseumMapStatusOverlay';
import { OfflinePackPrompt } from './OfflinePackPrompt';

interface MuseumMapViewProps {
  museums: MuseumWithDistance[];
  isUnknown?: boolean;
  userLatitude: number | null;
  userLongitude: number | null;
  onMapMoved?: (lat: number, lng: number, bbox: [number, number, number, number]) => void;
  onMuseumSelect?: (museum: MuseumWithDistance) => void;
}

interface ClusterProperties {
  cluster: true;
  cluster_id: number;
  point_count: number;
  point_count_abbreviated: string;
}

type PressedProperties = ClusterProperties | MuseumFeatureProperties;

const isClusterProperties = (props: PressedProperties | null): props is ClusterProperties =>
  props !== null && 'cluster' in props;

const CLUSTER_EXPAND_ZOOM_FALLBACK = 16;
const CLUSTER_EXPAND_DURATION_MS = 450;
const FIT_DURATION_MS = 600;

const userPositionToCollection = (lat: number, lng: number): FeatureCollection<Point> => ({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lng, lat] },
      properties: {},
    },
  ],
});

const centerOf = (geometry: Geometry): [number, number] | undefined =>
  geometry.type === 'Point' ? (geometry.coordinates as [number, number]) : undefined;

export const MuseumMapView = ({
  museums,
  isUnknown = false,
  userLatitude,
  userLongitude,
  onMapMoved,
  onMuseumSelect,
}: MuseumMapViewProps) => {
  const { theme, isDark } = useTheme();
  const { t } = useTranslation();
  const cameraRef = useRef<CameraRef>(null);
  const museumsSourceRef = useRef<GeoJSONSourceRef>(null);
  const userPannedRef = useRef(false);
  const hasFittedRef = useRef(false);
  const reduceMotion = useReducedMotion();
  const [hasLoadError, setHasLoadError] = useState(false);
  const { isOnline } = useConnectivity();
  const [darkFailedWhenOnline, setDarkFailedWhenOnline] = useState<boolean>();
  const mapStyle = isDark && darkFailedWhenOnline !== isOnline ? DARK_MAP_STYLE : LIGHT_MAP_STYLE;

  const nearestCity = useNearestCity(museums);
  const offlinePrompt = useOfflinePackPromptTrigger(nearestCity);

  const museumCollection = useMuseumCollection(museums);
  const userCollection = useMemo(
    () =>
      userLatitude !== null && userLongitude !== null
        ? userPositionToCollection(userLatitude, userLongitude)
        : null,
    [userLatitude, userLongitude],
  );

  const initialViewState = useMapInitialViewState(museums, userLatitude, userLongitude);

  const fitCameraToData = useCallback(() => {
    if (userPannedRef.current) return;
    const camera = cameraRef.current;
    if (!camera) return;

    const target = computeMuseumMapFitTarget(museumCollection, userLatitude, userLongitude);
    if (target.kind === 'skip-empty') return;
    if (target.kind === 'skip-too-wide') {
      hasFittedRef.current = true;
      return;
    }
    const duration = !hasFittedRef.current || reduceMotion ? 0 : FIT_DURATION_MS;
    if (target.kind === 'flyTo') {
      camera.flyTo({ center: target.center, zoom: target.zoom, duration });
    } else {
      camera.fitBounds(target.bounds, {
        padding: {
          top: FIT_PADDING,
          right: FIT_PADDING,
          bottom: FIT_PADDING,
          left: FIT_PADDING,
        },
        duration,
      });
    }
    hasFittedRef.current = true;
  }, [museumCollection, reduceMotion, userLatitude, userLongitude]);

  useEffect(() => {
    fitCameraToData();
  }, [fitCameraToData]);

  useEffect(() => {
    if (__DEV__) {
      perfStore.markRenderStart();
    }
  }, [museumCollection]);

  const handleRegionDidChange = useCallback(
    (event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      const { center, bounds, zoom, userInteraction } = event.nativeEvent;
      if (userInteraction) {
        userPannedRef.current = true;
      }
      const [lng, lat] = center;
      mapCameraCache.save({ centerLng: lng, centerLat: lat, zoom }, userInteraction);
      if (!onMapMoved) return;
      onMapMoved(lat, lng, bounds);
    },
    [onMapMoved],
  );

  const handleMuseumPress = useCallback(
    (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
      const feature = event.nativeEvent.features.at(0);
      if (!feature) return;
      const properties = feature.properties as PressedProperties | null;
      if (!properties) return;

      if (isClusterProperties(properties)) {
        userPannedRef.current = true;
        const source = museumsSourceRef.current;
        const center = centerOf(feature.geometry);
        if (!source || !center) return;
        const duration = reduceMotion ? 0 : CLUSTER_EXPAND_DURATION_MS;
        source
          .getClusterExpansionZoom(properties.cluster_id)
          .then((zoom) => {
            cameraRef.current?.flyTo({ center, zoom, duration });
          })
          .catch(() => {
            cameraRef.current?.flyTo({
              center,
              zoom: CLUSTER_EXPAND_ZOOM_FALLBACK,
              duration,
            });
          });
        return;
      }

      if (!onMuseumSelect) return;
      const museum = museums.find((m) => m.id === properties.museumId);
      if (museum) onMuseumSelect(museum);
    },
    [museums, onMuseumSelect, reduceMotion],
  );

  const handleDidFailLoadingMap = useCallback(() => {
    if (mapStyle === DARK_MAP_STYLE) {
      setDarkFailedWhenOnline(isOnline);
      return;
    }
    setHasLoadError(true);
    reportError(new Error('MuseumMapView failed to load map style'), {
      component: 'MuseumMapView',
      reason: 'maplibre_style_load_failed',
    });
  }, [isOnline, mapStyle]);

  const handleDidFinishLoadingMap = useCallback(() => {
    setHasLoadError(false);
    void offlinePackManager.refreshPacks();
    if (hasFittedRef.current) return;
    fitCameraToData();
  }, [fitCameraToData]);

  const handleDidFinishRenderingMapFully = useCallback(() => {
    if (__DEV__) perfStore.markRenderEnd();
  }, []);

  const isEmpty = !isUnknown && museums.length === 0;
  const visibleMuseumCount = museumCollection.features.length;
  const mapA11yLabel = t('museumDirectory.map_a11y_label', { count: visibleMuseumCount });

  if (initialViewState === null) {
    return (
      <View
        style={[styles.container, styles.loadingContainer]}
        accessibilityRole="progressbar"
        accessibilityLabel={t('museumDirectory.map_a11y_label', { count: 0 })}
      >
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Map
        accessibilityLabel={mapA11yLabel}
        accessibilityHint={t('museumDirectory.map_a11y_hint')}
        style={[
          styles.map,
          { borderColor: theme.cardBorder, backgroundColor: theme.pageGradient[0] },
        ]}
        mapStyle={mapStyle}
        onRegionDidChange={handleRegionDidChange}
        onDidFailLoadingMap={handleDidFailLoadingMap}
        onDidFinishLoadingMap={handleDidFinishLoadingMap}
        onDidFinishRenderingMapFully={handleDidFinishRenderingMapFully}
        attribution
        logo={false}
        compass={false}
      >
        <Camera ref={cameraRef} initialViewState={initialViewState} />
        <MuseumMapMarkers
          museumCollection={museumCollection}
          userCollection={userCollection}
          museumsSourceRef={museumsSourceRef}
          theme={theme}
          onMuseumPress={handleMuseumPress}
        />
      </Map>
      <MuseumMapStatusOverlay isEmpty={isEmpty} hasLoadError={hasLoadError} />
      {__DEV__ ? <PerfOverlay /> : null}
      {nearestCity ? (
        <OfflinePackPrompt
          visible={offlinePrompt.visible}
          cityName={nearestCity.cityName}
          packState={offlinePrompt.packState}
          errorVisible={offlinePrompt.errorVisible}
          onAccept={offlinePrompt.accept}
          onDecline={offlinePrompt.decline}
          onRetry={offlinePrompt.retry}
          onDismiss={offlinePrompt.dismiss}
          testID="museum-map-offline-prompt"
        />
      ) : null}
    </View>
  );
};
