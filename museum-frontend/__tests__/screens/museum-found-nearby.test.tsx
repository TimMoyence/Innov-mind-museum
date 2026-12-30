import '../helpers/test-utils';
import { Linking } from 'react-native';

import { mockServer } from '../helpers/composer-screen.setup';
import {
  makeMuseumEnrichmentView,
  makeSearchEntryLocal,
  makeSearchEntryOsm,
} from '../helpers/factories/museum.factories';
import {
  BORDEAUX,
  inPage,
  inTab,
  mockMuseums,
  moveMap,
  openMuseums,
  press,
  pressMarker,
  search,
  showMap,
} from '../helpers/museums-screen.setup';

const CHAT = 'Démarrer un chat ici';
const NOTHING_MORE = "Plus d'infos indisponibles";

const find = (...museums: unknown[]) => {
  mockMuseums.searchMuseums.mockResolvedValue({ museums, count: museums.length });
};
const says = (text: string): boolean => inPage().queryByText(text) !== null;

const OURS = makeSearchEntryLocal({ id: 12, name: 'CAPC' });
const FROM_THE_MAP = makeSearchEntryOsm({
  name: 'Musée de la Mer',
  address: 'Quai 3',
  museumType: 'art',
});

const openFromTheMap = async (known: Parameters<typeof makeSearchEntryOsm>[0]) => {
  find({ ...FROM_THE_MAP, ...known });
  await openMuseums({ position: BORDEAUX });
  await press(inTab(), 'Musée de la Mer');
};

describe('MUS-4 · un musée de notre base garde son identité', () => {
  it.each([
    [
      'around me',
      async () => {
        await openMuseums({ position: BORDEAUX });
        await press(inTab(), 'CAPC');
      },
    ],
    [
      'by a search',
      async () => {
        await openMuseums();
        await search('CAPC');
        await press(inTab(), 'CAPC');
      },
    ],
    [
      'in the visible area',
      async () => {
        await openMuseums();
        await showMap();
        await moveMap();
        await press(inTab(), 'Résultats pour cette zone');
        await pressMarker('CAPC');
      },
    ],
  ])('loads what is known of a museum found %s', async (_name, findIt) => {
    find(FROM_THE_MAP, OURS);
    mockMuseums.getEnrichment.mockResolvedValue({
      status: 'ready',
      data: makeMuseumEnrichmentView({ admissionFees: { adulte: '8 €' } }),
    });
    await findIt();

    expect(mockMuseums.getEnrichment).toHaveBeenCalledWith(12, 'fr');
    expect(says('Tarifs')).toBe(true);
    await press(inPage(), CHAT);
    expect(mockServer.createSession).toHaveBeenCalledWith(
      expect.objectContaining({ museumId: 12, museumName: 'CAPC' }),
    );
  });

  it('shows what the map knows of a museum', async () => {
    await openFromTheMap({
      imageUrl: 'https://example.org/mer.jpg',
      description: 'Dans une ancienne base sous-marine.',
      website: 'https://www.musee-mer.fr/visite',
      phone: '+33 5 56 00 00 00',
      openingHours: 'Mo-Su 10:00-18:00',
    });

    expect(inPage().getByLabelText('Musée de la Mer').props.source).toEqual({
      uri: 'https://example.org/mer.jpg',
    });
    expect(says('Dans une ancienne base sous-marine.')).toBe(true);
    expect(says('musee-mer.fr')).toBe(true);
    expect(says('+33 5 56 00 00 00')).toBe(true);
    expect(says('Mo-Su 10:00-18:00')).toBe(false);
    expect(says(NOTHING_MORE)).toBe(false);
  });

  it('opens the website and calls the phone the map knows', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await openFromTheMap({
      website: 'https://www.musee-mer.fr/visite',
      phone: '+33 5 56 00 00 00',
    });
    await press(inPage(), 'Site web');
    await press(inPage(), 'Téléphone');

    expect(open.mock.calls).toEqual([
      ['https://www.musee-mer.fr/visite'],
      ['tel:+33 5 56 00 00 00'],
    ]);
    open.mockRestore();
  });

  it('says that nothing more is known of a museum the map only names', async () => {
    await openFromTheMap({ openingHours: 'Mo-Su 10:00-18:00' });

    for (const text of ['Musée de la Mer', 'Art', 'Quai 3', '320 m', CHAT, 'Itinéraire']) {
      expect(says(text)).toBe(true);
    }
    expect(says('Mo-Su 10:00-18:00')).toBe(false);
    expect(says(NOTHING_MORE)).toBe(true);
  });

  it.each(['http://example.org/mer.jpg', 'File:Mer.jpg'])(
    'shows no frame for the photo %s',
    async (imageUrl) => {
      await openFromTheMap({ imageUrl, phone: '+33 5 56 00 00 00' });

      expect(says('+33 5 56 00 00 00')).toBe(true);
      expect(inPage().queryByLabelText('Musée de la Mer')).toBeNull();
    },
  );

  it('offers no website that cannot open', async () => {
    await openFromTheMap({ website: 'www.musee.fr', phone: '+33 5 56 00 00 00' });

    expect(says('+33 5 56 00 00 00')).toBe(true);
    expect(inPage().queryByLabelText('Site web')).toBeNull();
  });

  it('never invents the identity of a museum known by the map only', async () => {
    await openFromTheMap({});
    await press(inPage(), CHAT);

    expect(mockServer.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        museumId: undefined,
        museumName: 'Musée de la Mer',
        coordinates: { lat: 44.8378, lng: -0.5639 },
      }),
    );
    expect(mockMuseums.getEnrichment).not.toHaveBeenCalled();
    expect(mockMuseums.getMuseum).not.toHaveBeenCalled();
  });
});
