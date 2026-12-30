import '../helpers/test-utils';

import {
  FIELD,
  mockServer,
  offlineError,
  openComposerScreen,
  phone,
  press,
  wait,
} from '../helpers/composer-screen.setup';
import { makeApiMessage } from '../helpers/factories';
import { androidKeyboardRooms, captureKeyboard } from '../helpers/keyboard';
import { fireEvent, screen } from '../helpers/render-chat-screen';

const mockPosition: { latitude: number | null; longitude: number | null } = {
  latitude: null,
  longitude: null,
};
jest.mock('@/features/museum/application/useLocation', () => ({
  useLocation: () => mockPosition,
}));

const TITLE = 'Que regardez-vous ?';
const TAKE_PHOTO = 'Photographier';
const NEARBY = 'Que voir près de moi ?';
const ARTWORK = "Quelle œuvre découvrir aujourd'hui ?";
const HOW_TO_LOOK = 'Comment regarder un tableau ?';
const AI_MENTION = /Réponses générées par IA/;

const suggestions = (): string[] =>
  [NEARBY, ARTWORK, HOW_TO_LOOK].filter((label) => screen.queryByText(label) !== null);

const sentTexts = (): unknown[] =>
  mockServer.sendMessageSmart.mock.calls.map(([message]) => (message as { text?: string }).text);

const touch = async (label: string) => {
  fireEvent.press(screen.getByText(label, { includeHiddenElements: true }));
  await wait(0);
};

describe('CHAT-VIDE-1 · une invitation qui agit', () => {
  beforeEach(() => {
    Object.assign(mockPosition, { latitude: 44.84, longitude: -0.58 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('CHAT-VIDE-1 · Photographier ouvre l’appareil photo', async () => {
    await openComposerScreen();
    expect(screen.getByText(TITLE)).toBeTruthy();
    await touch(TAKE_PHOTO);
    expect(phone.openCamera).toHaveBeenCalledTimes(1);
  });

  it('CHAT-VIDE-1 · la mention IA est là une seule fois', async () => {
    await openComposerScreen();
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getAllByText(AI_MENTION)).toHaveLength(1);
  });

  it('CHAT-VIDE-1 · position connue : ce qui est proche, puis une œuvre', async () => {
    await openComposerScreen();
    expect(suggestions()).toEqual([NEARBY, ARTWORK]);
    await touch(NEARBY);
    expect(sentTexts()).toEqual([NEARBY]);
    await wait();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('CHAT-VIDE-1 · position inconnue : aucune promesse sur les environs', async () => {
    Object.assign(mockPosition, { latitude: null, longitude: null });
    await openComposerScreen();
    expect(suggestions()).toEqual([ARTWORK, HOW_TO_LOOK]);
    await touch(HOW_TO_LOOK);
    expect(sentTexts()).toEqual([HOW_TO_LOOK]);
  });

  it('CHAT-VIDE-1 · deux touchers rapides envoient un seul message', async () => {
    await openComposerScreen();
    const suggestion = screen.getByText(ARTWORK);
    fireEvent.press(suggestion);
    fireEvent.press(suggestion);
    await wait();
    expect(sentTexts()).toEqual([ARTWORK]);
  });

  it('CHAT-VIDE-1 · clavier ouvert, il reste le titre et Photographier', async () => {
    const emitKeyboard = captureKeyboard();
    await openComposerScreen();
    expect(suggestions()).toHaveLength(2);

    await emitKeyboard('keyboardWillShow');
    await emitKeyboard('keyboardDidShow');

    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.getByText(TAKE_PHOTO)).toBeTruthy();
    expect(suggestions()).toEqual([]);
    expect(screen.queryByText(AI_MENTION)).toBeNull();
  });

  it('APP-ONGLETS-3 · on Android the message bar stays above the keyboard, then goes back down', async () => {
    expect(await androidKeyboardRooms(() => openComposerScreen())).toEqual({
      covered: 292,
      closed: 0,
      alreadyResized: 0,
    });
  });

  it.each(['never', 'unread'] as const)(
    'CHAT-VIDE-1 · accord pour l’IA « %s » : aucune suggestion ne part',
    async (consent) => {
      await openComposerScreen({ consent });
      await touch(ARTWORK);
      await wait();
      expect(mockServer.sendMessageSmart).not.toHaveBeenCalled();
    },
  );

  it('CHAT-VIDE-1 · l’invitation attend la fin du chargement', async () => {
    const view = await openComposerScreen({ isSessionSlow: true });
    expect(screen.queryByText(TITLE)).toBeNull();
    await view.finishLoading();
    expect(screen.getByText(TITLE)).toBeTruthy();
  });

  it('CHAT-VIDE-1 · chargement en échec : l’erreur, jamais l’invitation, même l’erreur fermée', async () => {
    mockServer.getSession.mockRejectedValueOnce(offlineError());
    await openComposerScreen();
    expect(screen.getByTestId('error-notice')).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();

    await press('error-notice-dismiss');
    expect(screen.queryByTestId('error-notice')).toBeNull();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(screen.getByTestId(FIELD)).toBeTruthy();
  });

  it('CHAT-VIDE-1 · une conversation commencée n’invite plus', async () => {
    await openComposerScreen({ messages: [makeApiMessage({ text: 'Bonjour' })] });
    expect(screen.getByText('Bonjour')).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(suggestions()).toEqual([]);
  });
});
