import { fireEvent, screen } from '../helpers/render-chat-screen';
import { makeSearchEntryLocal, makeSearchEntryOsm } from '../helpers/factories/museum.factories';
import {
  BORDEAUX,
  inTab,
  listedMuseums,
  mockMuseums,
  moveMap,
  openMuseums,
  press,
  search,
  searchedText,
  showMap,
} from '../helpers/museums-screen.setup';

const NEARBY = makeSearchEntryLocal({ id: 12, name: 'CAPC', distance: 4_000 });
const IN_THE_AREA = makeSearchEntryOsm({ name: 'Versailles' });
const ORSAY = makeSearchEntryLocal({ id: 13, name: 'Orsay' });

const lastSearch = () => mockMuseums.searchMuseums.mock.lastCall?.[0] as unknown;

beforeEach(() => {
  mockMuseums.searchMuseums.mockImplementation(({ q, bbox }: { q?: string; bbox?: unknown }) => {
    const museums = [bbox ? IN_THE_AREA : q ? ORSAY : NEARBY];
    return Promise.resolve({ museums, count: museums.length });
  });
});

const showTheArea = async () => {
  await openMuseums({ position: BORDEAUX });
  await showMap();
  await moveMap();
  await press(inTab(), 'Résultats pour cette zone');
  await press(inTab(), 'Vue liste');
};

describe("MUS-5 · l'onglet Musées trouve ce que trouvait le sélecteur", () => {
  it('looks five kilometres around', async () => {
    await openMuseums({ position: BORDEAUX });

    expect(lastSearch()).toEqual({ lat: 44.84, lng: -0.57, radius: 5_000 });
    expect(listedMuseums()).toEqual(['CAPC']);
  });

  it('ignores the spaces around the words', async () => {
    await openMuseums({ position: BORDEAUX });
    await search(' Orsay ');

    expect(lastSearch()).toEqual({ q: 'Orsay', lat: 44.84, lng: -0.57, radius: 5_000 });
    expect(listedMuseums()).toEqual(['Orsay']);
  });

  it('replaces the area by the words searched', async () => {
    await showTheArea();
    expect(listedMuseums()).toEqual(['Versailles']);
    await search('Orsay');

    expect(lastSearch()).toEqual({ q: 'Orsay', lat: 44.84, lng: -0.57, radius: 5_000 });
    expect(listedMuseums()).toEqual(['Orsay']);
  });

  it('replaces the words by the area searched', async () => {
    await openMuseums({ position: BORDEAUX });
    await search('Orsay');
    await showMap();
    await moveMap();
    await press(inTab(), 'Résultats pour cette zone');
    await press(inTab(), 'Vue liste');

    expect(lastSearch()).toEqual({ bbox: [2, 48, 3, 49] });
    expect(listedMuseums()).toEqual(['Versailles']);
    expect(searchedText()).toBe('');
  });

  it('never says that nothing exists before having searched', async () => {
    await openMuseums({ position: BORDEAUX });
    fireEvent.changeText(inTab().getByPlaceholderText('Rechercher des musées...'), 'Orsay');

    expect(inTab().queryAllByText('Aucun musée trouvé').length).toBe(0);
  });

  it('gives a distance only from where the visitor stands', async () => {
    await openMuseums({ position: BORDEAUX });
    expect(inTab().queryAllByText('4 km').length).toBe(1);
    screen.unmount();

    await openMuseums();
    await search('Orsay');
    expect(listedMuseums()).toEqual(['Orsay']);
    expect(inTab().queryAllByText(/^\d[\d.,]* (m|km)$/).length).toBe(0);
  });

  it('comes back around me once the words are erased', async () => {
    await showTheArea();
    await search('Orsay');
    await search('');

    expect(listedMuseums()).toEqual(['CAPC']);
  });
});
