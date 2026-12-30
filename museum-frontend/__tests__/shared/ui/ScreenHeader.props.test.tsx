import '../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KeyboardAvoidingView, StyleSheet, Text } from 'react-native';

import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';

describe('ScreenHeader', () => {
  it('shows the subtitle, the action and its own way back', () => {
    const onBack = jest.fn();
    render(
      <ScreenHeader
        title="Bordeaux"
        subtitle="Assistant IA"
        backLabel="Fermer"
        onBack={onBack}
        action={<Text>Menu</Text>}
      />,
    );

    expect(screen.getByText('Assistant IA')).toBeTruthy();
    expect(screen.getByText('Menu')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Fermer'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('ignores the way back while it is disabled', () => {
    const onBack = jest.fn();
    render(<ScreenHeader title="Bordeaux" onBack={onBack} isBackDisabled />);

    fireEvent.press(screen.getByLabelText('common.back'));
    expect(onBack).not.toHaveBeenCalled();
  });

  it('keeps a space between the blocks of a tab', () => {
    render(
      <LiquidScreen title="Carnet" isTab>
        <Text>Recherche</Text>
        <Text>Liste</Text>
      </LiquidScreen>,
    );

    const { style } = screen.UNSAFE_getByType(KeyboardAvoidingView).props;
    expect(StyleSheet.flatten(style)).toMatchObject({ flex: 1, gap: 8 });
  });

  it('titles a tab without a way back', () => {
    render(<ScreenHeader title="Carnet" isTab />);

    expect(screen.getByRole('header', { name: 'Carnet' })).toBeTruthy();
    expect(screen.queryByLabelText('common.back')).toBeNull();
  });
});
