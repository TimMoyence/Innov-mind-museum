import '../helpers/test-utils';

import { androidKeyboardRooms, captureKeyboard } from '../helpers/keyboard';
import { BORDEAUX, inHome, openHome, pressIn } from '../helpers/home-screen.setup';
import { screen } from '../helpers/render-chat-screen';

const TITLE = 'Que regardez-vous ?';
const NEARBY = 'Que voir près de moi ?';
const ARTWORK = "Quelle œuvre découvrir aujourd'hui ?";
const HOW_TO_LOOK = 'Comment regarder un tableau ?';

const suggestions = (): string[] =>
  [NEARBY, HOW_TO_LOOK, ARTWORK].filter((label) => inHome().queryByText(label) !== null);

describe("APP-ACCUEIL-1 · l'accueil est l'invitation du chat", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows the invitation, two suggestions, the AI mention and the message bar', async () => {
    await openHome();

    expect(inHome().getByText(TITLE)).toBeTruthy();
    expect(inHome().getByText('Photographier')).toBeTruthy();
    expect(suggestions()).toEqual([HOW_TO_LOOK, ARTWORK]);
    expect(inHome().getAllByText(/Réponses générées par IA/)).toHaveLength(1);
    expect(inHome().getByTestId('chat-input')).toBeTruthy();
  });

  it('suggests what is nearby once the position is known', async () => {
    await openHome({ position: BORDEAUX });

    expect(suggestions()).toEqual([NEARBY, ARTWORK]);
  });

  it('opens the settings from the gear', async () => {
    await openHome();
    await pressIn(inHome(), 'home-settings-button');

    expect(screen.getByText('/(stack)/settings')).toBeTruthy();
  });

  it('keeps nothing of the former home', async () => {
    await openHome();

    expect(inHome().getByText(TITLE)).toBeTruthy();
    expect(inHome().queryByTestId('brand-mark')).toBeNull();
    expect(
      inHome().queryByText(/Mode guidé|Démarrer une conversation|Mon carnet|compagnon de musée/),
    ).toBeNull();
  });

  it('keeps the title, the camera and the bar while the keyboard is open', async () => {
    const emitKeyboard = captureKeyboard();
    await openHome();
    await emitKeyboard('keyboardWillShow');

    expect(inHome().getByText(TITLE)).toBeTruthy();
    expect(inHome().getByText('Photographier')).toBeTruthy();
    expect(inHome().getByTestId('chat-input')).toBeTruthy();
    expect(suggestions()).toEqual([]);
  });

  it('APP-ONGLETS-3 · on Android the message bar stays above the keyboard, then goes back down', async () => {
    expect(await androidKeyboardRooms(() => openHome())).toEqual({
      covered: 292,
      closed: 0,
      alreadyResized: 0,
    });
  });
});
