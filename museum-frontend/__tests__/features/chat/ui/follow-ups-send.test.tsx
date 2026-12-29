import '../../../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { openAnswerScreen, settle } from '../../../helpers/answer-screen.setup';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

import { makeAssistantMessage, makeChatUiMessage } from '../../../helpers/factories';

const WHY = 'Pourquoi 17 arches ?';
const LONG = 'Quels ingénieurs des Ponts et Chaussées ont travaillé avec Claude Deschamps ?';

const answerWith = (recommendations: string[], extra: Record<string, unknown> = {}) =>
  makeAssistantMessage(
    { text: 'Le pont date de 1822.', suggestions: ['À gauche', 'À droite', 'Tout droit'] },
    { detectedArtwork: undefined, recommendations, ...extra },
  );

describe('CHAT-SUITE-1 · toucher une suite l’envoie', () => {
  it('CHAT-SUITE-1 · la suite part seule ; le texte et la photo en préparation restent', async () => {
    const { sendMessage, clearSelectedImage } = await openAnswerScreen({
      messages: [answerWith([WHY])],
      selectedImage: 'file:///photo.jpg',
    });
    fireEvent.changeText(screen.getByTestId('composer-text'), 'Mon brouillon');

    fireEvent.press(screen.getByRole('button', { name: WHY }));
    await settle();

    expect(sendMessage.mock.calls).toEqual([[{ text: WHY }]]);
    expect(screen.getByTestId('composer-text').props.value).toBe('Mon brouillon');
    expect(screen.getByText('file:///photo.jpg')).toBeTruthy();
    expect(clearSelectedImage).not.toHaveBeenCalled();
  });

  it('CHAT-SUITE-1 · deux touchers rapides : un seul message', async () => {
    const { sendMessage } = await openAnswerScreen({
      messages: [answerWith([WHY])],
      sendMessage: jest.fn(() => new Promise(() => undefined)),
    });

    const followUp = screen.getByRole('button', { name: WHY });
    fireEvent.press(followUp);
    fireEvent.press(followUp);

    expect(sendMessage).toHaveBeenCalledTimes(1);
  });

  it('CHAT-SUITE-1 · cinq pistes enregistrées : les deux premières, jamais coupées', async () => {
    await openAnswerScreen({ messages: [answerWith([LONG, WHY, 'C ?', 'D ?', 'E ?'])] });

    expect(screen.getByText(WHY)).toBeTruthy();
    expect(screen.queryByText('C ?')).toBeNull();
    const label = screen.getByText(LONG);
    expect(label.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(label.props.style)?.flexShrink).toBe(1);
  });

  it('CHAT-SUITE-1 · la question de l’IA n’est jamais proposée', async () => {
    const openQuestion = 'Avez-vous remarqué les sculptures ?';
    await openAnswerScreen({ messages: [answerWith([WHY], { openQuestion })] });

    expect(screen.queryByText(openQuestion)).toBeNull();
  });

  it.each([
    ['pendant un envoi', { isSending: true }],
    ['sans consentement IA', { hasConsent: false }],
  ])('CHAT-SUITE-1 · %s, suites et pastilles de balade sont inactives', async (_case, state) => {
    const stop = await openAnswerScreen({ messages: [answerWith([WHY])], ...state });
    fireEvent.press(screen.getByRole('button', { name: WHY }));
    expect(stop.sendMessage).not.toHaveBeenCalled();

    await stop.update({ messages: [answerWith([WHY])], isWalk: true, ...state });
    fireEvent.press(screen.getByText('À gauche'));
    expect(stop.sendMessage).not.toHaveBeenCalled();
  });

  it('CHAT-SUITE-1 · en balade : ses trois suggestions, envoyées d’un toucher, sans les suites', async () => {
    const { sendMessage } = await openAnswerScreen({ messages: [answerWith([WHY])], isWalk: true });

    expect(screen.queryByText(WHY)).toBeNull();
    for (const text of ['À gauche', 'À droite', 'Tout droit']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    fireEvent.press(screen.getByText('À droite'));
    await settle();

    expect(sendMessage.mock.calls).toEqual([[{ text: 'À droite' }]]);
  });

  it.each([
    ['suites', WHY, false],
    ['pastilles de balade', 'À gauche', true],
  ])(
    'CHAT-SUITE-1 · hors ligne, %s inactives dès que la question est en file, actives si elle échoue',
    async (_case, label, isWalk) => {
      const answer = { ...answerWith([WHY]), createdAt: '2026-12-29T10:00:00.000Z' };
      const queued = makeChatUiMessage({
        id: 'queued-1',
        text: 'Et après ?',
        createdAt: '2026-12-29T10:01:00.000Z',
      });
      const { sendMessage, update } = await openAnswerScreen({ messages: [answer], isWalk });
      fireEvent.press(screen.getByText(label));
      await settle();

      await update({ messages: [queued, answer], isWalk, hasQueuedMessage: true });
      fireEvent.press(screen.getByText(label));
      await settle();
      expect(sendMessage).toHaveBeenCalledTimes(1);

      await update({ messages: [answer, { ...queued, sendFailed: true }], isWalk, sendMessage });
      fireEvent.press(screen.getByText(label));
      await settle();
      expect(sendMessage).toHaveBeenCalledTimes(2);
    },
  );

  it('CHAT-SUITE-1 · question restée sans réponse, rien en file : les suites restent actives', async () => {
    const answer = answerWith([WHY]);
    const orphan = makeChatUiMessage({ id: 'orphan', text: 'Et après ?' });
    const { sendMessage } = await openAnswerScreen({ messages: [answer, orphan] });

    fireEvent.press(screen.getByText(WHY));
    await settle();

    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});
