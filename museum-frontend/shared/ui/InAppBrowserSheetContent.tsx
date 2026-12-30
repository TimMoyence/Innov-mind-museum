import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { WebView } from 'react-native-webview';
import type { WebView as WebViewType } from 'react-native-webview';

import { LiquidButton } from '@/shared/ui/LiquidButton';
import { RoundButton } from '@/shared/ui/RoundButton';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space, fontSize as fontSizeTokens } from './tokens';

interface InAppBrowserSheetContentProps {
  url: string;
  close: () => void;
}

export const InAppBrowserSheetContent = ({ url, close }: InAppBrowserSheetContentProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const webRef = useRef<WebViewType>(null);
  const [loading, setLoading] = useState(true);
  const [canGoBack, setCanGoBack] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(url);
  const [loadError, setLoadError] = useState(false);

  const handleOpenSystem = useCallback(() => {
    if (currentUrl) void Linking.openURL(currentUrl);
  }, [currentUrl]);

  const handleBack = useCallback(() => {
    webRef.current?.goBack();
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: theme.surface, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: theme.cardBorder }]}>
        <RoundButton
          testID="in-app-browser-close"
          icon="close"
          label={t('common.close')}
          onPress={close}
        />
        <View style={styles.urlBar}>
          <Text
            style={[styles.urlText, { color: theme.textSecondary }]}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {safeHostFromUrl(currentUrl)}
          </Text>
        </View>
        <RoundButton
          testID="in-app-browser-back"
          icon="chevron-back"
          label={t('common.back')}
          isDisabled={!canGoBack}
          onPress={handleBack}
        />
        <RoundButton
          testID="in-app-browser-open-system"
          icon="open-outline"
          label={t('inAppBrowser.openSystem')}
          onPress={handleOpenSystem}
        />
      </View>

      {loading ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator color={theme.primary} size="large" />
        </View>
      ) : null}

      {loadError ? (
        <View style={styles.errorOverlay}>
          <Ionicons name="cloud-offline-outline" size={48} color={theme.textTertiary} />
          <Text style={[styles.errorText, { color: theme.textSecondary }]}>
            {t('inAppBrowser.loadError')}
          </Text>
          <LiquidButton label={t('inAppBrowser.openSystem')} onPress={handleOpenSystem} />
        </View>
      ) : null}

      <WebView
        ref={webRef}
        source={{ uri: url }}
        onLoadStart={() => {
          setLoading(true);
          setLoadError(false);
        }}
        onLoadEnd={() => {
          setLoading(false);
        }}
        onError={() => {
          setLoading(false);
          setLoadError(true);
        }}
        onHttpError={(syntheticEvent) => {
          const status = syntheticEvent.nativeEvent.statusCode;
          if (status >= 400) {
            setLoading(false);
            setLoadError(true);
          }
        }}
        onNavigationStateChange={(nav) => {
          setCanGoBack(nav.canGoBack);
          setCurrentUrl(nav.url);
        }}
        onShouldStartLoadWithRequest={(request) => {
          const next = request.url;
          if (next.startsWith('http://') || next.startsWith('https://')) return true;
          if (next.startsWith('mailto:') || next.startsWith('tel:')) {
            void Linking.openURL(next);
            return false;
          }
          return false;
        }}
        originWhitelist={['http://*', 'https://*']}
        javaScriptCanOpenWindowsAutomatically={false}
        startInLoadingState
        allowsBackForwardNavigationGestures={Platform.OS === 'ios'}
        style={styles.webview}
      />
    </View>
  );
};

function safeHostFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: semantic.badge.paddingX,
    paddingVertical: semantic.badge.paddingX,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: semantic.card.gapTiny,
  },
  urlBar: {
    flex: 1,
    paddingHorizontal: semantic.badge.paddingX,
  },
  urlText: {
    fontSize: semantic.form.labelSize,
    fontWeight: '500',
    textAlign: 'center',
  },
  webview: {
    flex: 1,
  },
  errorOverlay: {
    position: 'absolute',
    top: semantic.media.safeAreaTop,
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space['8'],
    gap: semantic.screen.gap,
    zIndex: 20,
  },
  errorText: {
    fontSize: fontSizeTokens['base-'],
    textAlign: 'center',
  },
  loadingOverlay: {
    position: 'absolute',
    top: semantic.media.safeAreaTop,
    start: 0,
    end: 0,
    alignItems: 'center',
    paddingTop: semantic.modal.padding,
    zIndex: 10,
  },
});
