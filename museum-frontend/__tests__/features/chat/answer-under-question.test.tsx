import '../../helpers/test-utils';

import {
  ATTACH,
  MIC,
  SEND,
  VOICE_SEND,
  mockServer,
  openComposerScreen,
  phone,
  press,
  type,
  wait,
} from '../../helpers/composer-screen.setup';
import { makeChatUiMessage, makePostMessageResponse } from '../../helpers/factories';
import { screen } from '../../helpers/render-chat-screen';
import { buildVisitSummary, keepUnsent } from '@/features/chat/application/chatSessionLogic.pure';
import { useChatSessionStore } from '@/features/chat/infrastructure/chatSessionStore';

const ANSWER_DELAY_MS = 3_000;
const CLOCKS: [string, number][] = [
  ['en avance de 10 s', 10_000],
  ['juste', 0],
  ['en retard de 10 s', -10_000],
];

const answerAfterDelay = (route: jest.Mock, clockError: number, title?: string) => {
  const turn = route.mock.calls.length + 1;
  route.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(
            makePostMessageResponse({
              message: {
                id: `answer-${String(turn)}`,
                role: 'assistant',
                text: `Réponse ${String(turn)}`,
                createdAt: new Date(Date.now() - clockError).toISOString(),
              },
              metadata: title ? { detectedArtwork: { title } } : {},
            }),
          );
        }, ANSWER_DELAY_MS);
      }),
  );
};

const ask = async (question: string, clockError: number) => {
  answerAfterDelay(mockServer.sendMessageSmart, clockError);
  type(question);
  await press(SEND);
  await wait(ANSWER_DELAY_MS + 1_000);
};

const photograph = async (uri: string, title: string, clockError: number) => {
  answerAfterDelay(mockServer.sendMessageSmart, clockError, title);
  phone.openGallery.mockResolvedValueOnce({ canceled: false, assets: [{ uri }] });
  await press(ATTACH);
  await wait();
  await press('attachment-picker-gallery');
  await wait();
  await press(SEND);
  await wait(ANSWER_DELAY_MS + 1_000);
};

const thread = (): unknown[] =>
  screen.getAllByText(/^(Question|Réponse) \d$/).map(({ props }) => props.children as unknown);

describe('CHAT-ORDRE-1 · horloge en avance : la réponse reste sous sa question', () => {
  it.each(CLOCKS)('CHAT-ORDRE-1 · horloge %s : deux questions, deux réponses', async (_, error) => {
    await openComposerScreen();
    await ask('Question 1', error);
    expect(thread()).toEqual(['Question 1', 'Réponse 1']);
    await ask('Question 2', error);
    expect(thread()).toEqual(['Question 1', 'Réponse 1', 'Question 2', 'Réponse 2']);
  });

  it.each(CLOCKS)(
    'CHAT-ORDRE-1 · horloge %s : un vocal reste au-dessus de sa réponse',
    async (_, error) => {
      await openComposerScreen();
      answerAfterDelay(mockServer.postAudioMessage, error);
      await press(MIC);
      await wait();
      await press(VOICE_SEND);
      await wait(ANSWER_DELAY_MS + 1_000);

      const shown = screen
        .getAllByTestId(/^chat-bubble-(user|assistant)$/)
        .map(({ props }) => props.testID as unknown);
      expect(shown).toEqual(['chat-bubble-user', 'chat-bubble-assistant']);
    },
  );

  it.each(CLOCKS)(
    'CHAT-ORDRE-1 · horloge %s : chaque œuvre garde sa photo dans le résumé',
    async (_, error) => {
      await openComposerScreen();
      await photograph('file:///pont.jpg', 'Le pont', error);
      await photograph('file:///statue.jpg', 'La statue', error);

      const messages = useChatSessionStore.getState().sessions['session-1']?.messages ?? [];
      expect(
        buildVisitSummary(messages, null).artworks.map(({ title, imageUrl }) => [title, imageUrl]),
      ).toEqual([
        ['Le pont', 'file:///pont.jpg'],
        ['La statue', 'file:///statue.jpg'],
      ]);
    },
  );

  it.each(CLOCKS)(
    'CHAT-ORDRE-1 · horloge %s : au rechargement, une photo en échec garde sa place, hors du tour suivant',
    async (_, error) => {
      const time = (second: number) => new Date(Date.UTC(2026, 11, 30, 10, 0, second));
      const failed = makeChatUiMessage({
        id: 'pont',
        text: 'Le pont ?',
        createdAt: new Date(time(0).getTime() + error).toISOString(),
        image: { url: 'file:///pont.jpg', expiresAt: '' },
        sendFailed: true,
      });
      const loaded = [
        makeChatUiMessage({
          id: 'statue',
          text: 'La statue ?',
          createdAt: time(5).toISOString(),
          image: { url: 'https://example.test/statue.jpg', expiresAt: '' },
        }),
        makeChatUiMessage({
          id: 'answer',
          role: 'assistant',
          createdAt: time(12).toISOString(),
          metadata: { detectedArtwork: { title: 'La statue' } },
        }),
      ];

      const shown = keepUnsent(loaded, [failed, ...loaded], () => false);
      expect(shown.map(({ id }) => id)).toEqual(['pont', 'statue', 'answer']);
      expect(buildVisitSummary(shown, null).artworks[0]?.imageUrl).toBe(
        'https://example.test/statue.jpg',
      );
    },
  );
});
