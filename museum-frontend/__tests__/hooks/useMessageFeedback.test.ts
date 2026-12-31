import { act, renderHook } from '@testing-library/react-native';

import { useMessageFeedback } from '@/features/chat/application/useMessageFeedback';

const mockSetMessageFeedback = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    setMessageFeedback: (...args: unknown[]) => mockSetMessageFeedback(...args) as unknown,
  },
}));

describe('useMessageFeedback', () => {
  it('keeps what the server recorded, message by message', async () => {
    const { result } = renderHook(() => useMessageFeedback());

    mockSetMessageFeedback.mockResolvedValue({ status: 'created' });
    await act(() => result.current.sendFeedback('a', 'positive'));
    await act(() => result.current.sendFeedback('b', 'negative'));
    expect([...result.current.feedbackById]).toEqual([
      ['a', 'positive'],
      ['b', 'negative'],
    ]);

    mockSetMessageFeedback.mockResolvedValue({ status: 'updated' });
    await act(() => result.current.sendFeedback('a', 'negative'));
    mockSetMessageFeedback.mockResolvedValue({ status: 'removed' });
    await act(() => result.current.sendFeedback('b', 'negative'));
    expect([...result.current.feedbackById]).toEqual([['a', 'negative']]);
  });

  it('changes nothing when the server refuses', async () => {
    mockSetMessageFeedback.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useMessageFeedback());

    await act(() =>
      expect(result.current.sendFeedback('a', 'positive')).rejects.toThrow('offline'),
    );

    expect(result.current.feedbackById.size).toBe(0);
  });
});
