import '../../helpers/test-utils';
import { act, renderHook } from '@testing-library/react-native';

import { useSharePoster } from '@/features/chat/application/useSharePoster';

const mockCapture = jest.fn<Promise<string>, []>();
const mockShare = jest.fn<Promise<void>, [string]>();
jest.mock('react-native-view-shot', () => ({ captureRef: () => mockCapture() }));
jest.mock('expo-sharing', () => ({ shareAsync: (uri: string) => mockShare(uri) }));

describe('useSharePoster', () => {
  it.each(['/tmp/affiche.png', 'file:///tmp/affiche.png'])(
    'hands %s over as one file',
    async (path) => {
      mockCapture.mockResolvedValue(path);
      const { result } = renderHook(() => useSharePoster({ current: null }));

      await act(() => result.current.share());

      expect(mockShare).toHaveBeenLastCalledWith('file:///tmp/affiche.png');
    },
  );

  it('is busy until the share sheet closes', async () => {
    let close: () => void = () => undefined;
    mockCapture.mockResolvedValue('/tmp/affiche.png');
    mockShare.mockReturnValue(
      new Promise((resolve) => {
        close = resolve;
      }),
    );
    const { result } = renderHook(() => useSharePoster({ current: null }));

    let sharing: Promise<void> = Promise.resolve();
    act(() => {
      sharing = result.current.share();
    });
    expect(result.current.isSharing).toBe(true);

    await act(async () => {
      await Promise.resolve();
      close();
      await sharing;
    });
    expect(result.current.isSharing).toBe(false);
  });
});
