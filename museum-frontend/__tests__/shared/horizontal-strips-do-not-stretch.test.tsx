import '../helpers/test-utils';
import { ScrollView, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { WalkSuggestionChips } from '@/features/chat/ui/WalkSuggestionChips';

const rowGrowth = () =>
  StyleSheet.flatten(screen.UNSAFE_getByType(ScrollView).props.style)?.flexGrow;

describe('M2 · une bande horizontale ne s’étire jamais en hauteur', () => {
  it('M2 · les suggestions de balade gardent la hauteur de leurs puces sous le fil du chat', () => {
    render(<WalkSuggestionChips suggestions={['Salle des Rubens']} onSelect={jest.fn()} />);

    expect(screen.getByText('Salle des Rubens')).toBeTruthy();
    expect(rowGrowth()).toBe(0);
  });
});
