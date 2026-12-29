import { act, renderHook } from '@testing-library/react-native';

import { makeAssistantMessage } from '../helpers/factories';
import { useReadAloud } from '@/features/chat/application/useReadAloud';
import {
  isReadingAloud,
  useAudioDescriptionStore,
} from '@/features/settings/infrastructure/audioDescriptionStore';

const mockSetting = { enabled: true };
jest.mock('@/features/settings/application/useAudioDescriptionMode', () => ({
  useAudioDescriptionMode: () => mockSetting,
}));

const mockTogglePlayback = jest.fn();
const mockStopPlayback = jest.fn();
jest.mock('@/features/chat/application/useTextToSpeech', () => ({
  useTextToSpeech: () => ({ togglePlayback: mockTogglePlayback, stopPlayback: mockStopPlayback }),
}));

type Params = Parameters<typeof useReadAloud>[0];

const deliver = async (params: Partial<Params>) => {
  const view = renderHook((props: Params) => useReadAloud(props), {
    initialProps: { arrived: null, locale: 'fr-FR', isListening: false, ...params },
  });
  await act(() => Promise.resolve());
  return view;
};

beforeEach(() => {
  mockSetting.enabled = true;
  mockTogglePlayback.mockReset().mockResolvedValue(true);
  mockStopPlayback.mockReset();
});

describe('useReadAloud', () => {
  it('reads an answer once, even when the screen renders again', async () => {
    const arrived = makeAssistantMessage({ id: 'a', text: '1822.' });
    const { rerender } = await deliver({ arrived });
    rerender({ arrived, locale: 'en-US', isListening: false });
    expect(mockTogglePlayback.mock.calls).toEqual([['a', undefined]]);
  });

  it('never reads an answer kept on the phone', async () => {
    await deliver({ arrived: makeAssistantMessage({ text: '1822.', cached: true }) });
    expect(mockTogglePlayback).not.toHaveBeenCalled();
  });

  it('asks for no voice when an answer is only pictures', async () => {
    await deliver({ arrived: makeAssistantMessage({ text: '', metadata: { images: [] } }) });
    expect(mockTogglePlayback).not.toHaveBeenCalled();
  });

  it('starts nothing while the visitor is speaking', async () => {
    const { result } = await deliver({ isListening: true });
    await act(async () => {
      await result.current.toggleSpeech(makeAssistantMessage({ text: '1822.' }));
    });
    expect(mockTogglePlayback).not.toHaveBeenCalled();
  });

  it('stops when the visitor starts speaking', async () => {
    const { rerender } = await deliver({});
    expect(mockStopPlayback).not.toHaveBeenCalled();
    rerender({ arrived: null, locale: 'fr-FR', isListening: true });
    expect(mockStopPlayback).toHaveBeenCalledTimes(1);
  });
});

describe('isReadingAloud', () => {
  it.each([
    [true, false, true],
    [true, true, false],
    [false, false, false],
  ])('enabled %s, hushed %s: %s', (enabled, isHushed, expected) => {
    const state = useAudioDescriptionStore.getInitialState();
    expect(isReadingAloud({ ...state, enabled, isHushed })).toBe(expected);
  });
});
