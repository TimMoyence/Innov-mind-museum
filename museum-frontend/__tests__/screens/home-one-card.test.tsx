import '../helpers/test-utils';

import { mockServer, SEND, wait } from '../helpers/composer-screen.setup';
import { captureKeyboard } from '../helpers/keyboard';
import {
  BORDEAUX,
  inHome,
  mockSuggestions,
  openHome,
  pressIn,
  SEARCHING,
  SILENT,
  touchIn,
  typeAtHome,
} from '../helpers/home-screen.setup';
import { makeListSessionsResponse } from '../helpers/factories';

import { useConversationsStore } from '@/features/conversation/infrastructure/conversationsStore';

const RESUME = 'conversation-resumption-banner';
const MUSEUM = 'proactive-museum-banner';
const ARTWORK = 'daily-art-card';
const DAY = 86_400_000;

const cards = (): string[] =>
  [RESUME, MUSEUM, ARTWORK].filter((testID) => inHome().queryByTestId(testID) !== null);

const visitFrom = (age: number) => {
  const [visit] = makeListSessionsResponse().sessions;
  const at = new Date(Date.now() - age).toISOString();
  return { sessions: [{ ...visit, updatedAt: at, messageCount: 4 }] };
};

const hasVisit = (age: number) => {
  mockSuggestions.listSessions.mockImplementation(() => Promise.resolve(visitFrom(age)));
};
const hasMuseum = (confidence = 0.9) => {
  mockSuggestions.detectMuseum.mockResolvedValue({
    museumId: 7,
    name: 'CAPC',
    distance: 40,
    confidence,
  });
};
const never = () => new Promise(() => undefined);
const holdVisits = () => {
  let release: (visits: ReturnType<typeof visitFrom>) => void = () => undefined;
  mockSuggestions.listSessions.mockReturnValue(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  return async (age: number) => {
    release(visitFrom(age));
    await wait();
  };
};
const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');

beforeEach(() => {
  mockSuggestions.dailyArt.mockResolvedValue({
    title: 'La Nuit étoilée',
    artist: 'Vincent van Gogh',
    year: '1889',
    imageUrl: 'https://example.com/nuit.jpg',
    description: '',
    funFact: '',
    museum: 'MoMA',
  });
});

describe("APP-ACCUEIL-4 · une seule carte, dans l'ordre reprise, musée, œuvre du jour", () => {
  it('offers the visit of six days ago before the nearby museum', async () => {
    hasVisit(6 * DAY);
    hasMuseum();
    await openHome({ position: BORDEAUX });

    expect(cards()).toEqual([RESUME]);
  });

  it('forgets a visit of seven days', async () => {
    hasVisit(7 * DAY);
    hasMuseum();
    await openHome({ position: BORDEAUX });

    expect(cards()).toEqual([MUSEUM]);
  });

  it('shows the artwork of the day without visit nor museum', async () => {
    await openHome({ position: BORDEAUX });

    expect(cards()).toEqual([ARTWORK]);
  });

  it.each([
    ['sure', 0.9],
    ['unsure', 0.6],
  ])('goes from the visit to a %s museum, then to the artwork', async (_name, confidence) => {
    hasVisit(DAY);
    hasMuseum(confidence);
    await openHome({ position: BORDEAUX });
    await pressIn(inHome(), 'conversation-resumption-dismiss');
    expect(cards()).toEqual([MUSEUM]);

    await pressIn(inHome(), 'proactive-museum-dismiss');
    expect(cards()).toEqual([ARTWORK]);
  });

  it('shows nothing once the artwork is dismissed', async () => {
    await openHome();
    expect(cards()).toEqual([ARTWORK]);
    await pressIn(inHome(), 'daily-art-dismiss');

    expect(cards()).toEqual([]);
    expect(inHome().queryByText('Aucune œuvre enregistrée')).toBeNull();
  });

  it('shows the artwork when the position is refused', async () => {
    await openHome();

    expect(cards()).toEqual([ARTWORK]);
  });

  it('waits for the position, then gives up on a silent one', async () => {
    const app = await openHome({ position: SEARCHING });
    expect(cards()).toEqual([]);
    await app.moveTo(SILENT);

    expect(cards()).toEqual([ARTWORK]);
  });

  it('ignores a list of visits in error', async () => {
    mockSuggestions.listSessions.mockRejectedValue(new Error('down'));
    hasMuseum();
    await openHome({ position: BORDEAUX });

    expect(cards()).toEqual([MUSEUM]);
  });

  it('offers the visit that has just begun when coming back', async () => {
    const app = await openHome();
    expect(cards()).toEqual([ARTWORK]);
    typeAtHome('Qui a peint la Joconde ?');
    await pressIn(inHome(), SEND);
    expect(mockServer.createSession).toHaveBeenCalledTimes(1);
    hasVisit(0);
    await app.goBack();

    expect(cards()).toEqual([RESUME]);
  });

  it('keeps a dismissed visit away when the list answers afterwards', async () => {
    hasVisit(DAY);
    hasMuseum();
    const app = await openHome({ position: BORDEAUX });
    await app.follow('/(stack)/settings');
    const answer = holdVisits();
    await app.goBack();
    expect(cards()).toEqual([RESUME]);

    await pressIn(inHome(), 'conversation-resumption-dismiss');
    expect(cards()).toEqual([MUSEUM]);
    await answer(DAY);

    expect(cards()).toEqual([MUSEUM]);
  });

  it('no longer offers a visit removed in the notebook, even before the list answers', async () => {
    const visits = visitFrom(DAY);
    mockSuggestions.listSessions.mockResolvedValue(visits);
    const app = await openHome({ position: BORDEAUX });
    expect(cards()).toEqual([RESUME]);
    await app.follow('/(stack)/settings');
    useConversationsStore.getState().removeItems(visits.sessions.map(({ id }) => id ?? ''));
    holdVisits();
    await app.goBack();

    expect(cards()).toEqual([]);
  });

  it('never swaps the artwork for the visit when coming back', async () => {
    const app = await openHome();
    expect(cards()).toEqual([ARTWORK]);
    await app.follow('/(stack)/settings');
    const answer = holdVisits();
    await app.goBack();
    expect(cards()).toEqual([]);
    await answer(0);

    expect(cards()).toEqual([RESUME]);
  });

  it('asks the museum and the artwork once, whatever the keyboard and the pages opened', async () => {
    const emitKeyboard = captureKeyboard();
    const app = await openHome({ position: BORDEAUX });
    await emitKeyboard('keyboardWillShow');
    await emitKeyboard('keyboardWillHide');
    await app.follow('/(stack)/settings');
    await app.goBack();

    expect(cards()).toEqual([ARTWORK]);
    expect(mockSuggestions.detectMuseum).toHaveBeenCalledTimes(1);
    expect(mockSuggestions.dailyArt).toHaveBeenCalledTimes(1);
  });

  it('resumes the visit it shows without opening another one', async () => {
    hasVisit(DAY);
    await openHome();
    await pressIn(inHome(), RESUME);

    expect(router.push).toHaveBeenLastCalledWith(
      expect.stringMatching(/^\/\(stack\)\/chat\/[^?]+$/),
    );
    expect(mockServer.createSession).not.toHaveBeenCalled();
  });

  it('starts listening in the museum it shows', async () => {
    hasMuseum();
    await openHome({ position: BORDEAUX });
    await pressIn(inHome(), MUSEUM);

    expect(mockServer.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        museumId: 7,
        museumName: 'CAPC',
        coordinates: { lat: 44.84, lng: -0.57 },
      }),
    );
    expect(router.push).toHaveBeenLastCalledWith('/(stack)/chat/session-1?intent=audio');
  });

  it('opens the choice of a museum when it is not sure', async () => {
    hasMuseum(0.6);
    await openHome({ position: BORDEAUX });
    await touchIn(inHome(), 'Choisir un autre musée');

    expect(router.push).toHaveBeenLastCalledWith('/(stack)/museums-picker');
    expect(mockServer.createSession).not.toHaveBeenCalled();
  });

  it('shows nothing at all when there is nothing to show', async () => {
    mockSuggestions.dailyArt.mockRejectedValue(new Error('down'));
    await openHome();

    expect(inHome().getByText('Que regardez-vous ?')).toBeTruthy();
    expect(cards()).toEqual([]);
    expect(inHome().queryByText('Aucune œuvre enregistrée')).toBeNull();
  });

  it.each([
    ['the visits', () => mockSuggestions.listSessions.mockImplementation(never)],
    ['the museum', () => mockSuggestions.detectMuseum.mockImplementation(never)],
  ])('never shows the artwork while %s may still answer', async (_name, hold) => {
    hold();
    await openHome({ position: BORDEAUX });

    expect(cards()).toEqual([]);
  });

  it('puts the card away while the keyboard is open', async () => {
    const emitKeyboard = captureKeyboard();
    await openHome();
    expect(cards()).toEqual([ARTWORK]);
    await emitKeyboard('keyboardWillShow');

    expect(cards()).toEqual([]);
  });
});
