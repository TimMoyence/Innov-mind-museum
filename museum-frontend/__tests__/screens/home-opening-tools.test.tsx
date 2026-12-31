import '../helpers/test-utils';

import { Alert } from 'react-native';

import {
  ATTACH,
  MIC,
  microphone,
  mockServer,
  phone,
  VOICE_CANCEL,
} from '../helpers/composer-screen.setup';
import {
  inChat,
  inHome,
  isChatOpen,
  openHome,
  pressIn,
  sentTexts,
  touchIn,
} from '../helpers/home-screen.setup';
import { makeAppError } from '../helpers/factories';
import { screen } from '../helpers/render-chat-screen';

const ACCEPT = 'Accepter tout';
const GALLERY = 'attachment-picker-gallery';
const takePhoto = () => touchIn(inHome(), 'Photographier');
const isPickerOpen = (): boolean => inChat().queryByTestId(GALLERY) !== null;

describe("APP-ACCUEIL-3 · photo, voix et pièce jointe s'ouvrent dans la conversation", () => {
  it('opens the camera once in the conversation', async () => {
    const app = await openHome();
    phone.openCamera.mockResolvedValue({ canceled: true, assets: null });
    await takePhoto();

    expect(isChatOpen()).toBe(true);
    expect(phone.openCamera).toHaveBeenCalledTimes(1);
    await app.follow('/(stack)/privacy');
    await app.goBack();
    expect(phone.openCamera).toHaveBeenCalledTimes(1);
  });

  it('starts listening in the conversation', async () => {
    await openHome();
    await pressIn(inHome(), MIC);

    expect(microphone.recordingsStarted).toHaveBeenCalledTimes(1);
    await pressIn(screen, VOICE_CANCEL);
    expect(microphone.recordingsStarted).toHaveBeenCalledTimes(1);
  });

  it('opens the attachment choice in the conversation', async () => {
    await openHome();
    await pressIn(inHome(), ATTACH);

    expect(isPickerOpen()).toBe(true);
  });

  it('opens the attachment choice only after the agreement', async () => {
    await openHome({ consent: 'never' });
    await pressIn(inHome(), ATTACH);
    expect(inChat().getByText(ACCEPT)).toBeTruthy();
    expect(isPickerOpen()).toBe(false);

    await touchIn(inChat(), ACCEPT);
    expect(isPickerOpen()).toBe(true);
  });

  it('opens the camera only after the agreement', async () => {
    await openHome({ consent: 'never' });
    await takePhoto();
    expect(phone.openCamera).not.toHaveBeenCalled();

    await touchIn(inChat(), ACCEPT);
    expect(phone.openCamera).toHaveBeenCalledTimes(1);
    expect(sentTexts()).toEqual([]);
  });

  it('says why the camera stays closed and keeps the conversation usable', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await openHome();
    phone.cameraAccess = 'denied';
    await takePhoto();

    expect(alert.mock.calls[0]?.[2]?.map(({ text }) => text)).toContain('Réglages');
    expect(phone.openCamera).not.toHaveBeenCalled();
    expect(inChat().getByTestId(ATTACH).props.accessibilityState.disabled).toBe(false);
    alert.mockRestore();
  });

  it('opens no tool when the conversation cannot open', async () => {
    await openHome();
    mockServer.createSession.mockRejectedValue(makeAppError({ kind: 'Network' }));
    await takePhoto();

    expect(isChatOpen()).toBe(false);
    expect(phone.openCamera).not.toHaveBeenCalled();
    expect(inHome().getByText(/connexion|réseau|joindre/i)).toBeTruthy();
  });
});
