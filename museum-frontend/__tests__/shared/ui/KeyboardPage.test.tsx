import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, StyleSheet, Text, type ViewStyle } from 'react-native';

import '../../helpers/test-utils';
import { captureKeyboard } from '../../helpers/keyboard';

import { KeyboardPage } from '@/shared/ui/KeyboardPage';

const openPage = () => {
  const emitKeyboard = captureKeyboard();
  render(
    <KeyboardPage style={{ backgroundColor: 'red' }}>
      <Text>saisie</Text>
    </KeyboardPage>,
  );
  const page = () => {
    const host = screen.root;
    return { host, style: StyleSheet.flatten(host.props.style as ViewStyle) };
  };
  const layout = (height: number) => {
    fireEvent(page().host, 'layout', {
      persist: jest.fn(),
      nativeEvent: { layout: { x: 0, y: 32, width: 360, height } },
    });
  };
  return { emitKeyboard, layout, style: () => page().style };
};

describe('APP-ONGLETS-3 · KeyboardPage', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('fills its parent and keeps the given style', () => {
    expect(openPage().style()).toMatchObject({ flex: 1, backgroundColor: 'red' });
  });

  it('follows the page that grows when the tab bar leaves', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { emitKeyboard, layout, style } = openPage();
    layout(663);
    await emitKeyboard('keyboardDidShow', 500, 300);
    expect(style().paddingBottom).toBe(195);

    layout(760);
    expect(await screen.findByText('saisie')).toBeTruthy();
    expect(style().paddingBottom).toBe(292);
  });

  it('makes room on iOS as soon as the keyboard starts to open', async () => {
    const { emitKeyboard, layout, style } = openPage();
    layout(760);
    await emitKeyboard('keyboardWillShow', 500, 300);
    expect(style().paddingBottom).toBe(292);

    await emitKeyboard('keyboardWillHide', 800, 0);
    expect(style().paddingBottom).toBe(0);
  });
});
