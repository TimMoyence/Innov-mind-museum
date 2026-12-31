import { useEffect, useState, type RefObject } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { VisitPoster as Poster } from '@/features/chat/application/visitPosters';
import { POSTER_PIXELS } from '@/features/chat/application/useSharePoster';
import { formatAppDate } from '@/shared/lib/formatDate';
import { darkSurfaceColors, darkTextColors, primaryScale } from '@/shared/ui/tokens.generated';

interface VisitPosterProps {
  readonly poster: Poster;
  readonly width: number;
  readonly onReady: () => void;
  readonly ref?: RefObject<View | null>;
}

const joined = (...parts: (string | null | undefined)[]): string =>
  parts.filter(Boolean).join(' · ');

export const VisitPoster = ({ poster, width, onReady, ref }: VisitPosterProps) => {
  const { i18n } = useTranslation();
  const [isPhotoMissing, setIsPhotoMissing] = useState(false);
  const { title, artist, museum, question, askedAt } = poster;
  const photo = isPhotoMissing ? undefined : poster.photo;
  const hasPhoto = photo !== undefined;

  useEffect(() => {
    if (!hasPhoto) onReady();
  }, [hasPhoto, onReady]);

  const size = (pixels: number): number => (pixels * width) / POSTER_PIXELS.width;
  const line = (pixels: number, color: string) => ({
    fontSize: size(pixels),
    lineHeight: size(pixels * 1.35),
    color,
  });
  const artwork = question ? joined(title, artist) : artist;

  return (
    <View
      ref={ref}
      testID="visit-poster"
      collapsable={false}
      style={[styles.poster, { width, height: size(POSTER_PIXELS.height), padding: size(72) }]}
    >
      {photo ? (
        <>
          <Image
            testID="visit-poster-photo"
            source={{ uri: photo.url }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            onLoad={onReady}
            onError={() => {
              setIsPhotoMissing(true);
            }}
          />
          <Shade width={width} height={size(POSTER_PIXELS.height)} />
        </>
      ) : null}
      <Text
        testID="visit-poster-headline"
        style={[styles.headline, { fontSize: size(104), lineHeight: size(110) }]}
        numberOfLines={5}
        adjustsFontSizeToFit
        allowFontScaling={false}
      >
        {question ?? title}
      </Text>
      {artwork ? (
        <Text
          style={[line(32, darkTextColors.primary), { marginTop: size(36) }]}
          numberOfLines={2}
          allowFontScaling={false}
        >
          {artwork}
        </Text>
      ) : null}
      <View style={[styles.footer, { marginTop: size(44), gap: size(24) }]}>
        <Text
          style={[styles.place, line(28, primaryScale['100'])]}
          numberOfLines={2}
          allowFontScaling={false}
        >
          {joined(museum, formatAppDate(askedAt, i18n.language, { dateStyle: 'long' }))}
        </Text>
        <Text style={[styles.brand, line(28, darkTextColors.primary)]} allowFontScaling={false}>
          Musaium
        </Text>
      </View>
      {photo?.credit ? (
        <Text
          testID="visit-poster-credit"
          style={[line(20, primaryScale['100']), { marginTop: size(16) }]}
          allowFontScaling={false}
        >
          {photo.credit}
        </Text>
      ) : null}
    </View>
  );
};

const Shade = ({ width, height }: { width: number; height: number }) => (
  <Svg testID="visit-poster-shade" style={styles.shade} width={width} height={height}>
    <Defs>
      <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0.42" stopColor={darkSurfaceColors.default} stopOpacity="0" />
        <Stop offset="0.78" stopColor={darkSurfaceColors.default} stopOpacity="0.9" />
      </LinearGradient>
    </Defs>
    <Rect width={width} height={height} fill="url(#shade)" />
  </Svg>
);

const styles = StyleSheet.create({
  poster: {
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: darkSurfaceColors.default,
  },
  shade: { position: 'absolute', top: 0, start: 0 },
  headline: { color: darkTextColors.primary, fontWeight: '600', letterSpacing: -1 },
  footer: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  place: { flexShrink: 1 },
  brand: { fontWeight: '600' },
});
