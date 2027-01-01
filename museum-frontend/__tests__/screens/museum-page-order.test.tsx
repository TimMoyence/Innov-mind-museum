import '../helpers/test-utils';
import { Linking, Platform } from 'react-native';
import { onlineManager } from '@tanstack/react-query';

import { wait } from '../helpers/composer-screen.setup';
import { fireEvent } from '../helpers/render-chat-screen';
import { makeAppError } from '../helpers/factories';
import { makeMuseumEnrichmentView } from '../helpers/factories/museum.factories';
import {
  inPage,
  inTab,
  mockMuseums,
  openMuseums,
  press,
  retryLoading,
  shownInPage,
} from '../helpers/museums-screen.setup';

const CHAT = 'Démarrer un chat ici';
const DIRECTIONS = 'Itinéraire';
const NOTHING_MORE = "Plus d'infos indisponibles";
const FAILED = 'Impossible de charger les informations';
const SOON = 'Informations bientôt disponibles';
const PHOTO = 'https://upload.wikimedia.org/louvre.jpg';

const LOUVRE = {
  id: '12',
  name: 'Louvre',
  address: 'Rue de Rivoli',
  latitude: '48.86',
  longitude: '2.34',
  distanceMeters: '1200',
  museumType: 'art',
};
const WITHOUT_PLACE = { id: '12', name: 'Louvre' };

const answer = (known: Parameters<typeof makeMuseumEnrichmentView>[0] = {}) => {
  mockMuseums.getEnrichment.mockResolvedValue({
    status: 'ready',
    data: makeMuseumEnrichmentView(known),
  });
};

const says = (text: string): boolean => inPage().queryByText(text) !== null;

describe("MUS-2 · la page d'un musée, dans l'ordre", () => {
  it('shows the actions, the photo, the place, then what is known', async () => {
    answer({
      imageUrl: PHOTO,
      openingHours: {
        raw: 'Mo-Su 09:00-18:00',
        status: 'open',
        statusReason: 'currently_open',
        closesAtLocal: '18:00',
        opensAtLocal: null,
        weekly: [
          {
            day: 'mon',
            opens: '09:00',
            closes: '18:00',
            ranges: [{ opens: '09:00', closes: '18:00' }],
          },
        ],
      },
      admissionFees: { adulte: '22 €' },
      currentExhibitions: { actuelle: 'Cimabue' },
    });
    await openMuseums({ page: LOUVRE });

    expect(shownInPage().filter((text) => text.includes('09:00')).length).toBe(1);
    const expected = [
      CHAT,
      DIRECTIONS,
      PHOTO,
      'Art',
      'Rue de Rivoli',
      '1.2 km',
      'Horaires',
      'Tarifs',
      'Expositions en cours',
    ];
    expect(shownInPage().filter((text) => expected.includes(text))).toEqual(expected);
  });

  it.each([
    ['ios', 'https://maps.apple.com/?daddr=48.86,2.34'],
    ['android', 'https://www.google.com/maps/dir/?api=1&destination=48.86,2.34'],
  ] as const)('opens the way to the museum on %s', async (os, address) => {
    jest.replaceProperty(Platform, 'OS', os);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await openMuseums({ page: LOUVRE });
    await press(inPage(), DIRECTIONS);

    expect(open).toHaveBeenCalledWith(address);
    jest.restoreAllMocks();
  });

  it.each([
    ['admission fees', { admissionFees: { adulte: '22 €' } }, 'Tarifs'],
    ['collections', { collections: { phare: 'La Joconde' } }, 'Collections'],
    ['exhibitions', { currentExhibitions: { actuelle: 'Cimabue' } }, 'Expositions en cours'],
    ['accessibility', { accessibility: { ascenseur: 'oui' } }, 'Accessibilité'],
  ])('shows %s alone without saying that nothing is known', async (_name, known, title) => {
    answer(known);
    await openMuseums({ page: LOUVRE });

    expect(says(title)).toBe(true);
    expect(says(NOTHING_MORE)).toBe(false);
    expect(says(SOON)).toBe(false);
  });

  it('shows the description alone without saying that nothing is known', async () => {
    answer();
    await openMuseums({ page: { ...LOUVRE, description: 'Un ancien palais royal.' } });

    expect(says('Un ancien palais royal.')).toBe(true);
    expect(says(NOTHING_MORE)).toBe(false);
  });

  it('says once that nothing more is known', async () => {
    answer();
    await openMuseums({ page: LOUVRE });

    expect(says(NOTHING_MORE)).toBe(true);
    expect(says(SOON)).toBe(false);
  });

  it('stops waiting after thirty seconds', async () => {
    const pending = { status: 'pending', jobId: 'job-1' };
    mockMuseums.getEnrichment.mockResolvedValue(pending);
    mockMuseums.getEnrichmentStatus.mockResolvedValue(pending);
    await openMuseums({ page: LOUVRE });
    expect(inPage().getByTestId('museum-detail-skeleton')).toBeTruthy();
    expect(says(NOTHING_MORE)).toBe(false);
    await wait(35_000);

    expect(inPage().queryByTestId('museum-detail-skeleton')).toBeNull();
    expect(says(NOTHING_MORE)).toBe(true);
  });

  it('says that the loading failed, keeps the actions and tries again', async () => {
    mockMuseums.getEnrichment.mockRejectedValue(makeAppError({ kind: 'Network' }));
    await openMuseums({ page: LOUVRE });
    await wait(5_000);

    expect(says(FAILED)).toBe(true);
    expect(says(NOTHING_MORE)).toBe(false);
    expect(says(SOON)).toBe(false);
    expect(says(CHAT)).toBe(true);
    expect(says(DIRECTIONS)).toBe(true);

    answer({ admissionFees: { adulte: '22 €' } });
    await retryLoading(inPage());

    expect(says('Tarifs')).toBe(true);
    expect(says(FAILED)).toBe(false);
  });

  it('says that the loading failed without any network', async () => {
    mockMuseums.getEnrichment.mockRejectedValue(makeAppError({ kind: 'Network' }));
    onlineManager.setOnline(false);
    await openMuseums({ page: { ...LOUVRE, description: 'Un ancien palais royal.' } });
    await wait(5_000);
    const said = [FAILED, 'Un ancien palais royal.', NOTHING_MORE].map(says);
    onlineManager.setOnline(true);

    expect(said).toEqual([true, true, false]);
  });

  it('asks again on the next visit when nothing came in time', async () => {
    const pending = { status: 'pending', jobId: 'job-1' };
    mockMuseums.getEnrichment.mockResolvedValue(pending);
    mockMuseums.getEnrichmentStatus.mockResolvedValue(pending);
    await openMuseums();
    await press(inTab(), 'Louvre');
    await wait(35_000);
    await press(inPage(), 'Retour');

    answer({ admissionFees: { adulte: '22 €' } });
    await press(inTab(), 'Louvre');
    expect(says('Tarifs')).toBe(true);
  });

  it('leaves no empty frame for a photo that does not load', async () => {
    answer({ imageUrl: PHOTO });
    await openMuseums({ page: LOUVRE });
    fireEvent(inPage().getByLabelText('Louvre'), 'error', {});

    expect(shownInPage()).not.toContain(PHOTO);
  });

  it('opens from an artwork of the chat with a name only', async () => {
    await openMuseums({ page: { name: 'Louvre', artworkId: 'Q12418' } });

    expect(says('Louvre')).toBe(true);
    expect(says(CHAT)).toBe(true);
    expect(says(NOTHING_MORE)).toBe(true);
    expect(says(DIRECTIONS)).toBe(false);
  });

  it('keeps the title, the way back and the chat without any museum', async () => {
    await openMuseums({ page: {} });

    expect(says('Détails du musée')).toBe(true);
    expect(inPage().getByLabelText('Retour')).toBeTruthy();
    expect(says(CHAT)).toBe(true);
  });

  it.each([
    ['absent', WITHOUT_PLACE],
    ['empty', { ...WITHOUT_PLACE, latitude: '', longitude: '' }],
    ['null', { ...WITHOUT_PLACE, latitude: 'null', longitude: 'null' }],
  ])('offers no way to a museum whose place is %s', async (_name, page) => {
    answer({ admissionFees: { adulte: '22 €' } });
    await openMuseums({ page });

    expect(says('Tarifs')).toBe(true);
    expect(says(DIRECTIONS)).toBe(false);
  });
});
