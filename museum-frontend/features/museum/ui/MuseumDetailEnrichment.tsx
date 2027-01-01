import { Linking, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/ui/ErrorState';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton, type LiquidButtonProps } from '@/shared/ui/LiquidButton';
import { TextLines } from '@/shared/ui/TextLines';
import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, radius, semantic, space } from '@/shared/ui/tokens';

import {
  formatOpeningHours,
  type OpeningHoursDisplay,
} from '../application/opening-hours.formatter';
import type { UseMuseumEnrichmentResult } from '../application/useMuseumEnrichment';

interface MuseumDetailEnrichmentProps {
  enrichment: UseMuseumEnrichmentResult;
  hasPhoto: boolean;
  description?: string;
  website?: string | null;
  phone?: string;
}

const RECORDS = [
  { field: 'admissionFees', title: 'museum.admission' },
  { field: 'collections', title: 'museum.collections' },
  { field: 'currentExhibitions', title: 'museum.exhibitions' },
  { field: 'accessibility', title: 'museum.accessibility' },
] as const;

const humanizeKey = (key: string): string => {
  const words = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

type DetailValue = string | number | boolean | object | null | undefined;

const toText = (value: DetailValue): string => {
  if (Array.isArray(value)) return value.map(toText).filter(Boolean).join(', ');
  if (typeof value === 'object') return toLines(value).join(' · ');
  return value === undefined ? '' : String(value);
};

const toLines = (record: object | null | undefined): string[] =>
  Array.isArray(record)
    ? []
    : Object.entries<DetailValue>({ ...record }).flatMap(([key, value]) => {
        const text = toText(value);
        return text ? [`${humanizeKey(key)} : ${text}`] : [];
      });

const Skeleton = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <View
      testID="museum-detail-skeleton"
      style={styles.skeleton}
      accessibilityRole="progressbar"
      accessibilityLabel={t('museum.loading_details')}
    >
      {(['40%', '100%', '85%', '60%'] as const).map((width) => (
        <View key={width} style={[styles.line, { width, backgroundColor: theme.surface }]} />
      ))}
    </View>
  );
};

const TextCard = ({ title, lines }: { title: string; lines: string[] }) => {
  const { theme } = useTheme();
  if (lines.length === 0) return null;
  return (
    <GlassCard title={title}>
      <TextLines lines={lines} style={[styles.text, { color: theme.textSecondary }]} />
    </GlassCard>
  );
};

interface HoursCardProps {
  hours: OpeningHoursDisplay;
  isStatusKnown: boolean;
}

const HoursCard = ({ hours, isStatusKnown }: HoursCardProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const color = {
    positive: theme.success,
    warning: theme.warningText,
    neutral: theme.textSecondary,
  }[hours.tone];
  if (!isStatusKnown && hours.weeklyLines.length === 0) return null;
  return (
    <GlassCard title={t('museum.opening_hours')}>
      {isStatusKnown ? (
        <View style={styles.row}>
          <Ionicons name="time-outline" size={16} color={color} />
          <Text style={[styles.hours, { color }]}>{hours.label}</Text>
        </View>
      ) : null}
      <TextLines lines={hours.weeklyLines} style={[styles.text, { color: theme.textSecondary }]} />
    </GlassCard>
  );
};

interface ContactProps {
  name: string;
  label?: string;
  url: string;
  icon: LiquidButtonProps['iconName'];
}

const Contact = ({ name, label, url, icon }: ContactProps) =>
  label ? (
    <LiquidButton
      variant="secondary"
      size="sm"
      iconName={icon}
      label={label}
      accessibilityLabel={name}
      accessibilityRole="link"
      onPress={() => {
        void Linking.openURL(url).catch(() => undefined);
      }}
    />
  ) : null;

interface LoadStateProps {
  status: UseMuseumEnrichmentResult['status'];
  hasAnswer: boolean;
  isKnown: boolean;
  onRetry: () => void;
}

const LoadState = ({ status, hasAnswer, isKnown, onRetry }: LoadStateProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  if (status === 'loading' && !hasAnswer) return <Skeleton />;
  if (status === 'error') {
    return (
      <ErrorState
        title={t('museumDirectory.enrichment.failed_title')}
        onRetry={onRetry}
        testID="museum-info-error"
      />
    );
  }
  return isKnown ? null : (
    <Text style={[styles.text, { color: theme.textSecondary }]}>
      {t('museumDirectory.enrichment.additional_info_unavailable')}
    </Text>
  );
};

const hostOf = (website: string | null | undefined): string | undefined =>
  /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(website ?? '')?.[1];

export const MuseumDetailEnrichment = ({
  enrichment: { data, status, refresh },
  hasPhoto,
  description,
  website = data?.website,
  phone = data?.phone ?? '',
}: MuseumDetailEnrichmentProps) => {
  const { t } = useTranslation();

  const about = [description, data?.summary].filter((line): line is string => Boolean(line));
  const hours = data ? formatOpeningHours(data.openingHours, t) : null;
  const records = RECORDS.map(({ field, title }) => ({ title, lines: toLines(data?.[field]) }));
  const host = hostOf(website);
  const hasContact = [host, phone].some(Boolean);
  const isKnown = [
    hasPhoto,
    hours,
    hasContact,
    about.length,
    ...records.map(({ lines }) => lines.length),
  ].some(Boolean);

  return (
    <>
      <TextCard title={t('museum.about')} lines={about} />
      {hours ? <HoursCard hours={hours} isStatusKnown={status === 'ready'} /> : null}
      {records.map(({ title, lines }) => (
        <TextCard key={title} title={t(title)} lines={lines} />
      ))}
      {hasContact ? (
        <View style={styles.row}>
          <Contact
            name={t('museum.website')}
            label={host}
            url={String(website)}
            icon="globe-outline"
          />
          <Contact
            name={t('museum.phone')}
            label={phone}
            url={`tel:${phone}`}
            icon="call-outline"
          />
        </View>
      ) : null}

      <LoadState status={status} hasAnswer={data !== null} isKnown={isKnown} onRetry={refresh} />
    </>
  );
};

const styles = StyleSheet.create({
  text: { fontSize: fontSize.sm, lineHeight: space['5.5'] },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: semantic.section.gapTight,
  },
  hours: { fontSize: fontSize.sm, fontWeight: '600' },
  skeleton: { gap: space['2'] },
  line: { height: space['3'], borderRadius: radius.DEFAULT },
});
