import '../../../helpers/test-utils';
import { Alert } from 'react-native';
import { openAnswerScreen, settle } from '../../../helpers/answer-screen.setup';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

import { makeAssistantMessage, makeEnrichedImage } from '../../../helpers/factories';

const PAGE = 'https://commons.wikimedia.org/wiki/File:Pont.jpg';

const openPhoto = async (credit: Record<string, unknown>) => {
  const image = { ...makeEnrichedImage({ caption: 'Pont de pierre' }), ...credit };
  await openAnswerScreen({
    messages: [
      makeAssistantMessage(
        {},
        { detectedArtwork: undefined, recommendations: [], images: [image] },
      ),
    ],
  });
  fireEvent.press(screen.getByLabelText(/^Pont de pierre/));
};

describe('CHAT-CREDIT-2 · le crédit se lit en plein écran', () => {
  it.each([
    [{ attribution: 'Chabe01', license: 'CC BY-SA 4.0' }, 'Chabe01 · CC BY-SA 4.0'],
    [{ license: 'Public domain' }, 'Public domain'],
    [{ attribution: 'Photo by Jane Doe on Unsplash', source: 'unsplash' }, /Jane Doe on Unsplash/],
    [{ source: 'wikidata' }, 'Wikimedia Commons'],
    [{ source: 'commons' }, 'Wikimedia Commons'],
    [{ source: 'musaium' }, 'Musaium'],
  ])('CHAT-CREDIT-2 · %j se lit « %s », en entier, sans lien', async (credit, text) => {
    await openPhoto(credit);

    expect(screen.getByText(text).props.numberOfLines).toBeUndefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('CHAT-CREDIT-2 · toucher le crédit ferme la photo et demande confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openPhoto({ attribution: 'Chabe01', license: 'CC BY-SA 4.0', pageUrl: PAGE });

    fireEvent.press(screen.getByRole('link', { name: 'Chabe01 · CC BY-SA 4.0' }));
    await settle();

    expect(screen.queryByTestId('image-fullscreen-modal-close')).toBeNull();
    expect(alert).toHaveBeenCalledWith(
      'Ouvrir le lien ?',
      expect.stringContaining('commons.wikimedia.org'),
      expect.any(Array),
    );
  });

  it('CHAT-CREDIT-2 · une page en http n’est jamais touchable', async () => {
    await openPhoto({ attribution: 'Chabe01', pageUrl: PAGE.replace('https', 'http') });

    expect(screen.getByText('Chabe01')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
