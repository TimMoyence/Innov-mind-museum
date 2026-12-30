import { StyleSheet } from 'react-native';
import type { ViewStyle } from 'react-native';
import { screen } from '@testing-library/react-native';

export const quotaBackdrop = () => {
  let node = screen.getByTestId('quota-upsell-modal').parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style as ViewStyle | undefined);
    if (typeof node.type === 'string' && style?.backgroundColor === 'rgba(0, 0, 0, 0.4)') return node;
    node = node.parent;
  }
  throw new Error('fond de la fenêtre introuvable');
};

export const quotaBackdropStyle = () =>
  StyleSheet.flatten(quotaBackdrop().props.style as ViewStyle);
