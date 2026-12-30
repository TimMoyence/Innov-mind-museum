import '../helpers/test-utils';
import { Modal, ScrollView, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@/features/paywall/infrastructure/leadsApi', () => ({
  leadsApi: { submitPaywallInterest: jest.fn() },
}));

import {
  goBackOnAndroid,
  isSourceListOpen,
  openSheet,
  otherAnswers,
  type SheetName,
  timesClosed,
  touchOutside,
} from '../helpers/sheets.setup';
import { ConsentBanner } from '@/shared/analytics/ConsentBanner';

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('FEN-3 · fermer une fenêtre', () => {
  it.each<[string, SheetName, number]>([
    ['le quota reste ouvert', 'quota', 0],
    ['la carte hors ligne se ferme', 'offline', 1],
    ['le téléchargement reste ouvert', 'downloading', 0],
    ["l'activation biométrique est remise à plus tard", 'biometric', 1],
  ])('FEN-3 · fond touché : %s', (_name, sheet, closed) => {
    openSheet(sheet);
    touchOutside();
    expect(timesClosed()).toBe(closed);
    expect(otherAnswers()).toBe(0);
  });

  it.each<SheetName>(['quota', 'offline', 'downloading', 'biometric'])(
    'FEN-3 · retour Android : %s se ferme',
    (sheet) => {
      openSheet(sheet);
      goBackOnAndroid();
      expect(timesClosed()).toBe(1);
      expect(otherAnswers()).toBe(0);
    },
  );

  it('FEN-3 · le quota garde le courriel écrit quand le fond est touché, sa croix le ferme', () => {
    openSheet('quota');
    fireEvent.changeText(screen.getByTestId('quota-upsell-email'), 'ada@musaium.test');
    touchOutside();
    expect(screen.getByTestId('quota-upsell-email').props.value).toBe('ada@musaium.test');

    fireEvent.press(screen.getByTestId('quota-upsell-dismiss'));
    expect(timesClosed()).toBe(1);
  });

  it.each([
    ['le fond', touchOutside],
    ['le retour Android', goBackOnAndroid],
    [
      'la croix',
      () => {
        fireEvent.press(screen.getByTestId('source-citation-close'));
      },
    ],
  ])('FEN-3 · %s ferme les sources', (_name, close) => {
    openSheet('sources');
    expect(isSourceListOpen()).toBe(true);
    close();
    expect(isSourceListOpen()).toBe(false);
  });
});

describe('FEN-3 · liste de sources', () => {
  it('FEN-3 · la croix reste en place quand la liste défile', () => {
    openSheet('sources');
    const list = screen.UNSAFE_getByType(Modal).findByType(ScrollView);
    const inList = (testID: string) => list.findAll(({ props }) => props.testID === testID).length;

    expect(list.findAll(({ props }) => props.children === 'Salle 711').length).toBeGreaterThan(0);
    expect([inList('source-citation-title'), inList('source-citation-close')]).toEqual([0, 0]);
  });
});

describe("FEN-3 · bandeau de mesure d'audience", () => {
  it("FEN-3 · il laisse la page libre et n'enregistre rien tant qu'on l'ignore", async () => {
    render(<ConsentBanner />);
    const banner = await screen.findByTestId('analytics-consent-banner');

    expect(screen.UNSAFE_queryByType(Modal)).toBeNull();
    const place = StyleSheet.flatten(banner.props.style as object) as Record<string, unknown>;
    expect(place.position).toBe('absolute');
    expect([place.top, place.height, place.inset]).toEqual([undefined, undefined, undefined]);

    screen.unmount();
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });
});
