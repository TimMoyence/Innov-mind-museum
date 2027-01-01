import '../helpers/test-utils';
import { StyleSheet } from 'react-native';

import { openComposerScreen } from '../helpers/composer-screen.setup';
import { captureKeyboard } from '../helpers/keyboard';
import { screen } from '../helpers/render-chat-screen';

const KEYBOARD_GAP = 12;

const phoneWithBar = (bottom: number) => {
  jest.requireMock<Record<string, unknown>>('react-native-safe-area-context').useSafeAreaInsets =
    () => ({ top: 0, bottom, left: 0, right: 0 });
};

const spaceUnderComposer = (): number => {
  let space = 0;
  let node = screen.getByTestId('chat-input').parent;
  for (; node; node = node.parent) {
    if (typeof node.type !== 'string') continue;
    const { paddingBottom } = StyleSheet.flatten(node.props.style) ?? {};
    space += typeof paddingBottom === 'number' ? paddingBottom : 0;
  }
  return space;
};

describe('APP-3 · the question bar stays above the system bar of the phone', () => {
  it.each([
    ['an iPhone', 34, 34],
    ['an Android phone', 24, 24],
    ['a phone with a button', 0, KEYBOARD_GAP],
  ])('leaves the room of the bar on %s', async (_name, bar, expected) => {
    phoneWithBar(bar);
    await openComposerScreen();

    expect(spaceUnderComposer()).toBe(expected);
  });

  it('stays close to the keyboard', async () => {
    phoneWithBar(34);
    const emitKeyboard = captureKeyboard();
    await openComposerScreen();
    await emitKeyboard('keyboardWillShow');

    expect(spaceUnderComposer()).toBe(KEYBOARD_GAP);
  });
});
