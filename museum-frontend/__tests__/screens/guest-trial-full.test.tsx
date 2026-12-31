import '../helpers/test-utils';

import {
  CREATE_ACCOUNT,
  FULL_TITLE,
  askHere,
  barText,
  closeWindow,
  enterTrial,
  isPremiumOffered,
  linesOf,
  openApp,
  pageShown,
  touch,
} from '../helpers/guest-app.setup';
import { FULL } from '../helpers/guest-server';

const OPEN_TRIAL = 'POST /api/auth/guest';
const FORBIDDEN = /Accès refusé|pas accès|Limite mensuelle/i;

const neverSaysForbidden = () => {
  expect(linesOf(FORBIDDEN)).toBe(0);
  expect(isPremiumOffered()).toBe(false);
};

describe("APP-5 · l'essai complet pour la journée", () => {
  it('says so at the opening, keeps the question, opens no conversation', async () => {
    const { server } = await openApp();
    server.refuse(OPEN_TRIAL, FULL);
    await askHere('Question 1');
    await enterTrial();

    expect(linesOf(FULL_TITLE)).toBe(1);
    neverSaysForbidden();
    expect(server.calls(OPEN_TRIAL)).toHaveLength(1);
    expect(server.conversationsOf('guest')).toEqual([]);

    await closeWindow();
    expect(pageShown()).toBe('/(tabs)/home');
    expect(barText()).toBe('Question 1');
  });

  it('says so at a question, keeps it, and two questions are left', async () => {
    const { server } = await openApp();
    await askHere('Question 1');
    await enterTrial();
    const route = 'POST /api/chat/sessions/conversation-1/messages';
    server.refuse(route, FULL);
    await askHere('Question 2');

    expect(linesOf(FULL_TITLE)).toBe(1);
    neverSaysForbidden();
    expect(barText()).toBe('Question 2');
    expect(server.calls(route)).toHaveLength(2);

    server.refuse(route, null);
    await closeWindow();
    await askHere('Question 2');
    await askHere('Question 3');
    expect(linesOf(FULL_TITLE)).toBe(0);
    expect(server.calls(route)).toHaveLength(4);
  });

  it('leads to the account', async () => {
    const { server } = await openApp();
    server.refuse(OPEN_TRIAL, FULL);
    await askHere('Question 1');
    await enterTrial();
    await touch(CREATE_ACCOUNT);

    expect(pageShown()).toBe('/auth');
    expect(linesOf(FULL_TITLE)).toBe(0);
  });
});
