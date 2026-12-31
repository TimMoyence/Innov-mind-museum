import '../../../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';

import { makeEnrichedImage } from '../../../helpers/factories';

import { ImageFullscreenModal } from '@/features/chat/ui/ImageFullscreenModal';
import { space } from '@/shared/ui/tokens';

const STATUS_BAR_HEIGHT = 44;

const safeArea = jest.requireMock<{ useSafeAreaInsets: () => unknown }>(
  'react-native-safe-area-context',
);

const closeButtonTop = (element: { props: { style?: unknown } }): unknown =>
  (StyleSheet.flatten(element.props.style as never) as { top?: unknown }).top;

describe('the fullscreen image keeps its close button below the status bar', () => {
  beforeEach(() => {
    jest
      .spyOn(safeArea, 'useSafeAreaInsets')
      .mockReturnValue({ top: STATUS_BAR_HEIGHT, bottom: 0, left: 0, right: 0 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('image gallery', () => {
    const view = render(
      <ImageFullscreenModal
        images={[makeEnrichedImage({ url: 'https://example.test/b.jpg', caption: 'B' })]}
        initialIndex={0}
        visible
        onClose={jest.fn()}
      />,
    );

    expect(closeButtonTop(view.getByTestId('image-fullscreen-modal-close'))).toBe(
      STATUS_BAR_HEIGHT + space['4'],
    );
  });
});
