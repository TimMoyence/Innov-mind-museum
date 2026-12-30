import { router } from 'expo-router';

import { goBack } from '@/shared/lib/goBack';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn() },
}));

describe('goBack', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns to the previous page', () => {
    jest.mocked(router.canGoBack).mockReturnValue(true);
    goBack();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('opens the home page when nothing comes before', () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);
    goBack();
    expect(router.replace).toHaveBeenCalledWith('/');
    expect(router.back).not.toHaveBeenCalled();
  });
});
