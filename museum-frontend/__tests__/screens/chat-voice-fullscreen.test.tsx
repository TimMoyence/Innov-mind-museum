import '../helpers/test-utils';
import { Alert } from 'react-native';

import {
  MIC,
  VOICE_CANCEL,
  VOICE_SEND,
  isEnabled,
  lockPhone,
  microphone,
  mockServer,
  offlineError,
  openComposerScreen,
  press,
  pressAndroidBack,
  wait,
} from '../helpers/composer-screen.setup';
import { fireEvent, screen } from '../helpers/render-chat-screen';

const LISTENING = 'Je vous écoute';
const FAILED = "Échec de l'envoi";
const VOICE_BUBBLE = 'Message vocal';

const isListening = () => screen.queryByText(LISTENING) !== null;
const sentFiles = () =>
  mockServer.postAudioMessage.mock.calls.map(
    ([params]) => (params as { audioUri: string }).audioUri,
  );
const retry = async (index = 0) => {
  const button = screen.getAllByLabelText('Réessayer')[index];
  if (!button) throw new Error('no retry button');
  fireEvent.press(button);
  await wait();
};
const recordAndSend = async () => {
  await press(MIC);
  await wait(2_000);
  await press(VOICE_SEND);
  await wait();
};

describe('CHAT-VOIX-1', () => {
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });

  it('CHAT-VOIX-1 · écouter, envoyer ou annuler', async () => {
    await openComposerScreen();
    expect(isListening()).toBe(false);
    await press(MIC);
    expect(isListening()).toBe(true);
    expect(screen.getByText('0:00')).toBeTruthy();
    await wait(900);
    expect(isEnabled(VOICE_SEND)).toBe(false);
    await press(VOICE_SEND);
    expect(isListening()).toBe(true);

    await wait(6_200);
    expect(screen.getByText('0:07')).toBeTruthy();
    expect(isEnabled(VOICE_SEND)).toBe(true);
    await wait(58_000);
    expect(screen.getByText('1:05')).toBeTruthy();

    await press(VOICE_SEND);
    await wait();
    expect(isListening()).toBe(false);
    expect(sentFiles()).toEqual(['file:///voice-1.m4a']);
    expect(microphone.isOpen()).toBe(false);
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it.each([
    ['Annuler', () => press(VOICE_CANCEL)],
    ['Retour Android', pressAndroidBack],
  ])('%s : aucun message, micro libéré', async (_name, leave) => {
    await openComposerScreen();
    await press(MIC);
    await wait(3_000);
    expect(microphone.isOpen()).toBe(true);
    await leave();
    await wait();

    expect(isListening()).toBe(false);
    expect(microphone.isOpen()).toBe(false);
    expect(mockServer.postAudioMessage).not.toHaveBeenCalled();
    expect(screen.queryByText(VOICE_BUBBLE)).toBeNull();
    expect(isEnabled(MIC)).toBe(true);
  });

  it('hors ligne : en échec, puis Réessayer renvoie le même enregistrement', async () => {
    const { setOnline } = await openComposerScreen({ isOnline: false });
    mockServer.postAudioMessage.mockRejectedValue(offlineError());
    await recordAndSend();
    await recordAndSend();

    expect(isListening()).toBe(false);
    expect(screen.getAllByText(FAILED)).toHaveLength(2);

    mockServer.postAudioMessage.mockClear();
    await setOnline(true);
    expect(mockServer.sendMessageSmart).not.toHaveBeenCalled();
    await retry();

    expect(sentFiles()).toEqual(['file:///voice-1.m4a']);
    expect(mockServer.sendMessageSmart).not.toHaveBeenCalled();
    expect(screen.getAllByText(FAILED)).toHaveLength(2);
  });

  it('Réessayer pendant un autre envoi garde le vocal', async () => {
    await openComposerScreen();
    mockServer.postAudioMessage.mockRejectedValue(offlineError());
    await recordAndSend();
    await recordAndSend();
    mockServer.postAudioMessage.mockClear();
    mockServer.postAudioMessage.mockReturnValue(new Promise(() => undefined));

    await retry(0);
    expect(screen.getAllByText(FAILED)).toHaveLength(1);
    await retry(0);
    expect(screen.getAllByText(FAILED)).toHaveLength(1);
    expect(sentFiles()).toEqual(['file:///voice-1.m4a']);
  });

  it('les messages qui finissent de charger ne coupent pas l’enregistrement', async () => {
    const { finishLoading } = await openComposerScreen({ isSessionSlow: true });
    await press(MIC);
    await wait(2_000);
    await finishLoading();

    expect(screen.getByText('0:03')).toBeTruthy();
    expect(isEnabled(VOICE_SEND)).toBe(true);
    expect(microphone.isOpen()).toBe(true);
  });

  it('un vocal en cours d’arrêt bloque tout autre geste et part une seule fois', async () => {
    await openComposerScreen();
    await press(MIC);
    await wait(2_000);
    const finishStopping = microphone.holdStop();
    await press(VOICE_SEND);
    await press(VOICE_SEND);
    await press(VOICE_CANCEL);
    await pressAndroidBack();
    expect(isEnabled(VOICE_SEND)).toBe(false);
    expect(isEnabled(VOICE_CANCEL)).toBe(false);
    expect(screen.getByText('0:02')).toBeTruthy();

    await finishStopping();
    expect(screen.queryByTestId(VOICE_SEND)).toBeNull();
    expect(sentFiles()).toEqual(['file:///voice-1.m4a']);
  });

  it('verrouillé juste après une seconde : Envoyer est actif', async () => {
    await openComposerScreen();
    await press(MIC);
    await wait(950);
    jest.setSystemTime(Date.now() + 80);
    await lockPhone();
    expect(isEnabled(VOICE_SEND)).toBe(true);
  });

  it('un enregistrement oublié s’arrête à deux minutes et reste à envoyer', async () => {
    await openComposerScreen();
    await press(MIC);
    await wait(150_000);
    expect(microphone.isOpen()).toBe(false);
    expect(screen.getByText('2:00')).toBeTruthy();
    expect(isEnabled(VOICE_SEND)).toBe(true);
  });

  it('téléphone verrouillé : la capture s’arrête, le vocal reste à envoyer', async () => {
    await openComposerScreen();
    await press(MIC);
    await wait(7_200);
    await lockPhone();
    expect(microphone.isOpen()).toBe(false);
    await wait(30_000);

    expect(screen.getByText('0:07')).toBeTruthy();
    expect(microphone.recordingsStarted).toHaveBeenCalledTimes(1);
    expect(mockServer.postAudioMessage).not.toHaveBeenCalled();
    await press(VOICE_SEND);
    await wait();
    expect(sentFiles()).toEqual(['file:///voice-1.m4a']);
  });

  it('téléphone verrouillé, puis Annuler : aucun message', async () => {
    await openComposerScreen();
    await press(MIC);
    await wait(3_000);
    await lockPhone();
    await press(VOICE_CANCEL);
    await wait();
    expect(screen.queryByTestId(VOICE_SEND)).toBeNull();
    expect(mockServer.postAudioMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['micro', undefined],
    ['parler depuis l’accueil', 'audio'],
  ] as const)('%s : l’accord est relu avant d’écouter', async (_name, intent) => {
    const { readConsent } = await openComposerScreen({ consent: 'unread', intent });
    if (!intent) await press(MIC);
    await wait();
    expect(microphone.recordingsStarted).not.toHaveBeenCalled();

    await readConsent('true');
    expect(isListening()).toBe(true);
    expect(microphone.recordingsStarted).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['micro', undefined],
    ['parler depuis l’accueil', 'audio'],
  ] as const)(
    '%s : accord jamais donné, la feuille s’ouvre sans écouter',
    async (_name, intent) => {
      const { readConsent } = await openComposerScreen({ consent: 'unread', intent });
      if (!intent) await press(MIC);
      await readConsent(null);

      expect(screen.getByText('Réponses générées par IA')).toBeTruthy();
      expect(isListening()).toBe(false);
      expect(microphone.recordingsStarted).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['micro', undefined],
    ['parler depuis l’accueil', 'audio'],
  ] as const)('%s : l’annonce vocale passe avant l’enregistrement', async (_name, intent) => {
    await openComposerScreen({ isVoiceIntroAccepted: false, intent });
    if (!intent) await press(MIC);
    await wait();
    expect(microphone.recordingsStarted).not.toHaveBeenCalled();
    expect(isListening()).toBe(false);

    await press('voice-disclosure-start');
    await wait();
    expect(isListening()).toBe(true);
    expect(microphone.recordingsStarted).toHaveBeenCalledTimes(1);
  });

  it('micro refusé par le téléphone : jamais l’écran d’écoute', async () => {
    await openComposerScreen({ isMicrophoneAllowed: false });
    await press(MIC);
    await wait();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(isListening()).toBe(false);
    expect(microphone.isOpen()).toBe(false);
    expect(microphone.recordingsStarted).not.toHaveBeenCalled();
  });
});
