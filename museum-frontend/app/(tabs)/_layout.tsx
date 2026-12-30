import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { TAB_BAR_FLOATING_GAP } from '@/shared/ui/tabBar';
import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic } from '@/shared/ui/tokens';

const TAB_BAR_VISUAL_HEIGHT = 64;

const TABS = [
  { name: 'home', title: 'tabs.home', icon: 'chatbubble-ellipses-outline' },
  { name: 'museums', title: 'tabs.museums', icon: 'business-outline' },
  { name: 'conversations', title: 'carnet.title', icon: 'book-outline' },
] as const;

export default function TabLayout() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: theme.textPrimary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: [
          styles.tabBar,
          {
            backgroundColor: theme.pageGradient[0],
            borderTopColor: theme.cardBorder,
            shadowColor: theme.shadowColor,
            height: TAB_BAR_VISUAL_HEIGHT,
            marginBottom: insets.bottom + TAB_BAR_FLOATING_GAP,
          },
        ],
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: null,
        }}
      />
      {TABS.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: t(title),
            tabBarIcon: ({ color, size }) => <Ionicons name={icon} size={size} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    borderTopWidth: 1,
    paddingBottom: semantic.card.gapSmall,
    paddingTop: semantic.card.gapSmall,
    marginHorizontal: semantic.form.gapLarge,
    borderRadius: semantic.badge.radiusFull,
    overflow: 'hidden',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  tabLabel: {
    fontSize: semantic.badge.fontSizeSmall,
    fontWeight: '700',
  },
});
