import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardPage } from './KeyboardPage';
import { ScreenHeader } from './ScreenHeader';
import { useTheme } from './ThemeContext';
import { semantic } from './tokens';

interface LiquidScreenProps {
  children: ReactNode;
  title?: string;
  isTab?: boolean;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export const LiquidScreen = ({
  children,
  title,
  isTab,
  scroll,
  contentStyle,
}: LiquidScreenProps) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[
        styles.scroll,
        { paddingBottom: insets.bottom + semantic.screen.padding },
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {children}
    </ScrollView>
  ) : (
    children
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.pageGradient[0] }]}>
      <View
        style={[
          styles.content,
          title !== undefined && [
            styles.page,
            { paddingTop: insets.top + semantic.screen.gapSmall },
          ],
          contentStyle,
        ]}
      >
        {title === undefined ? null : <ScreenHeader title={title} isTab={isTab} />}
        {isTab || (scroll && Platform.OS === 'android') ? (
          <KeyboardPage style={isTab ? styles.tab : undefined}>{body}</KeyboardPage>
        ) : (
          body
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: 1180,
    alignSelf: 'center',
  },
  page: { paddingHorizontal: semantic.card.paddingLarge },
  tab: { gap: semantic.card.gapSmall },
  scroll: { gap: semantic.screen.gapSmall },
});
