import { AccessibilityInfo } from 'react-native';

import { useAccessibilityPreference } from './useAccessibilityPreference';

const readScreenReader = (): Promise<boolean> => AccessibilityInfo.isScreenReaderEnabled();

export function useScreenReader(): boolean {
  return useAccessibilityPreference(readScreenReader, 'screenReaderChanged');
}
