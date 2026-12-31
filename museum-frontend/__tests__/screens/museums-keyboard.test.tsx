import { openMuseums } from '../helpers/museums-screen.setup';
import { androidKeyboardRooms } from '../helpers/keyboard';

describe('CLA-1 · onglet Musées, clavier ouvert', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('CLA-1 · la liste se réduit puis reprend sa hauteur', async () => {
    expect(await androidKeyboardRooms(() => openMuseums())).toEqual({
      covered: 292,
      closed: 0,
      alreadyResized: 0,
    });
  });
});
