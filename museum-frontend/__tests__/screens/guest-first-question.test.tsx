import '../helpers/test-utils';

import { phone } from '../helpers/phone.setup';
import {
  ACCEPT,
  AGE,
  HAVE_ACCOUNT,
  askHere,
  barText,
  closeWindow,
  enterTrial,
  inPage,
  linesOf,
  openApp,
  pageShown,
  pressButton,
  touch,
} from '../helpers/guest-app.setup';
import { EXPIRED, TRIAL_SECONDS } from '../helpers/guest-server';

const HOME = '/(tabs)/home';
const QUESTION = 'Qui a peint la Joconde ?';
const OPEN_TRIAL = 'POST /api/auth/guest';

describe('APP-1 · la première question ouvre une seule fenêtre', () => {
  it('opens a new app on the home screen, without a trial nor the presentation', async () => {
    const { server, goTo } = await openApp();

    expect(pageShown()).toBe(HOME);
    await goTo('/(tabs)/conversations');
    expect(pageShown()).toBe('/(tabs)/conversations');
    expect(inPage().getByText('Aucune visite')).toBeTruthy();
    await goTo('/(tabs)/museums');
    expect(pageShown()).toBe('/(tabs)/museums');
    expect(server.calls(OPEN_TRIAL)).toEqual([]);
  });

  it('sends the typed question once, after the age and the agreement', async () => {
    const { server } = await openApp();
    await askHere(QUESTION);

    expect(linesOf(AGE)).toBe(1);
    expect(linesOf(HAVE_ACCOUNT)).toBe(1);
    expect(server.calls(OPEN_TRIAL)).toEqual([]);
    await enterTrial();

    expect(server.calls(OPEN_TRIAL).map(({ body }) => body)).toEqual([{ ageConfirmed: true }]);
    expect(server.questions()).toEqual([
      expect.objectContaining({
        owner: 'guest',
        body: expect.objectContaining({ text: QUESTION }),
      }),
    ]);
    expect(server.grantedBy('guest')).toContain('third_party_ai_text_openai');
    expect(pageShown()).toContain('/chat/conversation-1');
    expect(linesOf(ACCEPT)).toBe(0);
  });

  it('opens nothing while the age is not confirmed', async () => {
    const { server } = await openApp();
    await askHere(QUESTION);
    await touch(ACCEPT);

    expect(linesOf(AGE)).toBe(1);
    expect(server.calls(OPEN_TRIAL)).toEqual([]);
    expect(server.questions()).toEqual([]);
  });

  it.each([
    ['the camera', () => touch('Photographier'), 'camera'],
    ['the microphone', () => pressButton('composer-mic-button'), 'audio'],
  ])('opens the same window for %s, then the tool', async (_tool, start, intent) => {
    const { server } = await openApp();
    await start();
    expect(linesOf(AGE)).toBe(1);
    expect(phone.openCamera).not.toHaveBeenCalled();
    await enterTrial();

    expect(server.conversationsOf('guest')).toEqual(['conversation-1']);
    expect(pageShown()).toContain(`intent=${intent}`);
  });

  it('leads an owner of an account to the sign-in, and keeps the question', async () => {
    const { server, goBack } = await openApp();
    await askHere(QUESTION);
    await touch(HAVE_ACCOUNT);
    expect(pageShown()).toBe('/auth');
    expect(linesOf(AGE)).toBe(0);

    await goBack();
    expect(pageShown()).toBe(HOME);
    expect(barText()).toBe(QUESTION);
    expect(server.calls(OPEN_TRIAL)).toEqual([]);
  });

  it('keeps the question when the window is closed', async () => {
    await openApp();
    await askHere(QUESTION);
    await closeWindow();

    expect(linesOf(AGE)).toBe(0);
    expect(pageShown()).toBe(HOME);
    expect(barText()).toBe(QUESTION);
  });

  it('keeps the question and says so when the network is down', async () => {
    const { server, setOnline } = await openApp();
    await setOnline(false);
    await askHere(QUESTION);
    await enterTrial();

    expect(pageShown()).toBe(HOME);
    expect(barText()).toBe(QUESTION);
    expect(inPage().getByText(/connexion|réseau/i)).toBeTruthy();
    expect(server.questions()).toEqual([]);
  });

  it('comes back home with an empty notebook after 30 days', async () => {
    const { server, goTo, restart } = await openApp();
    await askHere(QUESTION);
    await enterTrial();
    jest.setSystemTime(Date.now() + TRIAL_SECONDS * 1_000);
    for (const route of ['GET /api/chat/sessions', 'POST /api/auth/refresh']) {
      server.refuse(route, EXPIRED);
    }
    await restart();

    expect(pageShown()).toBe(HOME);
    await goTo('/(tabs)/conversations');
    expect(pageShown()).toBe('/(tabs)/conversations');
    expect(inPage().getByText('Aucune visite')).toBeTruthy();
  });

  it('sends the owner of an expired account to the sign-in', async () => {
    const { server, signIn, restart } = await openApp();
    await signIn();
    for (const route of ['GET /api/auth/me', 'GET /api/chat/sessions', 'POST /api/auth/refresh']) {
      server.refuse(route, EXPIRED);
    }
    await restart();

    expect(pageShown()).toBe('/auth');
  });

  it('never shows the presentation over a question, nor to the account made after a trial', async () => {
    const { signIn } = await openApp();
    await askHere(QUESTION);
    await enterTrial();
    const conversation = pageShown();
    await signIn();

    expect(conversation).toContain('/chat/');
    expect(pageShown()).toBe(conversation);
  });
});
