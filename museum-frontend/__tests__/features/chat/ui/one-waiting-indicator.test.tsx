import '../../../helpers/test-utils';
import { StyleSheet } from 'react-native';

import {
  ATTACH,
  MIC,
  SEND,
  VOICE_SEND,
  mockServer,
  offlineError,
  openComposerScreen,
  press,
  type,
  wait,
} from '../../../helpers/composer-screen.setup';
import { makePostMessageResponse } from '../../../helpers/factories';
import { screen } from '../../../helpers/render-chat-screen';

const WAITING = 'Musaium réfléchit…';
const STEPS = /Analyse de l'œuvre|Consultation des sources|Rédaction de la réponse/;
const DOT_SIZE = 6;

const answer = makePostMessageResponse({
  message: {
    id: 'answer',
    role: 'assistant',
    text: 'Il date de 1822.',
    createdAt: '2099-01-01T10:00:00.000Z',
  },
  metadata: {},
});

const holdAnswer = (route: jest.Mock) => {
  const held: Record<'arrive' | 'fail', () => void> = {
    arrive: () => undefined,
    fail: () => undefined,
  };
  route.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        held.arrive = () => {
          resolve(answer);
        };
        held.fail = () => {
          reject(offlineError());
        };
      }),
  );
  return held;
};

const sendText = async () => {
  type('Quel âge a ce pont ?');
  await press(SEND);
};

const sendPhoto = async () => {
  await press(ATTACH);
  await wait();
  await press('attachment-picker-gallery');
  await wait();
  await press(SEND);
};

const sendVoice = async () => {
  await press(MIC);
  await wait();
  await press(VOICE_SEND);
};

const frames = (): unknown[] =>
  screen.getByTestId('chat-assistant-pending').findAll(({ props }) => {
    const height = StyleSheet.flatten(props.style)?.height;
    return typeof height === 'number' && height > DOT_SIZE;
  });

const expectOneIndicator = () => {
  expect(screen.getAllByText(WAITING)).toHaveLength(1);
  expect(screen.queryByText(STEPS)).toBeNull();
  expect(screen.queryByTestId('chat-bubble-assistant')).toBeNull();
  expect(frames()).toHaveLength(0);
};

describe('CHAT-ATT-1 · un seul indicateur d’attente', () => {
  it.each([
    ['texte', sendText, mockServer.sendMessageSmart],
    ['photo', sendPhoto, mockServer.sendMessageSmart],
    ['vocal', sendVoice, mockServer.postAudioMessage],
  ])(
    'CHAT-ATT-1 · %s : « Musaium réfléchit… », une fois, puis la réponse',
    async (_kind, send, route) => {
      await openComposerScreen();
      const held = holdAnswer(route);
      await send();
      await wait();
      expectOneIndicator();
      await wait(4_000);
      expectOneIndicator();

      held.arrive();
      await wait();
      expect(screen.queryByText(WAITING)).toBeNull();
      expect(screen.getByText('Il date de 1822.')).toBeTruthy();
    },
  );

  it('CHAT-ATT-1 · l’indicateur part avec un envoi en échec', async () => {
    await openComposerScreen();
    const held = holdAnswer(mockServer.sendMessageSmart);
    await sendText();
    await wait();
    expectOneIndicator();

    held.fail();
    await wait();
    expect(screen.queryByText(WAITING)).toBeNull();
    expect(screen.getByLabelText('Réessayer')).toBeTruthy();
  });
});
