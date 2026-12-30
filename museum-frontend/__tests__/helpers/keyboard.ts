import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import type { KeyboardEvent, ViewStyle } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';

type KeyboardListener = (event: KeyboardEvent) => void;

const SCREEN_WIDTH = 375;

const frame = (screenY: number, height: number) => ({
  screenX: 0,
  screenY,
  width: SCREEN_WIDTH,
  height,
});

const makeKeyboardEvent = (screenY: number, height: number): KeyboardEvent => ({
  duration: 0,
  easing: 'keyboard',
  startCoordinates: frame(screenY + height, height),
  endCoordinates: frame(screenY, height),
  isEventFromThisApp: true,
});

export const captureKeyboard = () => {
  const listeners = new Map<string, KeyboardListener[]>();

  jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
    listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    return { remove: jest.fn() } as unknown as ReturnType<typeof Keyboard.addListener>;
  });

  return async (event: string, screenY = 0, height = 0) => {
    await act(async () => {
      for (const listener of listeners.get(event) ?? []) {
        listener(makeKeyboardEvent(screenY, height));
      }
      await Promise.resolve();
    });
  };
};

const keyboardPage = () => {
  const [page] = screen.UNSAFE_getAllByType(KeyboardAvoidingView);
  const [host] = page?.findAll(({ type }) => typeof type === 'string') ?? [];
  if (!host) throw new Error('aucune page ne suit le clavier');
  return host;
};

const roomUnderPage = () =>
  StyleSheet.flatten(keyboardPage().props.style as ViewStyle).paddingBottom;

export const androidKeyboardRooms = async (openScreen: () => Promise<unknown>) => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const emitKeyboard = captureKeyboard();
  await openScreen();
  const layout = (height: number) => {
    fireEvent(keyboardPage(), 'layout', {
      persist: jest.fn(),
      nativeEvent: { layout: { x: 0, y: 32, width: 360, height } },
    });
  };

  layout(760);
  await emitKeyboard('keyboardDidShow', 500, 300);
  const covered = roomUnderPage();
  await emitKeyboard('keyboardDidHide', 728, 0);
  const closed = roomUnderPage();
  layout(460);
  await emitKeyboard('keyboardDidShow', 500, 300);
  return { covered, closed, alreadyResized: roomUnderPage() };
};
