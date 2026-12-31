import '../helpers/test-utils';

import { mockServer } from '../helpers/composer-screen.setup';
import { BORDEAUX, inHome, mockSuggestions, openHome, touchIn } from '../helpers/home-screen.setup';

const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');

describe("MUS-3 · un autre musée se choisit dans l'onglet Musées", () => {
  it('opens the museums tab, never another screen', async () => {
    mockSuggestions.detectMuseum.mockResolvedValue({
      museumId: 7,
      name: 'CAPC',
      distance: 40,
      confidence: 0.6,
    });
    await openHome({ position: BORDEAUX });
    await touchIn(inHome(), 'Choisir un autre musée');

    expect(router.push.mock.calls).toEqual([['/(tabs)/museums']]);
    expect(mockServer.createSession).not.toHaveBeenCalled();
  });
});
