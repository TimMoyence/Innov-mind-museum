import '../../../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { openAnswerScreen } from '../../../helpers/answer-screen.setup';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

import {
  makeArtworkFacts,
  makeAssistantMessage,
  makeCompareMatch,
  makeCompareResult,
  makeEnrichedImage,
} from '../../../helpers/factories';

const imageOf = (name: string) =>
  makeEnrichedImage({
    url: `https://example.com/${name}.jpg`,
    thumbnailUrl: `https://example.com/${name}-960.jpg`,
    caption: name,
    rationale: '',
    attribution: 'Jane Doe',
  });

const answerWith = (names: string[]) =>
  makeAssistantMessage(
    { text: 'Le pont date de 1822.' },
    { detectedArtwork: undefined, recommendations: [], images: names.map(imageOf) },
  );

const shownImages = () => screen.queryAllByTestId('answer-image');

describe('CHAT-REP-1 · réponse pleine largeur, une image au plus', () => {
  it('CHAT-REP-1 · la réponse n’a ni bulle ni largeur réduite', async () => {
    await openAnswerScreen({ messages: [answerWith([])] });

    const style = StyleSheet.flatten(screen.getByTestId('chat-bubble-assistant').props.style);

    expect(style?.maxWidth).toBeUndefined();
    expect(style?.borderWidth).toBeUndefined();
    expect(style?.backgroundColor).toBeUndefined();
    expect(shownImages()).toHaveLength(0);
  });

  it('CHAT-REP-1 · cinq images enregistrées : la première seule, en vignette, sans légende ni crédit', async () => {
    await openAnswerScreen({ messages: [answerWith(['pont', 'b', 'c', 'd', 'e'])] });

    expect(shownImages().map(({ props }) => props.source)).toEqual([
      { uri: 'https://example.com/pont-960.jpg' },
    ]);
    expect(screen.queryByText('En savoir plus sur cette œuvre.')).toBeNull();
    expect(screen.queryByText('Jane Doe')).toBeNull();
  });

  it('CHAT-REP-1 · toucher l’image ouvre l’original en plein écran', async () => {
    await openAnswerScreen({ messages: [answerWith(['pont'])] });

    fireEvent.press(screen.getByRole('imagebutton', { name: 'pont' }));

    expect(screen.getByTestId('image-fullscreen-modal-close')).toBeTruthy();
    expect(screen.getByTestId('image-fullscreen-photo').props.source).toEqual({
      uri: 'https://example.com/pont.jpg',
    });
  });

  it('CHAT-REP-1 · une image qui ne se charge pas laisse le texte seul', async () => {
    await openAnswerScreen({ messages: [answerWith(['pont'])] });

    fireEvent(screen.getByTestId('answer-image'), 'error');

    expect(shownImages()).toHaveLength(0);
    expect(screen.queryByRole('imagebutton', { name: 'pont' })).toBeNull();
    expect(screen.getByText('Le pont date de 1822.')).toBeTruthy();
  });

  it('CHAT-REP-1 · une comparaison garde ses trois cartes, chacune ouvrable', async () => {
    const titles = ['La Joconde', 'Olympia', 'Guernica'];
    const matches = titles.map((title, index) =>
      makeCompareMatch({
        facts: makeArtworkFacts({ qid: `Q${String(index + 1)}`, title, artist: 'Peintre' }),
        title,
        imageUrl: `https://example.com/${String(index)}.jpg`,
        rationale: 'Même palette.',
      }),
    );
    await openAnswerScreen({
      messages: [makeAssistantMessage({}, { compareResults: makeCompareResult(matches) })],
    });

    for (const title of titles) {
      fireEvent.press(screen.getByLabelText(`Œuvre similaire : ${title}, Peintre, Même palette.`));
      expect(screen.getByLabelText(`${title}, Peintre`)).toBeTruthy();
      fireEvent.press(screen.getByTestId('image-fullscreen-modal-close'));
    }
  });
});
