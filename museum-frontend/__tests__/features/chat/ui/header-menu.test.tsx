import '../../../helpers/test-utils';
import { Keyboard, StyleSheet } from 'react-native';
import { router } from 'expo-router';

import {
  mockServer,
  openComposerScreen,
  press,
  wait,
} from '../../../helpers/composer-screen.setup';
import { makeApiMessage } from '../../../helpers/factories';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

const MENU = 'chat-menu-button';
const BACK = 'Fermer la conversation';
const READ_ALOUD = 'Lecture à voix haute';
const SUMMARY = 'Résumé de visite';
const ABOUT_AI = "À propos de l'IA";
const AI_NOTICE = 'Je suis une intelligence artificielle. Je peux faire des erreurs.';

const conversation = [
  makeApiMessage({ id: 'q', role: 'user', text: 'Quel âge a ce pont ?' }),
  makeApiMessage({ id: 'a', role: 'assistant', text: 'Il date de 1822.' }),
];

const choices = (): string[] =>
  [READ_ALOUD, SUMMARY, ABOUT_AI].filter((label) => screen.queryByLabelText(label) !== null);

const openMenu = async () => {
  await press(MENU);
  await wait();
};

const goBack = async () => {
  fireEvent.press(screen.getByLabelText(BACK));
  await wait(0);
};

const titleSize = (): unknown =>
  StyleSheet.flatten(screen.getByTestId('chat-header-title').props.style).fontSize;

describe('CHAT-ENT-1', () => {
  it('CHAT-ENT-1 · retour, titre et menu', async () => {
    await openComposerScreen({ messages: conversation });

    expect(screen.getByTestId('chat-header-title')).toHaveTextContent('Bordeaux');
    expect(screen.getByText('Assistant IA')).toBeTruthy();
    expect(screen.getByLabelText(BACK)).toBeTruthy();
    expect(choices()).toEqual([]);
    for (const icon of ['headset', 'headset-outline', 'mic-off', 'mic-off-outline']) {
      expect(screen.queryByText(icon)).toBeNull();
    }

    await openMenu();
    expect(choices()).toEqual([READ_ALOUD, SUMMARY, ABOUT_AI]);
  });

  it('CHAT-ENT-1 · conversation vide : pas de résumé', async () => {
    await openComposerScreen();
    await openMenu();
    expect(choices()).toEqual([READ_ALOUD, ABOUT_AI]);
  });

  it('CHAT-ENT-1 · chaque choix ouvre ce qu’il annonce', async () => {
    await openComposerScreen({ messages: conversation });
    await openMenu();
    fireEvent.press(screen.getByLabelText(ABOUT_AI));
    await wait();
    expect(screen.getByText(AI_NOTICE)).toBeTruthy();
    expect(choices()).toEqual([]);

    fireEvent.press(screen.getByLabelText('Fermer'));
    await wait();
    await openMenu();
    fireEvent.press(screen.getByLabelText(SUMMARY));
    await wait();
    expect(screen.getByText('2 messages')).toBeTruthy();
    expect(choices()).toEqual([]);
  });

  it('CHAT-ENT-1 · le retour supprime une conversation vide, une seule fois', async () => {
    let finishDeletion: () => void = () => undefined;
    await openComposerScreen();
    mockServer.deleteSessionIfEmpty.mockReturnValue(
      new Promise<void>((resolve) => {
        finishDeletion = resolve;
      }),
    );
    expect(screen.getByTestId(MENU)).toBeTruthy();

    await goBack();
    await goBack();
    expect(screen.getByLabelText(BACK)).toBeDisabled();
    expect(router.back).not.toHaveBeenCalled();
    finishDeletion();
    await wait(0);

    expect(mockServer.deleteSessionIfEmpty.mock.calls).toEqual([['session-1']]);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('CHAT-ENT-1 · le retour garde une conversation commencée', async () => {
    await openComposerScreen({ messages: conversation });
    expect(screen.getByTestId(MENU)).toBeTruthy();
    await goBack();
    expect(mockServer.deleteSessionIfEmpty).not.toHaveBeenCalled();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('CHAT-ENT-1 · toucher le titre ferme le clavier, sans quitter', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    await openComposerScreen({ messages: conversation });
    dismiss.mockClear();
    expect(screen.getByTestId(MENU)).toBeTruthy();
    fireEvent.press(screen.getByTestId('chat-header-title'));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
    dismiss.mockRestore();
  });

  it('CHAT-ENT-1 · clavier ouvert, « ··· » le ferme pour montrer les choix', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
    await openComposerScreen({ messages: conversation });
    dismiss.mockClear();
    await openMenu();
    expect(choices()).toHaveLength(3);
    expect(dismiss).toHaveBeenCalledTimes(1);
    dismiss.mockRestore();
  });

  it('CHAT-ENT-1 · le titre garde sa taille pendant le défilement', async () => {
    await openComposerScreen({ messages: conversation });
    const before = titleSize();
    fireEvent.scroll(screen.getByTestId('message-list'), {
      nativeEvent: {
        contentOffset: { y: 400, x: 0 },
        contentSize: { height: 2_000, width: 390 },
        layoutMeasurement: { height: 600, width: 390 },
      },
    });
    await wait(0);
    expect(titleSize()).toBe(before);
  });

  it('CHAT-ENT-1 · en balade, « Visite guidée » reste sous l’en-tête', async () => {
    await openComposerScreen({ messages: conversation, savedIntent: 'walk' });
    expect(screen.getByText('Visite guidée')).toBeTruthy();
    await openMenu();
    expect(choices()).toEqual([READ_ALOUD, SUMMARY, ABOUT_AI]);
  });
});
