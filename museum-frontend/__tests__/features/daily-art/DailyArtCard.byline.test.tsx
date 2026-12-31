import '../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Image } from 'expo-image';

import { makeDailyArtwork } from '../../helpers/factories';
import { speakAppLanguage } from '../../helpers/real-i18n';

import { DailyArtCard } from '@/features/daily-art/ui/DailyArtCard';

const renderCard = (artwork = makeDailyArtwork({ artist: '葛飾北斎' })) => {
  const onDismiss = jest.fn();
  render(<DailyArtCard artwork={artwork} onDismiss={onDismiss} />);
  return onDismiss;
};

describe('Œuvre du jour — la ligne d’auteur suit l’ordre de la langue', () => {
  it('AUDIT-2026-11-09 · en japonais : « 葛飾北斎作 (1831) »', () => {
    speakAppLanguage('ja');
    renderCard();

    expect(screen.getByText('葛飾北斎作 (1831)')).toBeTruthy();
  });

  it('AUDIT-2026-11-09 · en français : « par 葛飾北斎 (1831) »', () => {
    speakAppLanguage('fr');
    renderCard();

    expect(screen.getByText('par 葛飾北斎 (1831)')).toBeTruthy();
  });
});

describe('Œuvre du jour — ce que montre la carte', () => {
  it('shows the museum and the fun fact, and leaves out what is missing', () => {
    renderCard(makeDailyArtwork({ museum: 'MoMA', funFact: 'Peinte de mémoire.' }));
    expect(screen.getByText('MoMA')).toBeTruthy();
    expect(screen.getByText('Peinte de mémoire.')).toBeTruthy();

    screen.unmount();
    renderCard(makeDailyArtwork({ museum: '', funFact: '' }));
    expect(screen.queryByText('MoMA')).toBeNull();
    expect(screen.queryByText('Peinte de mémoire.')).toBeNull();
  });

  it('leaves no hole for a picture that does not load', () => {
    renderCard(makeDailyArtwork({ imageUrl: 'https://example.com/a.jpg' }));
    fireEvent(screen.UNSAFE_getByType(Image), 'error');

    expect(screen.UNSAFE_queryByType(Image)).toBeNull();
  });

  it('is dismissed from its button', () => {
    const onDismiss = renderCard();
    fireEvent.press(screen.getByLabelText('dailyArt.skip'));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
