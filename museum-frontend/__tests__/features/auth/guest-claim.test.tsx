import '../../helpers/test-utils';

import {
  ACCEPT,
  askHere,
  barText,
  enterTrial,
  inPage,
  linesOf,
  openApp,
  pageShown,
  touch,
} from '../../helpers/guest-app.setup';
import { BROKEN } from '../../helpers/guest-server';

const CLAIM = 'POST /api/auth/guest/claim';
const HOME = '/(tabs)/home';

const openTrial = async () => {
  const app = await openApp();
  await askHere('Question 1');
  await enterTrial();
  return app;
};

describe("APP-3 · le compte reprend la visite de l'essai", () => {
  it('moves the conversations to the account that signs in', async () => {
    const { server, signIn } = await openTrial();
    await signIn();

    expect(server.calls(CLAIM)).toEqual([
      expect.objectContaining({ owner: 'account', body: { refreshToken: 'guest-refresh-7' } }),
    ]);
    expect(server.conversationsOf('account')).toEqual(['conversation-1']);
  });

  it.each([
    ['the server breaks', 'server'],
    ['the network is cut', 'network'],
  ])('signs in when %s, and claims at the next opening', async (_reason, kind) => {
    const { server, signIn, setOnline, restart } = await openTrial();
    if (kind === 'server') server.refuse(CLAIM, BROKEN);
    else await setOnline(false);
    await signIn();
    expect(server.conversationsOf('account')).toEqual([]);
    expect(pageShown()).not.toBe('/auth');

    server.refuse(CLAIM, null);
    if (kind === 'network') await setOnline(true);
    await restart();
    expect(server.conversationsOf('account')).toEqual(['conversation-1']);

    const claims = server.calls(CLAIM).length;
    await restart();
    expect(server.calls(CLAIM)).toHaveLength(claims);
  });

  it('gives up without a word when the trial is refused for good', async () => {
    const { server, signIn, restart } = await openTrial();
    server.refuse(CLAIM, { status: 400, code: 'BAD_REQUEST' });
    await signIn();
    const claims = server.calls(CLAIM).length;
    expect(claims).toBe(1);
    expect(linesOf('Erreur')).toBe(0);

    await restart();
    expect(server.calls(CLAIM)).toHaveLength(claims);
  });

  it('sends a waiting question only once the visit is claimed', async () => {
    const { server, signIn, setOnline } = await openTrial();
    await setOnline(false);
    await askHere('Question 2');
    await signIn();
    await touch(ACCEPT);
    const release = server.hold(CLAIM);
    await setOnline(true);
    expect(server.questions()).toHaveLength(1);

    release();
    await setOnline(true);
    expect(server.conversationsOf('account')).toEqual(['conversation-1']);
    expect(server.questions().map(({ owner }) => owner)).toEqual(['guest', 'account']);
  });

  it('asks the account for its own agreement before it sends', async () => {
    const { server, signIn } = await openTrial();
    await signIn();
    expect(linesOf(ACCEPT)).toBe(1);
    const bar = inPage().getByTestId('chat-input', { includeHiddenElements: true });
    expect(bar.props.editable).toBe(false);

    await touch(ACCEPT);
    await askHere('Question 2');
    expect(server.questions().map(({ owner }) => owner)).toEqual(['guest', 'account']);
    expect(server.grantedBy('account')).toContain('third_party_ai_text_openai');
  });

  it('never gives the visit of one to the next account', async () => {
    const { server, signIn, signOut, restart } = await openTrial();
    server.refuse(CLAIM, BROKEN);
    await signIn(8);
    await signOut();
    server.refuse(CLAIM, null);
    const claims = server.calls(CLAIM).length;
    await signIn(9);
    await restart();

    expect(server.calls(CLAIM)).toHaveLength(claims);
    expect(server.conversationsOf('account')).toEqual([]);
  });

  it('leaves nothing waiting for the next account after a sign-out', async () => {
    const { server, signIn, signOut, setOnline, goTo } = await openTrial();
    await signIn();
    await setOnline(false);
    await signOut();
    await goTo(HOME);
    expect(barText()).toBe('');
    const sent = server.questions().length;
    await signIn(9);
    await setOnline(true);

    expect(server.questions()).toHaveLength(sent);
  });
});
