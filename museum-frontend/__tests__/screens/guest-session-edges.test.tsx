import '../helpers/test-utils';

import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  ACCEPT,
  askHere,
  barText,
  enterTrial,
  isLocked,
  linesOf,
  openApp,
  pagesOpen,
  pageShown,
  pressButton,
  touch,
} from '../helpers/guest-app.setup';
import { EXPIRED } from '../helpers/guest-server';
import { act } from '../helpers/render-chat-screen';
import { wait } from '../helpers/phone.setup';

import { useSession } from '@/features/auth/application/session';
import { authStorage } from '@/features/auth/infrastructure/authTokenStore';
import { useOpeningQuestionStore } from '@/features/chat/application/openingQuestion';
import { useRefusedQuestionsStore } from '@/features/chat/application/refusedQuestions';
import { runAuthRefresh } from '@/shared/infrastructure/httpClient';

const REFRESH = 'POST /api/auth/refresh';

const SEND = 'POST /api/chat/sessions/conversation-1/messages';
const HOME = '/(tabs)/home';
const CONVERSATION = '/(stack)/chat/conversation-1';

const confirmAlerts = () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => {
    buttons?.find(({ style }) => style === 'destructive')?.onPress?.();
  });
};

const sendPhoto = async (text: string) => {
  await pressButton('composer-attach-button');
  await pressButton('attachment-picker-gallery');
  await askHere(text);
};

const openTrial = async () => {
  const app = await openApp();
  await askHere('Question 1');
  await enterTrial();
  return app;
};

describe("APP-8 · la session d'essai ne se mélange à aucune autre", () => {
  it('leaves no erased conversation on screen', async () => {
    const { server, goTo } = await openTrial();
    expect(pageShown()).toContain('/chat/conversation-1');
    await goTo('/(stack)/settings');
    confirmAlerts();
    await touch('Effacer ma visite');

    expect(server.conversationsOf('guest')).toEqual([]);
    expect(pageShown()).toBe('/(tabs)/home');
    expect(pagesOpen().filter((page) => page.includes('/chat/'))).toEqual([]);
    expect(linesOf('Question 1')).toBe(0);
  });

  it('never locks a trial with the Face ID choice of an earlier account', async () => {
    const { restart } = await openTrial();
    await AsyncStorage.setItem('auth.biometricEnabled', 'true');
    await restart();

    expect(isLocked()).toBe(false);
    expect(useSession.getState().kind).toBe('guest');
  });

  it('keeps locking an account that chose Face ID', async () => {
    const { signIn, restart } = await openTrial();
    await signIn();
    await AsyncStorage.setItem('auth.biometricEnabled', 'true');
    await restart();

    expect(isLocked()).toBe(true);
  });

  it.each([
    ['renewed', null],
    ['refused', EXPIRED],
  ])('keeps the account when the trial is %s while it signs in', async (_end, refusal) => {
    const { server, signIn, restart } = await openTrial();
    const release = server.hold(REFRESH);
    server.refuse(REFRESH, refusal);
    act(() => {
      void runAuthRefresh();
    });
    await wait();
    const write = authStorage.setPersistedAccessToken;
    const slowWrite = jest
      .spyOn(authStorage, 'setPersistedAccessToken')
      .mockImplementationOnce(async (token) => {
        release();
        await new Promise((resolve) => setTimeout(resolve, 100));
        await write(token);
      });
    await signIn();
    slowWrite.mockRestore();

    expect(useSession.getState().kind).toBe('account');
    expect(await authStorage.getRefreshToken()).toBe('account-refresh-8');
    server.refuse(REFRESH, null);
    await restart();
    expect(useSession.getState().kind).toBe('account');
    expect(server.conversationsOf('account')).toEqual(['conversation-1']);
  });

  it('keeps the question asked in a conversation when the trial has just ended', async () => {
    const { server } = await openTrial();
    expect(pageShown()).toContain('/chat/conversation-1');
    server.refuse(SEND, EXPIRED);
    server.refuse(REFRESH, EXPIRED);
    await askHere('Question du trentième jour');

    expect(useSession.getState().kind).toBe('none');
    expect(pageShown()).toBe('/(tabs)/home');
    expect(barText()).toBe('Question du trentième jour');
  });

  it('leaves nothing typed for the next visitor when an account ends', async () => {
    const { server, signIn, goTo } = await openTrial();
    await signIn();
    await goTo(CONVERSATION);
    await touch(ACCEPT);
    server.refuse(SEND, EXPIRED);
    server.refuse(REFRESH, EXPIRED);
    await askHere('Question du compte');

    expect(useSession.getState().kind).toBe('expired');
    await goTo(HOME);
    expect(useOpeningQuestionStore.getState().draft).toBe('');
    expect(useRefusedQuestionsStore.getState().questions).toEqual([]);
  });

  it('keeps nothing of a refusal that comes after the visit is erased', async () => {
    const { server, goTo } = await openTrial();
    const release = server.hold(SEND);
    await sendPhoto('Question avec photo');
    await goTo('/(stack)/settings');
    confirmAlerts();
    await touch('Effacer ma visite');
    server.refuse(SEND, { status: 403, code: 'GUEST_LIMIT_REACHED' });
    release();
    await wait();

    expect(server.questions()).toHaveLength(2);
    expect(useRefusedQuestionsStore.getState().questions).toEqual([]);
    expect(barText()).toBe('');
  });

  it('keeps a photo refused while its visitor signs in', async () => {
    const { server, signIn } = await openTrial();
    const release = server.hold(SEND);
    await sendPhoto('Question avec photo');
    await signIn();
    server.refuse(SEND, { status: 403, code: 'GUEST_LIMIT_REACHED' });
    release();
    await wait();

    expect(useRefusedQuestionsStore.getState().questions).toHaveLength(1);
  });

  it('keeps the question asked when the trial has just ended', async () => {
    const { server, goTo } = await openTrial();
    await goTo('/(tabs)/home');
    server.refuse('POST /api/chat/sessions', EXPIRED);
    server.refuse(REFRESH, EXPIRED);
    await askHere('Question du trentième jour');

    expect(useSession.getState().kind).toBe('none');
    expect(pageShown()).toBe('/(tabs)/home');
    expect(barText()).toBe('Question du trentième jour');
  });
});
