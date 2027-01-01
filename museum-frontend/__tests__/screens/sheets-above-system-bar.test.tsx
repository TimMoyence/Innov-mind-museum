import '../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { AttachmentPickerSheetContent } from '@/features/chat/ui/AttachmentPickerSheetContent';
import { BottomSheetContainer } from '@/features/chat/ui/bottom-sheet-router/BottomSheetContainer';
import { SheetMenu } from '@/features/chat/ui/SheetMenu';

const noop = () => undefined;

const MENU = <SheetMenu close={noop}>{null}</SheetMenu>;
const ATTACHMENTS = (
  <AttachmentPickerSheetContent
    close={noop}
    onTakePicture={noop}
    onPickImage={noop}
    onOpenScanner={noop}
    onCompareImage={noop}
  />
);

const roomBelow = (label: string) => {
  let room = 0;
  let node = screen.getByLabelText(label).parent;
  while (node) {
    if (typeof node.type === 'string') {
      const style = StyleSheet.flatten(node.props.style) as { paddingBottom?: number } | undefined;
      room += style?.paddingBottom ?? 0;
    }
    node = node.parent;
  }
  return room;
};

describe('APP-6 · the sheets of the chat stay above the system bar', () => {
  it.each([
    ['the menu on an Android phone with three buttons', MENU, 'a11y.contextMenu.cancel', 48, 60],
    ['the menu on an iPhone', MENU, 'a11y.contextMenu.cancel', 34, 46],
    ['the menu on a phone with a button', MENU, 'a11y.contextMenu.cancel', 0, 12],
    ['the attachments on Android', ATTACHMENTS, 'chat.attachmentPicker.camera', 48, 72],
    ['the attachments on an iPhone', ATTACHMENTS, 'chat.attachmentPicker.camera', 34, 58],
  ])('leaves room under %s', (_name, content, label, bottom, expected) => {
    jest.requireMock<Record<string, unknown>>('react-native-safe-area-context').useSafeAreaInsets =
      () => ({ top: 0, bottom, left: 0, right: 0 });
    render(
      <BottomSheetContainer
        presentation="sheet"
        enableSwipeDown={false}
        phase="open"
        onBackdropPress={noop}
        onHardwareBack={noop}
      >
        {content}
      </BottomSheetContainer>,
    );

    expect(roomBelow(label)).toBe(expected);
  });
});
