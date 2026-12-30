import '../helpers/test-utils';

import { mockServer, SEND, setNetwork, wait } from '../helpers/composer-screen.setup';
import {
  BORDEAUX,
  barOf,
  inChat,
  inHome,
  isChatOpen,
  openHome,
  pressIn,
  sentTexts,
  touchIn,
  typeAtHome,
} from '../helpers/home-screen.setup';
import {
  makeAppError,
  makeCreateSessionResponse,
  makePostMessageResponse,
} from '../helpers/factories';
import { fireEvent, screen } from '../helpers/render-chat-screen';

const QUESTION = 'Qui a peint la Joconde ?';
const SUGGESTION = 'Comment regarder un tableau ?';
const ACCEPT = 'Accepter tout';
const PRIVACY = 'Lire notre politique de confidentialité';
const NETWORK_ERROR = /connexion|réseau|joindre/i;

const ask = async (question = QUESTION) => {
  typeAtHome(question);
  await pressIn(inHome(), SEND);
};

const unreachable = () => {
  mockServer.createSession.mockRejectedValue(makeAppError({ kind: 'Network' }));
};

describe('APP-ACCUEIL-2 · la question part une seule fois dans la nouvelle conversation', () => {
  it('sends the typed question once in a new conversation', async () => {
    await openHome();
    await ask();

    expect(mockServer.createSession).toHaveBeenCalledTimes(1);
    expect(isChatOpen()).toBe(true);
    expect(sentTexts()).toEqual([QUESTION]);
    expect(barOf(inChat())).toBe('');
  });

  it('sends a touched suggestion the same way', async () => {
    await openHome();
    await touchIn(inHome(), SUGGESTION);

    expect(sentTexts()).toEqual([SUGGESTION]);
  });

  it('waits for the AI agreement in the bar, then leaves once', async () => {
    await openHome({ consent: 'never' });
    await ask();

    expect(sentTexts()).toEqual([]);
    expect(barOf(inChat())).toBe(QUESTION);

    await touchIn(inChat(), ACCEPT);
    expect(sentTexts()).toEqual([QUESTION]);
    expect(barOf(inChat())).toBe('');
  });

  it('survives reading the privacy page before the agreement', async () => {
    const app = await openHome({ consent: 'never' });
    await ask();
    await touchIn(inChat(), PRIVACY);
    expect(screen.getByText('/(stack)/privacy')).toBeTruthy();
    await app.goBack();
    expect(sentTexts()).toEqual([]);

    await touchIn(inChat(), ACCEPT);
    expect(sentTexts()).toEqual([QUESTION]);
  });

  it('joins the waiting line offline, then leaves once when the network returns', async () => {
    const app = await openHome();
    mockServer.postMessage.mockResolvedValue(makePostMessageResponse());
    mockServer.createSession.mockImplementation(() => {
      setNetwork(false);
      return Promise.resolve(makeCreateSessionResponse());
    });
    await ask();
    expect(sentTexts()).toEqual([]);
    expect(mockServer.postMessage).not.toHaveBeenCalled();
    expect(inChat().getAllByText(QUESTION)).toHaveLength(1);
    expect(barOf(inChat())).toBe('');

    await app.setOnline(true);
    expect(mockServer.postMessage).toHaveBeenCalledTimes(1);
    expect(mockServer.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ text: QUESTION }),
    );
    expect(sentTexts()).toEqual([]);
  });

  it('sends the position with a question about the surroundings', async () => {
    await openHome({ position: BORDEAUX });
    await touchIn(inHome(), 'Que voir près de moi ?');

    expect(mockServer.sendMessageSmart).toHaveBeenCalledWith(
      expect.objectContaining({ location: expect.stringContaining('44.84') }),
    );
  });

  it('keeps the draft of the bar over a suggestion that did not leave', async () => {
    await openHome();
    unreachable();
    typeAtHome(QUESTION);
    await touchIn(inHome(), SUGGESTION);

    expect(barOf(inHome())).toBe(QUESTION);
  });

  it('keeps a refused question in the bar of the conversation', async () => {
    await openHome();
    mockServer.sendMessageSmart.mockRejectedValue(makeAppError({ kind: 'DailyLimitReached' }));
    await ask();

    expect(barOf(inChat())).toBe(QUESTION);
  });

  it.each([
    ['a typed question', () => ask()],
    ['a suggestion', () => touchIn(inHome(), SUGGESTION)],
  ])('keeps %s at home with the error when nothing opens', async (kind, act) => {
    await openHome();
    unreachable();
    await act();

    expect(isChatOpen()).toBe(false);
    expect(barOf(inHome())).toBe(kind === 'a suggestion' ? SUGGESTION : QUESTION);
    expect(inHome().getByText(NETWORK_ERROR)).toBeTruthy();
  });

  it('opens one conversation for two quick touches, the first one', async () => {
    await openHome();
    fireEvent.press(inHome().getByText(SUGGESTION));
    fireEvent.press(inHome().getByText('Photographier'));
    await wait();

    expect(mockServer.createSession).toHaveBeenCalledTimes(1);
    expect(sentTexts()).toEqual([SUGGESTION]);
  });

  it('opens nothing more between the answer and the opened page', async () => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    await openHome();
    router.push.mockImplementation(() => undefined);
    await touchIn(inHome(), SUGGESTION);
    await touchIn(inHome(), 'Photographier');

    expect(mockServer.createSession).toHaveBeenCalledTimes(1);
  });

  it('never sends it again when the conversation is reopened', async () => {
    const app = await openHome();
    await ask();
    await app.goBack();
    await app.follow('/(stack)/chat/session-1');

    expect(sentTexts()).toEqual([QUESTION]);
  });

  it('never sends a question carried by a link', async () => {
    const app = await openHome();
    expect(inHome().getByTestId('chat-input')).toBeTruthy();
    await app.follow('/(stack)/chat/session-1?question=Bonjour');

    expect(sentTexts()).toEqual([]);
    expect(barOf(inChat())).toBe('');
  });

  it('never opens a conversation for an empty bar', async () => {
    await openHome();
    typeAtHome('   ');

    expect(inHome().queryByTestId(SEND)).toBeNull();
    expect(mockServer.createSession).not.toHaveBeenCalled();
  });
});

describe("APP-ACCUEIL-5 · une question non partie revient à l'accueil", () => {
  it('comes back to the home bar, then leaves once in a new conversation', async () => {
    const app = await openHome({ consent: 'never' });
    await ask();
    await app.goBack();
    expect(barOf(inHome())).toBe(QUESTION);

    await pressIn(inHome(), SEND);
    await touchIn(inChat(), ACCEPT);
    expect(mockServer.createSession).toHaveBeenCalledTimes(2);
    expect(sentTexts()).toEqual([QUESTION]);
  });

  it('leaves the home bar empty once the question is gone', async () => {
    const app = await openHome();
    await ask();
    await app.goBack();

    expect(barOf(inHome())).toBe('');
  });

  it('never shows up in another conversation', async () => {
    const app = await openHome({ consent: 'never' });
    await ask();
    await app.follow('/(stack)/chat/another');

    const bars = screen.getAllByTestId('chat-input', { includeHiddenElements: true });
    expect(bars.at(-1)?.props.value).toBe('');
  });

  it('is forgotten when the account signs out', async () => {
    const app = await openHome({ consent: 'never' });
    await ask();
    await app.signOut();
    await app.goBack();

    expect(barOf(inHome())).toBe('');
  });

  it('forgets a draft of the home bar when the account signs out', async () => {
    const app = await openHome();
    typeAtHome(QUESTION);
    await app.signOut();

    expect(barOf(inHome())).toBe('');
  });

  it.each(['refused', 'accepted'])(
    'keeps nothing for the next account when the session expires before a %s opening',
    async (outcome) => {
      let settle: () => void = () => undefined;
      const app = await openHome();
      mockServer.createSession.mockReturnValue(
        new Promise((resolve, reject) => {
          settle = () => {
            if (outcome === 'accepted') resolve(makeCreateSessionResponse());
            else reject(makeAppError({ kind: 'Unauthorized' }));
          };
        }),
      );
      await ask();
      await app.expireSession();
      settle();
      await wait();

      expect(barOf(inHome())).toBe('');
      expect(isChatOpen()).toBe(false);
    },
  );

  it('opens nothing for an account that left before the answer', async () => {
    let answer: (created: ReturnType<typeof makeCreateSessionResponse>) => void = () => undefined;
    const app = await openHome();
    mockServer.createSession.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await ask();
    await pressIn(inHome(), 'home-settings-button');
    await app.signOut();
    answer(makeCreateSessionResponse());
    await wait();
    await app.goBack();

    expect(isChatOpen()).toBe(false);
    expect(barOf(inHome())).toBe('');
  });
});
