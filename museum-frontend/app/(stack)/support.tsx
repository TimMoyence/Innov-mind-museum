import { useState } from 'react';
import { Alert, Linking, Share, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import {
  SUPPORT_LINKS,
  getReadySupportChannels,
  isValidSupportUrl,
  type SupportChannelKey,
} from '@/shared/config/supportLinks';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { TextLines } from '@/shared/ui/TextLines';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

export default function SupportScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [status, setStatus] = useState<string | null>(null);
  const readyChannels = getReadySupportChannels();
  const body = [styles.body, { color: theme.textSecondary }];

  const openChannel = async (channelKey: SupportChannelKey) => {
    const channel = SUPPORT_LINKS[channelKey];
    if (!isValidSupportUrl(channel.url)) {
      Alert.alert(
        t('support.invalid_link'),
        t('support.invalid_link_body', { label: channel.label }),
      );
      return;
    }

    try {
      const supported = await Linking.canOpenURL(channel.url);
      if (!supported) {
        throw new Error('unsupported');
      }

      await Linking.openURL(channel.url);
      setStatus(t('support.channel_opened', { label: channel.label }));
    } catch {
      Alert.alert(t('support.unable_open_link'), t('support.manual_open', { url: channel.url }));
      setStatus(t('support.channel_failed', { label: channel.label }));
    }
  };

  const shareChannels = async () => {
    const channelLines = readyChannels.map(([, channel]) => `${channel.label}: ${channel.url}`);
    const shareTitle = t('support.share_title');
    await Share.share({
      title: shareTitle,
      message: [shareTitle, ...channelLines].join('\n'),
    });
    setStatus(t('support.links_shared'));
  };

  return (
    <LiquidScreen title={t('support.title')} scroll>
      <Text style={body}>{t('support.subtitle')}</Text>
      {status ? (
        <Text style={[styles.body, { color: theme.success }]} accessibilityLiveRegion="polite">
          {status}
        </Text>
      ) : null}

      <GlassCard>
        <Text style={body}>{t('tickets.noTicketsDesc')}</Text>
        <LiquidButton
          label={t('tickets.myTickets')}
          onPress={() => {
            router.push('/(stack)/tickets');
          }}
        />
        <LiquidButton
          variant="secondary"
          label={t('tickets.createTicket')}
          onPress={() => {
            router.push('/(stack)/create-ticket');
          }}
        />
      </GlassCard>

      <GlassCard title={t('support.scope_title')}>
        <TextLines
          lines={[t('support.scope_topics'), t('support.scope_response'), t('support.scope_team')]}
          style={body}
        />
        {readyChannels.map(([channelKey]) => (
          <LiquidButton
            key={channelKey}
            variant="secondary"
            iconName={channelKey === 'instagram' ? 'logo-instagram' : 'paper-plane-outline'}
            label={t(`support.open_${channelKey}`)}
            accessibilityLabel={t(`a11y.support.${channelKey}`)}
            accessibilityRole="link"
            onPress={() => openChannel(channelKey)}
          />
        ))}
        <LiquidButton
          variant="secondary"
          iconName="share-outline"
          label={t('support.share_channels')}
          accessibilityLabel={t('a11y.support.share')}
          disabled={readyChannels.length === 0}
          onPress={shareChannels}
        />
      </GlassCard>
      <LiquidButton
        variant="secondary"
        label={t('settings.privacy_short')}
        accessibilityLabel={t('a11y.settings.privacy_link')}
        onPress={() => {
          router.push('/(stack)/privacy');
        }}
      />
    </LiquidScreen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: semantic.form.labelSize },
});
