import '../../../helpers/test-utils';
import {
  ATTACH,
  FIELD,
  MIC,
  SEND,
  VOICE_SEND,
  isEnabled,
  microphone,
  mockServer,
  offlineError,
  openComposerScreen,
  press,
  type,
  wait,
} from '../../../helpers/composer-screen.setup';
import { screen } from '../../../helpers/render-chat-screen';

const PHOTO = 'attachment-picker-gallery';

const mainButton = (): string =>
  [MIC, SEND].filter((testID) => screen.queryByTestId(testID)).join(' + ');

const choosePhoto = async () => {
  await press(ATTACH);
  await press(PHOTO);
  await wait();
};

const draft = (): string => screen.getByTestId(FIELD).props.value as string;

const holdAnswer = () => {
  let release: (isSent: boolean) => void = () => undefined;
  mockServer.sendMessageSmart.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        release = (isSent) => {
          if (isSent) resolve({});
          else reject(offlineError());
        };
      }),
  );
  return async (isSent: boolean) => {
    release(isSent);
    await wait();
  };
};

describe('CHAT-SAI-1', () => {
  it('CHAT-SAI-1 · une barre, micro ou envoyer', async () => {
    await openComposerScreen();
    expect(mainButton()).toBe(MIC);
    type('   ');
    expect(mainButton()).toBe(MIC);
    type('Bonjour');
    expect(mainButton()).toBe(SEND);
    type('');
    expect(mainButton()).toBe(MIC);

    await choosePhoto();
    expect(mainButton()).toBe(SEND);
    expect(isEnabled(SEND)).toBe(true);
    await press('composer-remove-photo');
    expect(mainButton()).toBe(MIC);
    expect(isEnabled(MIC)).toBe(true);
  });

  it('pendant une réponse, le bouton attend et le texte reste modifiable', async () => {
    await openComposerScreen();
    const answer = holdAnswer();
    type('Qui a peint ce tableau ?');
    await press(SEND);

    expect(mainButton()).toBe(MIC);
    expect(isEnabled(MIC)).toBe(false);
    await press(MIC);
    expect(microphone.recordingsStarted).not.toHaveBeenCalled();

    expect(screen.getByTestId(FIELD).props.editable).not.toBe(false);
    type('Et le peintre ?');
    expect(mainButton()).toBe(SEND);
    expect(isEnabled(SEND)).toBe(false);
    await press(SEND);
    expect(mockServer.sendMessageSmart).toHaveBeenCalledTimes(1);
    expect(draft()).toBe('Et le peintre ?');

    await answer(false);
    expect(draft()).toBe('Et le peintre ?');
    expect(isEnabled(SEND)).toBe(true);
  });

  it('un envoi non parti rend le texte et la photo', async () => {
    await openComposerScreen();
    mockServer.sendMessageSmart.mockRejectedValue(offlineError());
    await choosePhoto();
    type('Bonjour');
    await press(SEND);
    await wait();

    expect(mockServer.sendMessageSmart).toHaveBeenCalledTimes(1);
    expect(draft()).toBe('Bonjour');
    expect(screen.getByTestId('composer-photo').props.source).toEqual({
      uri: 'file:///galerie.jpg',
    });
  });

  it('hors ligne, le message rejoint la file', async () => {
    await openComposerScreen({ isOnline: false });
    type('Bonjour');
    await press(SEND);

    expect(mockServer.sendMessageSmart).not.toHaveBeenCalled();
    expect(screen.getByText('Bonjour')).toBeTruthy();
    expect(draft()).toBe('');
    expect(screen.queryByText("Échec de l'envoi")).toBeNull();
  });

  it('sans accord pour l’IA, aucun bouton n’agit', async () => {
    await openComposerScreen({ consent: 'never' });
    expect([MIC, ATTACH].map(isEnabled)).toEqual([false, false]);
    await press(MIC);
    await press(ATTACH);
    expect(screen.queryByTestId(PHOTO)).toBeNull();
    expect(screen.queryByTestId(VOICE_SEND)).toBeNull();

    type('Bonjour');
    expect(screen.queryByTestId(SEND)).toBeNull();
    expect(mockServer.sendMessageSmart).not.toHaveBeenCalled();
    expect(microphone.recordingsStarted).not.toHaveBeenCalled();
  });
});
