import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  type StyleProp,
  StyleSheet,
  type ViewStyle,
} from 'react-native';

import { useKeyboardVisible } from './hooks/useKeyboardVisible';

interface KeyboardPageProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const KeyboardPage = ({ children, style }: KeyboardPageProps) => {
  const isKeyboardOpen = useKeyboardVisible();

  return (
    <KeyboardAvoidingView
      style={[styles.page, style]}
      behavior="padding"
      enabled={Platform.OS === 'ios' || isKeyboardOpen}
    >
      {children}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({ page: { flex: 1 } });
