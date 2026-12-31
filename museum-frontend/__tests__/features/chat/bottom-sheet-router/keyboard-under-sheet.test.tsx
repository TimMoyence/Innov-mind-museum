import React from 'react';
import { Keyboard } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import '../../../helpers/test-utils';

import { RouterTestHost, type RouterHandle } from './test-harness';

const noop = () => undefined;

describe('a panel opened while the keyboard is up', () => {
  it.each([
    ['attachment-picker', { onTakePicture: noop, onPickImage: noop, onOpenScanner: noop }],
    ['context-menu', { feedback: null, onFeedback: noop, onReport: noop }],
  ] as const)('closes the keyboard once: %s', async (route, params) => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(noop);
    const handle = React.createRef<RouterHandle>();
    render(<RouterTestHost ref={handle} />);
    expect(dismiss).not.toHaveBeenCalled();
    await act(async () => {
      handle.current?.open(route, params);
      await Promise.resolve();
    });
    screen.rerender(<RouterTestHost ref={handle} />);
    expect(dismiss).toHaveBeenCalledTimes(1);
    dismiss.mockRestore();
  });
});
