import { renderHook, act } from '@testing-library/react-native';
import { useDailyArt, DISMISSED_KEY } from '@/features/daily-art/application/useDailyArt';
import type { DailyArtwork } from '@/features/daily-art/infrastructure/dailyArtApi';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

const mockFetchDailyArt = jest.fn<Promise<DailyArtwork>, []>();

jest.mock('@/features/daily-art/infrastructure/dailyArtApi', () => ({
  fetchDailyArt: (...args: unknown[]) => mockFetchDailyArt(...(args as [])),
}));

jest.mock('react-i18next', () => ({
  useTranslation: (): { i18n: { language: string } } => ({ i18n: { language: 'fr' } }),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';

const sampleArtwork: DailyArtwork = {
  title: 'Starry Night',
  artist: 'Vincent van Gogh',
  year: '1889',
  imageUrl: 'https://example.com/starry-night.jpg',
  description: 'A swirling night sky over a village.',
  funFact: 'Painted from memory during his stay at the asylum.',
  museum: 'MoMA',
};

const todayKey = (): string => new Date().toISOString().slice(0, 10);

describe('useDailyArt', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchDailyArt.mockResolvedValue(sampleArtwork);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
    (AsyncStorage.setItem as jest.Mock).mockResolvedValue(undefined);
  });

  const open = async () => {
    const view = renderHook(() => useDailyArt());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return view;
  };

  it('gives the artwork in the language of the app', async () => {
    const { result } = await open();

    expect(mockFetchDailyArt).toHaveBeenCalledTimes(1);
    expect(mockFetchDailyArt).toHaveBeenCalledWith('fr');
    expect(result.current.artwork).toEqual(sampleArtwork);
  });

  it('gives nothing when the server does not answer', async () => {
    mockFetchDailyArt.mockRejectedValue(new Error('Network failure'));
    const { result } = await open();

    expect(result.current.artwork).toBeNull();
  });

  it('is put away for the day once dismissed', async () => {
    const { result } = await open();
    await act(async () => {
      await result.current.dismiss();
    });

    expect(result.current.artwork).toBeNull();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(DISMISSED_KEY, todayKey());
  });

  it('asks nothing to the server on a dismissed day', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(todayKey());
    const { result } = await open();

    expect(result.current.artwork).toBeNull();
    expect(mockFetchDailyArt).not.toHaveBeenCalled();
  });
});
