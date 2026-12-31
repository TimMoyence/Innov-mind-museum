import '../../helpers/museums-screen.setup';
import { setNetwork } from '../../helpers/composer-screen.setup';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import * as brandingHook from '@/features/museum/application/useMuseumBranding';
import { MuseumMapView } from '@/features/museum/ui/MuseumMapView';
import { offlinePackManager } from '@/features/museum/infrastructure/offlinePackManager';
import { darkTheme } from '@/shared/ui/themes';
import MuseumDetailScreen from '@/app/(stack)/museum-detail';
import { renderWithQueryClient } from '../../helpers/data/renderWithQueryClient';

const LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const DARK = 'https://tiles.openfreemap.org/styles/dark';

const themeContext = jest.requireMock<{ useTheme: () => object }>('@/shared/ui/ThemeContext');

describe('CAR-4 · lisible en sombre', () => {
  beforeEach(() => {
    jest.spyOn(themeContext, 'useTheme').mockReturnValue({ theme: darkTheme, isDark: true });
  });
  afterEach(() => jest.restoreAllMocks());

  it('CAR-4 · le nombre de musées d’un groupe', async () => {
    const maplibre = jest.requireMock<{ Layer: (props: object) => null }>(
      '@maplibre/maplibre-react-native',
    );
    const layer = jest.spyOn(maplibre, 'Layer');
    render(<MuseumMapView museums={[]} userLatitude={48.86} userLongitude={2.33} />);
    await screen.findByTestId('map');
    const layers = layer.mock.calls.map(([props]) => props);

    expect(layers).toContainEqual(
      expect.objectContaining({
        type: 'symbol',
        paint: { 'text-color': darkTheme.primaryContrast },
      }),
    );
  });

  it('CAR-4 · le type d’un musée à sa propre charte', () => {
    const router = jest.requireMock<Record<string, unknown>>('expo-router');
    router.useLocalSearchParams = () => ({ id: '1', name: 'Louvre', museumType: 'general' });
    jest.spyOn(brandingHook, 'useMuseumBranding').mockReturnValue({
      branding: { primaryColor: '#6B46C1' },
      status: 'ready',
    });
    renderWithQueryClient(<MuseumDetailScreen />);
    const label = screen.getByText('museumDirectory.category.general');

    expect(StyleSheet.flatten(label.props.style as object)).toMatchObject({
      color: darkTheme.primary,
    });
  });
});

describe('CAR-1 · le fond de carte', () => {
  it.each([
    [false, LIGHT],
    [true, DARK],
  ])('CAR-1 · thème sombre %s', async (isDark, style) => {
    jest.spyOn(themeContext, 'useTheme').mockReturnValue({ ...themeContext.useTheme(), isDark });
    render(<MuseumMapView museums={[]} userLatitude={48.86} userLongitude={2.33} />);

    expect((await screen.findByTestId('map')).props.mapStyle).toBe(style);
  });

  it('CAR-1 · en sombre hors ligne, le fond clair téléchargé remplace le style injoignable', async () => {
    jest
      .spyOn(themeContext, 'useTheme')
      .mockReturnValue({ ...themeContext.useTheme(), isDark: true });
    render(<MuseumMapView museums={[]} userLatitude={48.86} userLongitude={2.33} />);
    fireEvent(await screen.findByTestId('map'), 'didFailLoadingMap');

    expect(screen.getByTestId('map').props.mapStyle).toBe(LIGHT);
    expect(screen.queryByText('museumDirectory.map_error')).toBeNull();

    fireEvent(screen.getByTestId('map'), 'didFailLoadingMap');
    expect(screen.getByText('museumDirectory.map_error')).toBeTruthy();
  });

  it('CAR-1 · le fond sombre revient avec le réseau', async () => {
    jest
      .spyOn(themeContext, 'useTheme')
      .mockReturnValue({ ...themeContext.useTheme(), isDark: true });
    setNetwork(false);
    render(<MuseumMapView museums={[]} userLatitude={48.86} userLongitude={2.33} />);
    fireEvent(await screen.findByTestId('map'), 'didFailLoadingMap');
    expect(screen.getByTestId('map').props.mapStyle).toBe(LIGHT);

    setNetwork(true);
    screen.rerender(<MuseumMapView museums={[]} userLatitude={48.86} userLongitude={2.33} />);
    expect(screen.getByTestId('map').props.mapStyle).toBe(DARK);
  });

  it('CAR-5 · la carte affichée met à jour les villes téléchargées', async () => {
    const refresh = jest.spyOn(offlinePackManager, 'refreshPacks').mockResolvedValue();
    render(<MuseumMapView museums={[]} userLatitude={48.86} userLongitude={2.33} />);
    fireEvent(await screen.findByTestId('map'), 'didFinishLoadingMap');

    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
