import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Sentry from '@sentry/react-native';
import * as Updates from 'expo-updates';
import i18n from '@/shared/i18n/i18n';
import { ErrorState } from './ErrorState';
import { useTheme } from './ThemeContext';
import { space } from './tokens';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    Sentry.captureException(error, {
      contexts: { react: { componentStack: info.componentStack ?? undefined } },
    });
  }

  private handleReload = async () => {
    try {
      if (!__DEV__) {
        await Updates.reloadAsync();
      }
    } catch {}
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return <CrashScreen onReload={this.handleReload} />;
  }
}

function CrashScreen({ onReload }: { onReload: () => Promise<void> }) {
  const { theme } = useTheme();
  return (
    <View
      style={[styles.container, { backgroundColor: theme.pageGradient[0] }]}
      testID="crash-screen"
    >
      <ErrorState
        title={i18n.t('error.boundaryTitle', { defaultValue: 'Something went wrong' })}
        description={i18n.t('error.boundarySubtitle', {
          defaultValue: 'The app encountered an unexpected error. Your data is safe.',
        })}
        retryLabel={i18n.t('error.boundaryReload', { defaultValue: 'Reload' })}
        onRetry={onReload}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: space['8'] },
});
