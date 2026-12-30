import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const TAB_BAR_FLOATING_GAP = 12;

export const useTabBarSpace = (): number =>
  useBottomTabBarHeight() + TAB_BAR_FLOATING_GAP + useSafeAreaInsets().bottom;
