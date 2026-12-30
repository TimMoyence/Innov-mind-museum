import { type ComponentProps, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { isHttpsUrl } from '@musaium/shared/museum';
import { useTranslation } from 'react-i18next';

import { useStartConversation } from '@/features/chat/application/useStartConversation';
import { getCategoryStyle } from '@/features/museum/application/categoryColor';
import { formatDistance } from '@/features/museum/application/formatDistance';
import { openInNativeMaps } from '@/features/museum/application/openInNativeMaps';
import { useBrandedTheme } from '@/features/museum/application/useBrandedTheme';
import { useMuseumBranding } from '@/features/museum/application/useMuseumBranding';
import type { MuseumCategory } from '@/features/museum/application/useMuseumDirectory';
import { useMuseumEnrichment } from '@/features/museum/application/useMuseumEnrichment';
import { MuseumDetailEnrichment } from '@/features/museum/ui/MuseumDetailEnrichment';
import { MuseumLogo } from '@/features/museum/ui/MuseumLogo';
import { ErrorState } from '@/shared/ui/ErrorState';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, radius, semantic, space } from '@/shared/ui/tokens';

const toNumber = (param = ''): number | undefined =>
  param.trim() !== '' && Number.isFinite(Number(param)) ? Number(param) : undefined;

interface BadgeProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  color: string;
  label: string;
}

const Badge = ({ icon, color, label }: BadgeProps) => (
  <View style={[styles.badge, { backgroundColor: `${color}1A` }]}>
    <Ionicons name={icon} size={14} color={color} />
    <Text style={[styles.badgeText, { color }]}>{label}</Text>
  </View>
);

interface PlaceCardProps {
  name: string;
  logoUrl?: string;
  type?: MuseumCategory;
  address?: string;
  distance?: number;
  color: string;
}

const PlaceCard = ({ name, logoUrl, type, address, distance, color }: PlaceCardProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const category = type && getCategoryStyle(type);
  return (
    <GlassCard style={styles.place}>
      <MuseumLogo logoUrl={logoUrl} museumName={name} />
      {category ? (
        <Badge icon="business-outline" color={category.color} label={t(category.labelKey)} />
      ) : null}
      {address ? (
        <Text style={[styles.address, { color: theme.textSecondary }]}>{address}</Text>
      ) : null}
      {distance !== undefined ? (
        <Badge icon="navigate-outline" color={color} label={formatDistance(distance, t)} />
      ) : null}
    </GlassCard>
  );
};

export default function MuseumDetailScreen() {
  const { t, i18n } = useTranslation();
  const { theme: appTheme } = useTheme();
  const params = useLocalSearchParams<{
    id?: string;
    name?: string;
    address?: string;
    description?: string;
    latitude?: string;
    longitude?: string;
    distanceMeters?: string;
    museumType?: MuseumCategory;
    imageUrl?: string;
    website?: string;
    phone?: string;
  }>();
  const { name = '' } = params;

  const id = toNumber(params.id) ?? 0;
  const museumId = id > 0 ? id : null;
  const lat = toNumber(params.latitude);
  const lng = toNumber(params.longitude);
  const coordinates = lat !== undefined && lng !== undefined ? { lat, lng } : undefined;

  const { isCreating, error, setError, startConversation } = useStartConversation();
  const enrichment = useMuseumEnrichment(museumId, i18n.language);
  const { branding } = useMuseumBranding(museumId);
  const theme = useBrandedTheme(appTheme, branding);
  const tint = branding.primaryColor ? theme : undefined;

  const photo = enrichment.data?.imageUrl ?? params.imageUrl ?? '';
  const [brokenPhoto, setBrokenPhoto] = useState<string>();
  const hasPhoto = isHttpsUrl(photo) && photo !== brokenPhoto;

  return (
    <LiquidScreen title={name || t('museumDirectory.detail_title')} scroll>
      <LiquidButton
        iconName="chatbubble-outline"
        label={t('museumDirectory.start_chat')}
        testID="museum-start-chat"
        tint={tint}
        loading={isCreating}
        onPress={() =>
          startConversation({
            museumMode: true,
            museumId: museumId ?? undefined,
            museumName: name || undefined,
            museumAddress: params.address,
            coordinates,
          })
        }
      />
      {coordinates ? (
        <LiquidButton
          variant="secondary"
          iconName="navigate-outline"
          label={t('museumDirectory.open_in_maps')}
          testID="museum-directions"
          tint={tint}
          onPress={() => {
            openInNativeMaps(coordinates);
          }}
        />
      ) : null}
      {error ? (
        <ErrorState
          title={error}
          onDismiss={() => {
            setError(null);
          }}
          testID="error-notice"
        />
      ) : null}

      {hasPhoto ? (
        <Image
          source={{ uri: photo }}
          style={[styles.photo, { backgroundColor: theme.surface }]}
          contentPosition="top"
          onError={() => {
            setBrokenPhoto(photo);
          }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={name}
        />
      ) : null}

      <PlaceCard
        name={name}
        logoUrl={branding.logoUrl}
        type={params.museumType}
        address={params.address}
        distance={toNumber(params.distanceMeters)}
        color={theme.primary}
      />

      <MuseumDetailEnrichment
        enrichment={enrichment}
        hasPhoto={hasPhoto}
        description={params.description}
        website={params.website}
        phone={params.phone}
      />
    </LiquidScreen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg },
  place: { alignItems: 'center' },
  address: { fontSize: fontSize.sm, lineHeight: space['5'], textAlign: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.card.gapTiny,
    paddingHorizontal: space['2.5'],
    paddingVertical: space['1'],
    borderRadius: radius.DEFAULT,
  },
  badgeText: { fontSize: semantic.form.labelSize, fontWeight: '700' },
});
