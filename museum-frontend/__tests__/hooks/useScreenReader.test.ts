import '@/__tests__/helpers/test-utils';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { useScreenReader } from '@/shared/ui/hooks/useScreenReader';

describe('useScreenReader', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('follows the screen reader, from its state at launch to its later changes', async () => {
    const listeners = new Map<string, (value: boolean) => void>();
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const listen = jest.spyOn(AccessibilityInfo, 'addEventListener') as unknown as jest.Mock;
    listen.mockImplementation((event: string, listener: (value: boolean) => void) => {
      listeners.set(event, listener);
      return { remove: jest.fn() };
    });

    const { result } = renderHook(() => useScreenReader());
    expect(result.current).toBe(false);
    await waitFor(() => {
      expect(result.current).toBe(true);
    });

    act(() => {
      listeners.get('screenReaderChanged')?.(false);
    });
    expect(result.current).toBe(false);
  });
});
