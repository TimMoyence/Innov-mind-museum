import { Keyboard } from 'react-native';
import type { KeyboardEvent } from 'react-native';
import { act } from '@testing-library/react-native';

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
