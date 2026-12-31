import '../helpers/test-utils';

import {
  ACCEPT,
  CREATE_ACCOUNT,
  LIMIT_TITLE,
  askHere,
  askThree,
  barText,
  closeWindow,
  enterTrial,
  inPage,
  isPremiumOffered,
  linesOf,
  openApp,
  pageShown,
  pressButton,
  touch,
} from '../helpers/guest-app.setup';
import { wait } from '../helpers/phone.setup';

const FOURTH = 'Question 4';
const WAITING = 'Votre visite vous y attend.';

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

describe('APP-2 · la 4e question propose de créer un compte', () => {
  it('never covers the third answer', async () => {
    const { server } = await openApp();
    await askThree();

    expect(server.questions()).toHaveLength(3);
    expect(linesOf(LIMIT_TITLE)).toBe(0);
  });

  it('refuses the fourth question once, and gives the text back', async () => {
    const { server } = await openApp();
    await askThree();
    const conversation = pageShown();
    await askHere(FOURTH);

    expect(linesOf(LIMIT_TITLE)).toBe(1);
    expect(linesOf(WAITING)).toBe(1);
    expect(server.questions()).toHaveLength(4);
    expect(isPremiumOffered()).toBe(false);
    expect(barText()).toBe(FOURTH);

    await closeWindow();
    expect(linesOf(LIMIT_TITLE)).toBe(0);
    expect(pageShown()).toBe(conversation);
    expect(linesOf('Question 1')).toBeGreaterThan(0);
  });

  it('keeps the question for the new account, which sends it only when asked', async () => {
    const { server, signIn } = await openApp();
    await askThree();
    await askHere(FOURTH);
    await touch(CREATE_ACCOUNT);
    expect(pageShown()).toBe('/auth');
    await signIn();

    expect(pageShown()).toBe('/(tabs)/home');
    expect(barText()).toBe(FOURTH);
    expect(server.questions()).toHaveLength(4);
    await pressButton('send-button');
    await touch(ACCEPT);
    expect(server.questions()).toHaveLength(5);
    expect(server.questions().at(-1)).toMatchObject({
      owner: 'account',
      body: { text: FOURTH },
    });
  });

  it('keeps the question when the app is closed in the meantime', async () => {
    const { restart } = await openApp();
    await askThree();
    await askHere(FOURTH);
    await restart();

    expect(pageShown()).toBe('/(tabs)/home');
    expect(barText()).toBe(FOURTH);
  });

  it.each([
    ['photo', sendPhoto],
    ['voice message', sendVoice],
  ])('keeps a refused %s in the conversation, ready to go again', async (_kind, send) => {
    const { server } = await openApp();
    await askThree();
    await send();

    expect(linesOf(LIMIT_TITLE)).toBe(1);
    expect(server.questions()).toHaveLength(4);
    expect(inPage().getByText('Réessayer', { includeHiddenElements: true })).toBeTruthy();
  });

  it('opens the same window for a refused comparison', async () => {
    const { server } = await openApp();
    await askThree();
    await comparePhoto();

    expect(server.calls('POST /api/chat/compare')).toHaveLength(1);
    expect(linesOf(LIMIT_TITLE)).toBe(1);
  });

  it('answers three of the five questions asked offline, with one window', async () => {
    const { server, setOnline } = await openApp();
    await pressButton('composer-attach-button');
    await enterTrial();
    await setOnline(false);
    for (const rank of [1, 2, 3, 4, 5]) await askHere(`Question ${String(rank)}`);
    expect(server.questions()).toEqual([]);
    await setOnline(true);

    expect(server.questions()).toHaveLength(5);
    expect(linesOf(LIMIT_TITLE)).toBe(1);
    expect(inPage().getAllByText('Réessayer', { includeHiddenElements: true })).toHaveLength(2);
  });

  it('gives each question its own key, on the three ways to send', async () => {
    const { server } = await openApp();
    await askThree();
    await sendVoice();
    await comparePhoto();
    const keys = server.questions().map(({ key }) => key);

    expect(keys).toHaveLength(5);
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(5);
  });
});
