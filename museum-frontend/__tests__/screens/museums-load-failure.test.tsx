import '../helpers/test-utils';
import { onlineManager } from '@tanstack/react-query';
import { act } from '@testing-library/react-native';

import { wait } from '../helpers/composer-screen.setup';
import { makeAppError } from '../helpers/factories';
import { makeSearchEntryLocal } from '../helpers/factories/museum.factories';
import {
  inTab,
  listedMuseums,
  mockMuseums,
  moveMap,
  openMuseums,
  press,
  retryLoading,
  search,
  showMap,
} from '../helpers/museums-screen.setup';

const NETWORK_ERROR = /connexion|réseau|joindre/i;
const NOTHING_FOUND = 'Aucun musée trouvé';
const NOTHING_HERE = 'Aucun musée dans cette zone';

const failure = makeAppError({ kind: 'Network' });
const breaks = () => inTab().queryByText(NETWORK_ERROR) !== null;
const says = (text: string) => inTab().queryByText(text) !== null;
const find = (name: string) => {
  mockMuseums.searchMuseums.mockResolvedValue({
    museums: [makeSearchEntryLocal({ name })],
    count: 1,
  });
};

describe("MUS-6 · une panne de l'annuaire se dit comme une panne", () => {
  it('says so in the list, then shows the museums once they load', async () => {
    const directory = await (mockMuseums.listMuseumDirectory() as Promise<unknown>);
    mockMuseums.listMuseumDirectory.mockRejectedValue(failure);
    await openMuseums();

    expect(breaks()).toBe(true);
    expect(says(NOTHING_FOUND)).toBe(false);

    mockMuseums.listMuseumDirectory.mockResolvedValue(directory);
    await retryLoading(inTab());

    expect(breaks()).toBe(false);
    expect(listedMuseums()).toEqual(['Louvre', 'Orsay']);
  });

  it('says so without any network, then loads once it is back', async () => {
    const directory = await (mockMuseums.listMuseumDirectory() as Promise<unknown>);
    mockMuseums.listMuseumDirectory.mockRejectedValue(failure);
    onlineManager.setOnline(false);
    await openMuseums();
    const said = breaks();

    mockMuseums.listMuseumDirectory.mockResolvedValue(directory);
    act(() => {
      onlineManager.setOnline(true);
    });
    await wait();

    expect(said).toBe(true);
    expect(breaks()).toBe(false);
    expect(listedMuseums()).toEqual(['Louvre', 'Orsay']);
  });

  it('says so for an area without any network', async () => {
    await openMuseums();
    await showMap();
    await moveMap();
    mockMuseums.searchMuseums.mockRejectedValue(failure);
    onlineManager.setOnline(false);
    await press(inTab(), 'Résultats pour cette zone');
    const said = breaks();
    onlineManager.setOnline(true);

    expect(said).toBe(true);
  });

  it('says so on the map', async () => {
    mockMuseums.listMuseumDirectory.mockRejectedValue(failure);
    await openMuseums();
    await showMap();

    expect(breaks()).toBe(true);
    expect(says(NOTHING_HERE)).toBe(false);
  });

  it('starts the same search again', async () => {
    mockMuseums.searchMuseums.mockRejectedValue(failure);
    await openMuseums();
    await search('Pompidou');

    expect(breaks()).toBe(true);
    expect(says(NOTHING_FOUND)).toBe(false);

    find('Centre Pompidou');
    await retryLoading(inTab());

    expect(mockMuseums.searchMuseums).toHaveBeenLastCalledWith(
      { q: 'Pompidou' },
      expect.anything(),
    );
    expect(listedMuseums()).toEqual(['Centre Pompidou']);
  });

  it('looks in the same area again', async () => {
    mockMuseums.searchMuseums.mockRejectedValue(failure);
    await openMuseums();
    await showMap();
    await moveMap();
    await press(inTab(), 'Résultats pour cette zone');

    expect(breaks()).toBe(true);
    expect(says(NOTHING_HERE)).toBe(false);

    find('Versailles');
    await retryLoading(inTab());
    await press(inTab(), 'Vue liste');

    expect(mockMuseums.searchMuseums).toHaveBeenLastCalledWith(
      { bbox: [2, 48, 3, 49] },
      expect.anything(),
    );
    expect(listedMuseums()).toEqual(['Versailles']);
  });
});
