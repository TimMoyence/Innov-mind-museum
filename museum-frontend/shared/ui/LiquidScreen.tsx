import type { ReactNode } from 'react';
import { ScrollView, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from './ScreenHeader';
import { useTheme } from './ThemeContext';
import { semantic } from './tokens';

interface LiquidScreenProps {
  children: ReactNode;
  title?: string;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export const LiquidScreen = ({ children, title, scroll, contentStyle }: LiquidScreenProps) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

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
        {title === undefined ? null : <ScreenHeader title={title} />}
        {scroll ? (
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
  scroll: { gap: semantic.screen.gapSmall },
});
