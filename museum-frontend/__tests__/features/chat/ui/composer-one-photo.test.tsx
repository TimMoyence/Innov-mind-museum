import '../../../helpers/test-utils';
import {
  ATTACH,
  SEND,
  isEnabled,
  openComposerScreen,
  phone,
  press,
  type,
  wait,
} from '../../../helpers/composer-screen.setup';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

const GALLERY = 'attachment-picker-gallery';
const optimization = jest.requireMock<{ optimizeImageAdaptive: () => Promise<unknown> }>(
  '@/features/chat/application/imageUploadOptimization',
);

describe('PHOTO-UNIQUE', () => {
  it('PHOTO-UNIQUE · pendant qu’une photo se prépare, aucune autre ne s’ouvre', async () => {
    let finish: (prepared: { uploadUri: string }) => void = () => undefined;
    jest.spyOn(optimization, 'optimizeImageAdaptive').mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await openComposerScreen();
    await press(ATTACH);
    await press(GALLERY);
    await wait();
    type('Qui a peint ceci ?');

    expect(isEnabled(ATTACH)).toBe(false);
    await press(ATTACH);
    expect(screen.queryByTestId(GALLERY)).toBeNull();
    fireEvent.press(screen.getByText('Photographier'));
    await wait();
    expect(phone.openCamera).not.toHaveBeenCalled();
    expect(isEnabled(SEND)).toBe(false);

    finish({ uploadUri: 'file:///joconde.webp' });
    await wait();
    expect(screen.getByTestId('composer-photo').props.source).toEqual({
      uri: 'file:///joconde.webp',
    });
    expect([ATTACH, SEND].map(isEnabled)).toEqual([true, true]);
  });
});
