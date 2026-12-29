import '../../../helpers/test-utils';
import { Share } from 'react-native';
import { mockAnswerApi, openAnswerScreen, settle } from '../../../helpers/answer-screen.setup';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

import { makeAssistantMessage, makeEnrichedImage } from '../../../helpers/factories';

const MENU = ["J'aime", "Je n'aime pas", 'Signaler'];

const answer = (overrides: Parameters<typeof makeAssistantMessage>[0] = {}) =>
  makeAssistantMessage(
    { id: 'answer-1', text: 'Le pont date de 1822.', ...overrides },
    { detectedArtwork: undefined, recommendations: [] },
  );

const openMenu = async () => {
  fireEvent.press(screen.getByRole('button', { name: "Plus d'options" }));
  await settle();
};

const choose = async (name: string) => {
  fireEvent.press(screen.getByLabelText(name));
  await settle();
};

const isLiked = () => screen.getByLabelText("J'aime").props.accessibilityState?.checked;

describe('CHAT-REP-3 · quatre actions, les avis dans le menu', () => {
  it('CHAT-REP-3 · écouter, copier, partager et « ··· », sans pouce ni drapeau', async () => {
    await openAnswerScreen({ messages: [answer()] });

    for (const name of ['Écouter', 'Copier', 'Partager', "Plus d'options"]) {
      expect(screen.getAllByRole('button', { name })).toHaveLength(1);
    }
    for (const name of [...MENU, 'Utile', 'Pas utile']) {
      expect(screen.queryByLabelText(name)).toBeNull();
    }
  });

  it.each([
    ['« ··· »', openMenu],
    [
      'l’appui long',
      async () => {
        fireEvent(screen.getByTestId('chat-bubble-assistant'), 'longPress');
        await settle();
      },
    ],
  ])('CHAT-REP-3 · %s ouvre les trois mêmes choix', async (_case, open) => {
    await openAnswerScreen({ messages: [answer()] });

    await open();

    for (const name of MENU) expect(screen.getByLabelText(name)).toBeTruthy();
    const everywhere = { includeHiddenElements: true };
    expect(screen.getAllByLabelText('Copier', everywhere)).toHaveLength(1);
    expect(screen.getAllByText('Le pont date de 1822.', everywhere)).toHaveLength(1);
  });

  it('CHAT-REP-3 · partager envoie les 500 caractères et la signature', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const text = 'a'.repeat(500);
    await openAnswerScreen({ messages: [answer({ text })] });

    await choose('Partager');

    expect(share).toHaveBeenCalledWith({
      message: `${text}\n\nPartagé via Musaium — Votre compagnon de musée\nhttps://musaium.com`,
    });
  });

  it.each([
    ['created', true],
    ['updated', true],
    ['removed', false],
  ])('CHAT-REP-3 · serveur « %s » : J’aime coché = %s', async (status, checked) => {
    mockAnswerApi.setMessageFeedback.mockResolvedValue({ messageId: 'answer-1', status });
    await openAnswerScreen({ messages: [answer()] });

    await openMenu();
    await choose("J'aime");
    await openMenu();

    expect(mockAnswerApi.setMessageFeedback).toHaveBeenCalledWith('answer-1', 'positive');
    expect(isLiked()).toBe(checked);
  });

  it('CHAT-REP-3 · avis refusé par le serveur : rien n’est coché', async () => {
    mockAnswerApi.setMessageFeedback.mockRejectedValue(new Error('offline'));
    await openAnswerScreen({ messages: [answer()] });

    await openMenu();
    await choose("J'aime");
    await openMenu();

    expect(isLiked()).toBe(false);
  });

  it('CHAT-REP-3 · lecture impossible : la phrase d’indisponibilité remplace « Écouter »', async () => {
    await openAnswerScreen({ messages: [answer()], speechFailedFor: 'answer-1' });

    expect(screen.getByText('Audio indisponible')).toBeTruthy();
    expect(screen.queryByLabelText('Écouter')).toBeNull();
  });

  it('CHAT-REP-3 · sans texte, ni copier ni partager', async () => {
    await openAnswerScreen({
      messages: [
        makeAssistantMessage(
          { id: 'answer-1', text: '' },
          { detectedArtwork: undefined, recommendations: [], images: [makeEnrichedImage()] },
        ),
      ],
    });

    expect(screen.queryByLabelText('Copier')).toBeNull();
    expect(screen.queryByLabelText('Partager')).toBeNull();
    expect(screen.getByLabelText("Plus d'options")).toBeTruthy();
  });

  it('CHAT-REP-3 · réponse du cache du téléphone : copier et partager seulement', async () => {
    await openAnswerScreen({ messages: [answer({ cached: true })] });

    expect(screen.getByLabelText('Copier')).toBeTruthy();
    expect(screen.getByLabelText('Partager')).toBeTruthy();
    expect(screen.queryByLabelText('Écouter')).toBeNull();
    expect(screen.queryByLabelText("Plus d'options")).toBeNull();

    fireEvent(screen.getByTestId('chat-bubble-assistant'), 'longPress');
    await settle();
    expect(screen.queryByLabelText('Signaler')).toBeNull();
  });

  it('CHAT-REP-3 · J’aime reste coché quand la conversation se recharge', async () => {
    mockAnswerApi.setMessageFeedback.mockResolvedValue({
      messageId: 'answer-1',
      status: 'created',
    });
    const { update } = await openAnswerScreen({ messages: [answer()] });
    await openMenu();
    await choose("J'aime");

    await update({ messages: [answer()], isLoading: true });
    await update({ messages: [answer()] });
    await openMenu();

    expect(isLiked()).toBe(true);
  });
});
