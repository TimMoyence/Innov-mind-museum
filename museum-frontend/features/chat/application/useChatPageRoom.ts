import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardVisible } from '@/shared/ui/hooks/useKeyboardVisible';
import { semantic } from '@/shared/ui/tokens';

export const useChatPageRoom = (): { paddingTop: number; paddingBottom: number } => {
  const { top, bottom } = useSafeAreaInsets();
  const systemBar = useKeyboardVisible() ? 0 : bottom;
  return {
    paddingTop: top + semantic.card.gapSmall,
    paddingBottom: Math.max(systemBar, semantic.card.paddingCompact),
  };
};
