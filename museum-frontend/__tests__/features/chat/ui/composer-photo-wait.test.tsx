import '../../../helpers/test-utils';
import {
  ATTACH,
  MIC,
  SEND,
  isEnabled,
  mockServer,
  openComposerScreen,
  phone,
  press,
  type,
  wait,
} from '../../../helpers/composer-screen.setup';
import { screen } from '../../../helpers/render-chat-screen';

const QUESTION = 'Que peux-tu me dire de cette œuvre ?';

const openSlowGallery = async () => {
  let choose: (assets: { uri: string }[] | null) => void = () => undefined;
  phone.openGallery.mockReturnValue(
    new Promise((resolve) => {
      choose = (assets) => {
        resolve({ canceled: assets === null, assets });
      };
    }),
  );
  await press(ATTACH);
  await press('attachment-picker-gallery');
  return async (assets: { uri: string }[] | null) => {
    choose(assets);
    await wait();
  };
};

describe('PHOTO-ATTENDUE', () => {
  it('PHOTO-ATTENDUE · la question attend sa photo et part avec elle', async () => {
    await openComposerScreen();
    const choose = await openSlowGallery();
    expect(screen.getByTestId('composer-photo-pending')).toBeTruthy();
    expect(isEnabled(MIC)).toBe(false);

    type(QUESTION);
    expect(isEnabled(SEND)).toBe(false);
    await press(SEND);
    expect(mockServer.sendLive).not.toHaveBeenCalled();

    await choose([{ uri: 'file:///joconde.jpg' }]);
    expect(screen.queryByTestId('composer-photo-pending')).toBeNull();
    expect(isEnabled(SEND)).toBe(true);
    await press(SEND);
    expect(mockServer.sendLive).toHaveBeenCalledTimes(1);
    expect(mockServer.sendLive).toHaveBeenCalledWith(
      expect.objectContaining({ text: QUESTION, imageUri: 'file:///joconde.jpg' }),
    );
  });

  it('PHOTO-ATTENDUE · galerie fermée sans choix, la question repart seule', async () => {
    await openComposerScreen();
    const choose = await openSlowGallery();
    await choose(null);

    expect(screen.queryByTestId('composer-photo-pending')).toBeNull();
    type(QUESTION);
    expect(isEnabled(SEND)).toBe(true);
  });
});
