import type { ComponentProps, ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, radius, semantic, space } from '@/shared/ui/tokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface SheetPageProps {
  readonly icon?: IconName;
  readonly title: string;
  readonly top?: ReactNode;
  readonly footer: ReactNode;
  readonly children: ReactNode;
}

export const SheetPage = ({ icon, title, top, footer, children }: SheetPageProps) => {
  const { theme } = useTheme();

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        {top}
        {icon ? (
          <View style={[styles.icon, { backgroundColor: theme.primaryTint }]}>
            <Ionicons name={icon} size={36} color={theme.primary} />
          </View>
        ) : null}
        <Text accessibilityRole="header" style={[styles.title, { color: theme.textPrimary }]}>
          {title}
        </Text>
        {children}
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: theme.separator }]}>{footer}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'stretch',
    paddingHorizontal: semantic.screen.paddingXL,
    paddingTop: semantic.media.safeAreaTop,
    paddingBottom: semantic.screen.paddingLarge,
    gap: semantic.modal.padding,
  },
  icon: {
    alignSelf: 'center',
    width: space['18'],
    height: space['18'],
    borderRadius: radius['5xl'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: fontSize['2xl'], fontWeight: '700', textAlign: 'center' },
  footer: {
    gap: semantic.card.gapSmall,
    paddingHorizontal: semantic.screen.paddingXL,
    paddingVertical: semantic.modal.padding,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
