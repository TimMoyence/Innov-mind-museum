import { makeSearchEntryLocal } from '../helpers/factories/museum.factories';
import {
  camera,
  inPage,
  inTab,
  isPageOpen,
  listedMuseums,
  mockMuseums,
  moveMap,
  openMuseums,
  press,
  pressMarker,
  search,
  searchedText,
  showMap,
} from '../helpers/museums-screen.setup';
import { screen } from '../helpers/render-chat-screen';

const pageTitle = () => inPage().getByTestId('screen-header-title').props.children as unknown;

describe('MUS-1 · toucher un musée ouvre sa page', () => {
  it('opens the page of the museum touched in the list, without any sheet', async () => {
    await openMuseums();
    await press(inTab(), 'Louvre');

    expect(isPageOpen()).toBe(true);
    expect(pageTitle()).toBe('Louvre');
    expect(screen.queryByTestId('museum-sheet-backdrop')).toBeNull();
  });

  it('opens the page of the museum touched on the map', async () => {
    await openMuseums();
    await showMap();
    await pressMarker('Orsay');

    expect(isPageOpen()).toBe(true);
    expect(pageTitle()).toBe('Orsay');
    expect(screen.queryByTestId('museum-sheet-backdrop')).toBeNull();
  });

  it('comes back to the list with the same search', async () => {
    mockMuseums.searchMuseums.mockResolvedValue({
      museums: [makeSearchEntryLocal({ id: 13, name: 'Orsay' })],
      count: 1,
    });
    await openMuseums();
    await search('Orsay');
    await press(inTab(), 'Orsay');
    expect(isPageOpen()).toBe(true);
    await press(inPage(), 'Retour');

    expect(isPageOpen()).toBe(false);
    expect(searchedText()).toBe('Orsay');
    expect(listedMuseums()).toEqual(['Orsay']);
  });

  it('comes back to the map where it was', async () => {
    await openMuseums();
    await showMap();
    await moveMap();
    camera.moves.mockClear();
    await pressMarker('Louvre');
    expect(isPageOpen()).toBe(true);
    await press(inPage(), 'Retour');

    expect(isPageOpen()).toBe(false);
    expect(inTab().getByTestId('map')).toBeTruthy();
    expect(camera.mounted).toBe(1);
    expect(camera.moves).not.toHaveBeenCalled();
  });
});
