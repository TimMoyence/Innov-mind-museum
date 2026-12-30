import '@/__tests__/helpers/test-utils';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { makeCompareMatch } from '@/__tests__/helpers/factories';
import { AnswerImage } from '@/features/chat/ui/AnswerImage';
import { ArtworkCard } from '@/features/chat/ui/ArtworkCard';
import { ImageSection } from '@/features/chat/ui/bubbleSections/ImageSection';
import { ChatInput } from '@/features/chat/ui/ChatInput';
import { ImageCompareCard } from '@/features/chat/ui/ImageCompareCard';

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return {
    Image: (props: Record<string, unknown>) => <View {...props} testID="photo" />,
  };
});

const PORTRAIT = 'https://upload.wikimedia.org/portrait.jpg';

const styleOfInput = () => StyleSheet.flatten(screen.getByTestId('chat-input').props.style);

describe('CHAT-RENDU · le chat ne coupe ni les visages, ni la fiche, ni la saisie', () => {
  it.each([
    [
      "l'image d'une réponse",
      <AnswerImage
        key="reponse"
        image={{
          url: PORTRAIT,
          thumbnailUrl: PORTRAIT,
          caption: 'Mona Lisa',
          source: 'wikidata',
          score: 1,
        }}
        onPress={jest.fn()}
      />,
    ],
    [
      'une œuvre similaire',
      <ImageCompareCard key="similaire" match={makeCompareMatch()} onPress={jest.fn()} />,
    ],
    [
      'la photo du visiteur',
      <ImageSection
        key="visiteur"
        messageId="m1"
        url="file:///photo.jpg"
        expiresAt="2099-01-01T00:00:00.000Z"
        onImageError={jest.fn()}
      />,
    ],
  ])('%s est cadrée par le haut', (_name, image) => {
    render(image);

    expect(screen.getByTestId('photo', { includeHiddenElements: true }).props).toMatchObject({
      contentFit: 'cover',
      contentPosition: 'top',
    });
  });

  it("la fiche d'une œuvre prend la largeur de son texte", () => {
    render(<ArtworkCard title="Mona Lisa" />);

    const content = StyleSheet.flatten(screen.getByText('Mona Lisa').parent?.parent?.props.style);

    expect(content).toEqual({ flexShrink: 1 });
  });

  it("la saisie vide revient à une ligne, à la taille de texte de l'appareil", () => {
    const { fontScale } = Dimensions.get('window');
    render(<ChatInput value="" onChangeText={jest.fn()} />);

    expect(styleOfInput().height).toBe(44 * Math.max(1, fontScale));
  });

  it('la saisie remplie suit la hauteur de son texte', () => {
    render(<ChatInput value="Une question sur deux lignes" onChangeText={jest.fn()} />);

    expect(styleOfInput().height).toBeUndefined();
  });
});
