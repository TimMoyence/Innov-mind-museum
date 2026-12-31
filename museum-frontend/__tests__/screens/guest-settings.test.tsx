import '../helpers/test-utils';

import { Alert } from 'react-native';

import {
  AGE,
  CREATE_ACCOUNT,
  LIMIT_TITLE,
  askHere,
  enterTrial,
  inPage,
  linesOf,
  openApp,
  pageShown,
  touch,
} from '../helpers/guest-app.setup';
import { TRIAL_SECONDS } from '../helpers/guest-server';

const HOME = '/(tabs)/home';
const SETTINGS = '/(stack)/settings';
const ERASE = 'Effacer ma visite';
const ACCOUNT_ONLY = [
  "Changer d'email",
  'Changer le mot de passe',
  'Verrouillage biométrique',
  'Se déconnecter',
  'Noter Musaium',
  'Support',
  'Supprimer le compte',
];

const openTrial = async () => {
  const app = await openApp();
  await askHere('Question 1');
  await enterTrial();
  return app;
};

const confirmErasure = async () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => {
    buttons?.find(({ style }) => style === 'destructive')?.onPress?.();
  });
  await touch(ERASE);
};

describe("APP-4 · les réglages d'un essai", () => {
  it('puts the account first, and nothing an account alone can do', async () => {
    const { goTo } = await openTrial();
    await goTo(SETTINGS);

    expect(linesOf(CREATE_ACCOUNT)).toBe(1);
    expect(linesOf(ERASE)).toBe(1);
    expect(ACCOUNT_ONLY.filter((label) => linesOf(label) > 0)).toEqual([]);
    await touch(CREATE_ACCOUNT);
    expect(pageShown()).toBe('/auth');
  });

  it('has nothing to erase before the first question', async () => {
    const { goTo } = await openApp();
    await goTo(SETTINGS);

    expect(linesOf(CREATE_ACCOUNT)).toBe(1);
    expect(linesOf(ERASE)).toBe(0);
  });

  it('keeps the account actions for an account', async () => {
    const { goTo, signIn } = await openTrial();
    await signIn();
    await goTo(SETTINGS);

    expect(linesOf(CREATE_ACCOUNT)).toBe(0);
    expect(ACCOUNT_ONLY.filter((label) => linesOf(label) === 0)).toEqual([]);
  });

  it('erases the visit, and gives no question back', async () => {
    const { server, goTo, setOnline } = await openTrial();
    await setOnline(false);
    await askHere('Question perdue');
    await setOnline(true);
    const asked = server.questions().length;
    await goTo(SETTINGS);
    await confirmErasure();

    expect(server.conversationsOf('guest')).toEqual([]);
    await goTo('/(tabs)/conversations');
    expect(inPage().queryByText('conversation-1')).toBeNull();
    expect(inPage().getByText('Aucune visite')).toBeTruthy();
    await goTo(HOME);
    for (let left = 3 - asked; left > 0; left -= 1) {
      await askHere(`Encore ${String(left)}`);
      await goTo(HOME);
    }
    expect(linesOf(LIMIT_TITLE)).toBe(0);
    await askHere('Une de trop');
    expect(linesOf(LIMIT_TITLE)).toBe(1);
    expect(server.calls('POST /api/auth/guest')).toHaveLength(1);
  });

  it.each(['tickets', 'ticket-detail', 'create-ticket', 'reviews', 'change-email'])(
    'leads a direct link to %s to the sign-in',
    async (page) => {
      const { goTo } = await openTrial();
      await goTo(`/(stack)/${page}`);

      expect(pageShown()).toBe('/auth');
    },
  );

  it.each([
    ['before 30 days', TRIAL_SECONDS * 1_000 - 60_000, LIMIT_TITLE],
    ['at 30 days sharp', TRIAL_SECONDS * 1_000, AGE],
    ['after 30 days', TRIAL_SECONDS * 1_000 + 60_000, AGE],
  ])('opens one trial per phone: %s', async (_when, delay, expected) => {
    const { server, goTo, signIn, signOut } = await openApp();
    const openedAt = Date.now();
    await askHere('Question 1');
    await enterTrial();
    const drift = Date.now() - openedAt;
    await signIn();
    await signOut();
    jest.setSystemTime(openedAt + delay + (delay < TRIAL_SECONDS * 1_000 ? 0 : drift));
    await goTo(HOME);
    await askHere('Encore une');

    expect(linesOf(expected)).toBe(1);
    expect(server.calls('POST /api/auth/guest')).toHaveLength(1);
  });
});
