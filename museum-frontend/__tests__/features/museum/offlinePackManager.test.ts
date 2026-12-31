jest.mock('@maplibre/maplibre-react-native', () => ({
  OfflineManager: {
    getPacks: jest.fn(),
    deletePack: jest.fn(),
    createPack: jest.fn(),
    addListener: jest.fn(),
  },
}));

jest.mock('@/shared/observability/errorReporting', () => ({
  reportError: jest.fn(),
}));

import { OfflineManager } from '@maplibre/maplibre-react-native';
import NetInfo from '@react-native-community/netinfo';

import type { CityPackProgress } from '@/features/museum/infrastructure/offlinePackManager';
import { offlinePackManager } from '@/features/museum/infrastructure/offlinePackManager';
import { reportError } from '@/shared/observability/errorReporting';

const mockedGetPacks = OfflineManager.getPacks as jest.Mock;
const mockedDeletePack = OfflineManager.deletePack as jest.Mock;
const mockedCreatePack = OfflineManager.createPack as jest.Mock;
const mockedReportError = reportError as jest.Mock;

const makePack = (
  id: string,
  cityId: string | null,
  state: 'inactive' | 'active' | 'complete' = 'complete',
) => ({
  id,
  metadata:
    cityId === null ? {} : { cityId, mapStyle: 'https://tiles.openfreemap.org/styles/positron' },
  bounds: [2.22, 48.8, 2.47, 48.9] as [number, number, number, number],
  resume: jest.fn(() => Promise.resolve()),
  status: () =>
    Promise.resolve({
      id,
      state,
      percentage: state === 'complete' ? 100 : 40,
      completedResourceCount: 100,
      completedResourceSize: 123456,
      completedTileCount: 80,
      completedTileSize: 120000,
      requiredResourceCount: 100,
    }),
});

beforeEach(() => {
  mockedGetPacks.mockReset();
  mockedDeletePack.mockReset();
  mockedCreatePack.mockReset();
  mockedReportError.mockReset();
});

describe('offlinePackManager', () => {
  describe('listPacks', () => {
    it('returns a summary per pack with a valid cityId metadata', async () => {
      mockedGetPacks.mockResolvedValue([makePack('p1', 'paris'), makePack('x', null)]);
      const summaries = await offlinePackManager.listPacks();
      expect(summaries).toHaveLength(1);
      expect(summaries[0]).toMatchObject({ cityId: 'paris', id: 'p1', state: 'complete' });
    });
  });

  describe('hasPack', () => {
    it('returns true when at least one pack matches the cityId', async () => {
      mockedGetPacks.mockResolvedValue([makePack('p1', 'paris')]);
      await expect(offlinePackManager.hasPack('paris')).resolves.toBe(true);
    });

    it('returns false when no pack matches', async () => {
      mockedGetPacks.mockResolvedValue([makePack('p1', 'lyon')]);
      await expect(offlinePackManager.hasPack('paris')).resolves.toBe(false);
    });
  });

  describe('CAR-5 · une ville téléchargée reste utilisable', () => {
    type Pack = ReturnType<typeof makePack>;
    type OnStatus = (pack: Pack, status: object) => void;
    const paris = { cityId: 'paris', bounds: [2.22, 48.8, 2.47, 48.9] as Pack['bounds'] };
    const complete = { state: 'complete', percentage: 100, completedResourceSize: 2 };
    const settle = () => new Promise(setImmediate);
    const onNetwork = (type: string) =>
      jest.spyOn(NetInfo, 'fetch').mockResolvedValue({ type } as never);
    const cartoPack = () => ({ ...makePack('carto', 'paris'), metadata: { cityId: 'paris' } });

    let onPhone: Pick<Pack, 'id'>[] = [];
    beforeEach(() => {
      onPhone = [];
      mockedGetPacks.mockImplementation(() => Promise.resolve([...onPhone]));
      mockedDeletePack.mockImplementation((id: string) => {
        onPhone = onPhone.filter((pack) => pack.id !== id);
        return Promise.resolve();
      });
      mockedCreatePack.mockImplementation(() => {
        const pack = makePack('new', 'paris', 'active');
        onPhone.push(pack);
        return Promise.resolve(pack);
      });
    });
    const finish = async (pack: Pick<Pack, 'id'>) => {
      const [, onStatus] = mockedCreatePack.mock.calls[0] as [object, OnStatus];
      onStatus(pack as Pack, complete);
      await settle();
    };
    const ids = () => onPhone.map(({ id }) => id);

    it('CAR-5 · une carte CARTO est absente, puis effacée par le nouveau téléchargement', async () => {
      onPhone = [cartoPack()];
      await expect(offlinePackManager.listPacks()).resolves.toEqual([]);
      await expect(offlinePackManager.hasPack('paris')).resolves.toBe(false);

      await offlinePackManager.downloadPack(paris);
      await finish({ id: 'new' });
      expect(ids()).toEqual(['new']);
    });

    it('CAR-5 · en Wi-Fi, une carte complète est recréée avant d’effacer l’ancienne', async () => {
      onNetwork('wifi');
      onPhone = [makePack('old', 'paris')];
      await offlinePackManager.refreshPacks();

      expect(mockedCreatePack.mock.calls).toEqual([
        [
          expect.objectContaining({ mapStyle: 'https://tiles.openfreemap.org/styles/positron' }),
          expect.any(Function),
          expect.any(Function),
        ],
      ]);
      expect(ids()).toEqual(['old', 'new']);
      await finish({ id: 'new' });
      expect(ids()).toEqual(['new']);
    });

    it.each([
      ['en réseau mobile', 'cellular', [makePack('old', 'paris')]],
      ['pour une ville jamais téléchargée', 'wifi', []],
      ['pour une carte CARTO', 'wifi', [cartoPack()]],
    ])('CAR-5 · rien n’est téléchargé %s', async (_name, type, packs) => {
      onNetwork(type);
      onPhone = packs;
      await offlinePackManager.refreshPacks();

      expect(mockedCreatePack).not.toHaveBeenCalled();
    });

    it('CAR-5 · un échec sur une ville laisse les autres se mettre à jour', async () => {
      onNetwork('wifi');
      onPhone = [makePack('p', 'paris'), makePack('l', 'lyon')];
      mockedCreatePack.mockRejectedValueOnce(new Error('disk'));
      await offlinePackManager.refreshPacks();

      expect(mockedCreatePack).toHaveBeenCalledTimes(2);
      expect(mockedReportError).toHaveBeenCalledTimes(1);
    });

    it('CAR-5 · un téléchargement interrompu reprend', async () => {
      onNetwork('wifi');
      const half = makePack('half', 'paris', 'inactive');
      onPhone = [half];
      await offlinePackManager.refreshPacks();

      expect(half.resume).toHaveBeenCalled();
      expect(mockedCreatePack).not.toHaveBeenCalled();
    });

    it('CAR-5 · deux demandes partagent un seul téléchargement', async () => {
      const onProgress = jest.fn();
      await Promise.all([
        offlinePackManager.downloadPack(paris),
        offlinePackManager.downloadPack(paris, onProgress),
      ]);
      expect(mockedCreatePack).toHaveBeenCalledTimes(1);

      const [id, onStatus] = (OfflineManager.addListener as jest.Mock).mock.calls.at(-1) as [
        string,
        OnStatus,
      ];
      expect(id).toBe('new');
      onStatus(makePack('new', 'paris'), complete);
      expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ state: 'complete' }));
    });

    it('CAR-5 · une ville supprimée pendant sa création reste supprimée', async () => {
      await Promise.all([
        offlinePackManager.downloadPack(paris),
        offlinePackManager.deletePackByCity('paris'),
      ]);
      expect(ids()).toEqual([]);

      onPhone = [makePack('later', 'paris')];
      await finish({ id: 'new' });
      expect(ids()).toEqual(['later']);
    });
  });

  describe('deletePackByCity', () => {
    it('forwards to OfflineManager.deletePack with the native id', async () => {
      mockedGetPacks.mockResolvedValue([makePack('p1', 'paris')]);
      mockedDeletePack.mockResolvedValue(undefined);
      await offlinePackManager.deletePackByCity('paris');
      expect(mockedDeletePack).toHaveBeenCalledWith('p1');
    });

    it('no-ops when no pack exists for the city', async () => {
      mockedGetPacks.mockResolvedValue([]);
      await offlinePackManager.deletePackByCity('paris');
      expect(mockedDeletePack).not.toHaveBeenCalled();
    });
  });

  describe('downloadPack', () => {
    it('returns the existing summary when the city is already fully downloaded', async () => {
      mockedGetPacks.mockResolvedValue([makePack('p1', 'paris', 'complete')]);
      const onProgress = jest.fn();
      const result = await offlinePackManager.downloadPack(
        {
          cityId: 'paris',
          bounds: [2.22, 48.8, 2.47, 48.9],
        },
        onProgress,
      );
      expect(result.cityId).toBe('paris');
      expect(mockedCreatePack).not.toHaveBeenCalled();
    });

    it('creates a new pack and forwards progress events scoped to the cityId', async () => {
      mockedGetPacks.mockResolvedValue([]);
      mockedCreatePack.mockImplementation(
        (
          _options: unknown,
          onProg: (
            p: unknown,
            status: { state: string; percentage: number; completedResourceSize: number },
          ) => void,
        ) => {
          onProg({}, { state: 'active', percentage: 42, completedResourceSize: 500 });
          return Promise.resolve(makePack('new-id', 'lyon', 'active'));
        },
      );
      const progress: CityPackProgress[] = [];
      const result = await offlinePackManager.downloadPack(
        {
          cityId: 'lyon',
          bounds: [4.78, 45.7, 4.9, 45.8],
        },
        (p) => progress.push(p),
      );
      expect(mockedCreatePack).toHaveBeenCalled();
      expect(progress).toHaveLength(1);
      expect(progress[0]).toMatchObject({ cityId: 'lyon', percentage: 42, state: 'active' });
      expect(result.cityId).toBe('lyon');
    });

    it('calls reportError via the native error callback when createPack fires its error handler', async () => {
      mockedGetPacks.mockResolvedValue([]);
      mockedCreatePack.mockImplementation(
        (
          _options: unknown,
          _onProg: unknown,
          onError: (p: unknown, error: { message: string }) => void,
        ) => {
          onError({}, { message: 'tile download timed out' });
          return Promise.resolve(makePack('err-id', 'rome', 'active'));
        },
      );

      await offlinePackManager.downloadPack({
        cityId: 'rome',
        bounds: [12.39, 41.82, 12.59, 41.95],
      });

      expect(mockedReportError).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({ component: 'offlinePackManager', cityId: 'rome' }),
      );
    });
  });
});
