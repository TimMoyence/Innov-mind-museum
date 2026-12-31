import '../helpers/test-utils';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { RecommendationChips } from '@/features/chat/ui/RecommendationChips';

const LONG_PISTE =
  'Jean-Baptiste Bory et les ingénieurs des Ponts et Chaussées sous le Premier Empire';

describe('M10 · les cartes Pistes à explorer montrent leur texte', () => {
  it('M10 · le texte d’une carte passe à la ligne et rétrécit au lieu de déborder', () => {
    render(<RecommendationChips recommendations={[LONG_PISTE]} onPress={jest.fn()} />);

    const label = StyleSheet.flatten(screen.getByText(LONG_PISTE).props.style);

    expect(screen.getByText(LONG_PISTE)).toBeTruthy();
    expect(screen.getByText(LONG_PISTE).props.numberOfLines).toBeUndefined();
    expect(label?.flexShrink).toBe(1);
  });
});
