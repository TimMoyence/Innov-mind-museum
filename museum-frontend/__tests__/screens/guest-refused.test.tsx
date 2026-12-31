import '../helpers/test-utils';

import {
  ACCEPT,
  askHere,
  askThree,
  barText,
  enterTrial,
  inPage,
  openApp,
  pressButton,
  touch,
} from '../helpers/guest-app.setup';
import { BROKEN, MISSING } from '../helpers/guest-server';
import { nonNull } from '../helpers/nonNull';
import { wait } from '../helpers/phone.setup';
import { fireEvent } from '../helpers/render-chat-screen';

const RETRY = 'Réessayer';
const CONVERSATION = '/(stack)/chat/conversation-1';

const waitingToGo = () => inPage().queryAllByText(RETRY, { includeHiddenElements: true });

const sendPhoto = async () => {
  await pressButton('composer-attach-button');
  await pressButton('attachment-picker-gallery');
  await pressButton('send-button');
};

const sendVoice = async () => {
  await pressButton('composer-mic-button');
  await wait(2_000);
  await pressButton('voice-capture-send');
};

const comparePhoto = async () => {
  await pressButton('composer-attach-button');
  await pressButton('attachment-picker-compare');
};

describe('APP-7 · une question refusée reste dans sa conversation', () => {
  it.each([
    ['photo', sendPhoto, /\/messages$/],
    ['voice message', sendVoice, /\/audio$/],
    ['photo to compare', comparePhoto, /\/compare$/],
  ])('gives a refused %s back to the new account, which sends it', async (_kind, send, route) => {
    const { server, signIn, goTo } = await openApp();
    await askThree();
    await send();
    await signIn();
    await goTo('/(tabs)/home');
    await goTo(CONVERSATION);
    await touch(ACCEPT);
    expect(waitingToGo()).toHaveLength(1);
    expect(server.questions()).toHaveLength(4);

    await touch(RETRY);

    expect(server.questions()).toHaveLength(5);
    expect(server.questions().at(-1)).toMatchObject({
      owner: 'account',
      route: expect.stringMatching(route) as string,
    });
    expect(waitingToGo()).toHaveLength(0);
  });

  it.each([
    ['photo', sendPhoto, 'messages'],
    ['voice message', sendVoice, 'audio'],
    ['photo to compare', comparePhoto, 'compare'],
  ])('keeps a refused %s when sending it again fails', async (_kind, send, route) => {
    const { server, signIn, goTo, restart } = await openApp();
    await askThree();
    await send();
    await signIn();
    await goTo(CONVERSATION);
    await touch(ACCEPT);
    const path =
      route === 'compare'
        ? 'POST /api/chat/compare'
        : `POST /api/chat/sessions/conversation-1/${route}`;
    server.refuse(path, BROKEN);
    await touch(RETRY);
    expect(waitingToGo()).toHaveLength(1);

    await restart(CONVERSATION);
    expect(waitingToGo()).toHaveLength(1);

    server.refuse(path, null);
    await touch(RETRY);
    expect(waitingToGo()).toHaveLength(0);
    await restart(CONVERSATION);
    expect(waitingToGo()).toHaveLength(0);
  });

  it('keeps a refused photo when its conversation is not the account’s yet', async () => {
    const { server, signIn, goTo, restart } = await openApp();
    await askThree();
    await sendPhoto();
    const claim = 'POST /api/auth/guest/claim';
    const read = 'GET /api/chat/sessions/conversation-1';
    server.refuse(claim, BROKEN);
    server.refuse(read, MISSING);
    await signIn();
    await goTo(CONVERSATION);

    server.refuse(claim, null);
    server.refuse(read, null);
    await restart(CONVERSATION);

    expect(waitingToGo()).toHaveLength(1);
  });

  it('keeps a comparison refused after its screen is left', async () => {
    const { server, goBack, goTo } = await openApp();
    await askThree();
    const release = server.hold('POST /api/chat/compare');
    await comparePhoto();
    await goBack();
    release();
    await wait();
    await goTo(CONVERSATION);

    expect(waitingToGo()).toHaveLength(1);
  });

  it('forgets a comparison answered after its screen is left', async () => {
    const { server, signIn, goBack, goTo } = await openApp();
    await askThree();
    await comparePhoto();
    await signIn();
    await goTo(CONVERSATION);
    await touch(ACCEPT);
    const release = server.hold('POST /api/chat/compare');
    await touch(RETRY);
    await goBack();
    release();
    await wait();
    await goTo(CONVERSATION);

    expect(waitingToGo()).toHaveLength(0);
  });

  it('keeps both texts when each is sent again and refused again', async () => {
    const { setOnline, restart } = await openApp();
    await pressButton('composer-attach-button');
    await enterTrial();
    await setOnline(false);
    for (const rank of [1, 2, 3, 4, 5]) await askHere(`Question ${String(rank)}`);
    await setOnline(true);
    for (const _retry of [1, 2]) {
      fireEvent.press(nonNull(waitingToGo()[0]));
      await wait();
    }
    expect(waitingToGo()).toHaveLength(2);

    await restart(CONVERSATION);

    expect(waitingToGo()).toHaveLength(2);
    for (const text of ['Question 4', 'Question 5']) {
      expect(inPage().getByText(text, { includeHiddenElements: true })).toBeTruthy();
    }
  });

  it('keeps a second refused text that finds the input already taken', async () => {
    const { restart, goTo } = await openApp();
    await askThree();
    await askHere('Question 4');
    await askHere('Autre question');
    await restart();
    expect(barText()).toBe('Question 4');

    await goTo(CONVERSATION);

    expect(waitingToGo()).toHaveLength(1);
    expect(inPage().getByText('Autre question', { includeHiddenElements: true })).toBeTruthy();
  });

  it('keeps the questions asked offline when the app is closed', async () => {
    const { server, setOnline, restart } = await openApp();
    await pressButton('composer-attach-button');
    await enterTrial();
    await setOnline(false);
    for (const rank of [1, 2, 3, 4, 5]) await askHere(`Question ${String(rank)}`);
    await setOnline(true);
    expect(server.questions()).toHaveLength(5);

    await restart(CONVERSATION);

    expect(waitingToGo()).toHaveLength(2);
    expect(inPage().getByText('Question 4', { includeHiddenElements: true })).toBeTruthy();
    expect(server.questions()).toHaveLength(5);
  });

  it('keeps them with their own conversation when another one is shown', async () => {
    const { setOnline, goTo } = await openApp();
    await askThree();
    await setOnline(false);
    await askHere('Question 4');
    await goTo('/(stack)/chat/conversation-2');
    await setOnline(true);
    expect(waitingToGo()).toHaveLength(0);

    await goTo(CONVERSATION);

    expect(waitingToGo()).toHaveLength(1);
    expect(inPage().getByText('Question 4', { includeHiddenElements: true })).toBeTruthy();
  });

  it('never shows them to the next account', async () => {
    const { signIn, signOut, goTo, restart } = await openApp();
    await askThree();
    await sendPhoto();
    await signIn(8);
    await signOut();
    await signIn(9);
    await goTo(CONVERSATION);
    expect(waitingToGo()).toHaveLength(0);

    await restart(CONVERSATION);
    expect(waitingToGo()).toHaveLength(0);
  });
});
