import {
  OfflineManager,
  type OfflinePack,
  type OfflinePackError,
  type OfflinePackStatus,
} from '@maplibre/maplibre-react-native';
import NetInfo from '@react-native-community/netinfo';

import { reportError } from '@/shared/observability/errorReporting';
import { createAppError } from '@/shared/types/AppError';

import { CITY_CATALOG, type City, type CityId } from './cityCatalog';
import { LIGHT_MAP_STYLE } from './mapStyleUrl';

export interface CityPackRequest {
  cityId: CityId;
  bounds: City['bounds'];
}

export interface CityPackProgress {
  cityId: CityId;
  percentage: number;
  state: 'inactive' | 'active' | 'complete';
  bytesOnDisk: number;
}

export interface CityPackSummary extends CityPackProgress {
  id: string;
  bounds: City['bounds'];
}

type OnProgress = (progress: CityPackProgress) => void;

const MIN_ZOOM = 10;
const MAX_ZOOM = 16;

interface PackMetadata {
  cityId?: CityId;
  mapStyle?: string;
}

const metadataOf = (pack: OfflinePack) => pack.metadata as PackMetadata;

const isUsable = (pack: OfflinePack) => metadataOf(pack).mapStyle === LIGHT_MAP_STYLE;

const packsOf = async (cityId: CityId) =>
  (await OfflineManager.getPacks()).filter((pack) => metadataOf(pack).cityId === cityId);

const deletePacks = (packs: OfflinePack[]) =>
  Promise.all(packs.map((pack) => OfflineManager.deletePack(pack.id)));

let lastChange: Promise<unknown> = Promise.resolve();
const oneAtATime = <T>(change: () => Promise<T>): Promise<T> => {
  const result = lastChange.then(change);
  lastChange = result.catch(() => undefined);
  return result;
};

const toProgress = (cityId: CityId, status: OfflinePackStatus): CityPackProgress => ({
  cityId,
  percentage: status.percentage,
  state: status.state,
  bytesOnDisk: status.completedResourceSize,
});

const toSummary = async (pack: OfflinePack, cityId: CityId): Promise<CityPackSummary> => ({
  ...toProgress(cityId, await pack.status()),
  id: pack.id,
  bounds: pack.bounds,
});

const deleteOthers = async (cityId: CityId, packId: string) => {
  const packs = await packsOf(cityId);
  if (!packs.some(({ id }) => id === packId)) return;
  await deletePacks(packs.filter(({ id }) => id !== packId));
};

const reportPackError = (cityId: CityId) => (error: unknown) => {
  reportError(error, { component: 'offlinePackManager', cityId });
};

const followProgress =
  (cityId: CityId, onProgress: OnProgress) => (pack: OfflinePack, status: OfflinePackStatus) => {
    onProgress(toProgress(cityId, status));
    if (status.state !== 'complete') return;
    oneAtATime(() => deleteOthers(cityId, pack.id)).catch(reportPackError(cityId));
  };

const followErrors = (cityId: CityId) => (_pack: OfflinePack, error: OfflinePackError) => {
  reportPackError(cityId)(
    createAppError({
      kind: 'OfflinePack',
      code: 'download_failed',
      message: `OfflinePack download failed: ${error.message}`,
      details: { nativeMessage: error.message },
    }),
  );
};

const createPack = ({ cityId, bounds }: CityPackRequest, onProgress: OnProgress) =>
  OfflineManager.createPack(
    {
      mapStyle: LIGHT_MAP_STYLE,
      bounds,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      metadata: { cityId, mapStyle: LIGHT_MAP_STYLE },
    },
    followProgress(cityId, onProgress),
    followErrors(cityId),
  );

const resumePack = async (pack: OfflinePack, cityId: CityId, onProgress: OnProgress) => {
  await OfflineManager.addListener(
    pack.id,
    followProgress(cityId, onProgress),
    followErrors(cityId),
  );
  await pack.resume();
};

const usablePacksOf = async (cityId: CityId) => {
  const packs = (await packsOf(cityId)).filter(isUsable);
  return Promise.all(packs.map(async (pack) => ({ pack, summary: await toSummary(pack, cityId) })));
};

const ignoreProgress = () => undefined;

const refreshCity = async ({ id: cityId, bounds }: City) => {
  const packs = await usablePacksOf(cityId);
  if (packs.length === 0 || packs.some(({ summary }) => summary.state === 'active')) return;
  const interrupted = packs.find(({ summary }) => summary.state === 'inactive');
  if (interrupted) await resumePack(interrupted.pack, cityId, ignoreProgress);
  else await createPack({ cityId, bounds }, ignoreProgress);
};

export const offlinePackManager = {
  listPacks: (): Promise<CityPackSummary[]> =>
    oneAtATime(async () => {
      const packs = await Promise.all(CITY_CATALOG.map(({ id }) => usablePacksOf(id)));
      return packs.flatMap((ofCity) => {
        const { summary } =
          ofCity.find(({ summary: { state } }) => state === 'complete') ?? ofCity[0] ?? {};
        return summary ? [summary] : [];
      });
    }),

  async hasPack(cityId: CityId): Promise<boolean> {
    return (await packsOf(cityId)).some(isUsable);
  },

  deletePackByCity: (cityId: CityId): Promise<void> =>
    oneAtATime(async () => {
      await deletePacks(await packsOf(cityId));
    }),

  async refreshPacks(): Promise<void> {
    const { type }: { type: string } = await NetInfo.fetch();
    if (type !== 'wifi') return;
    await Promise.all(
      CITY_CATALOG.map((city) =>
        oneAtATime(() => refreshCity(city)).catch(reportPackError(city.id)),
      ),
    );
  },

  downloadPack: (
    request: CityPackRequest,
    onProgress: OnProgress = ignoreProgress,
  ): Promise<CityPackSummary> =>
    oneAtATime(async () => {
      const packs = await usablePacksOf(request.cityId);
      const complete = packs.find(({ summary }) => summary.state === 'complete');
      if (complete) return complete.summary;
      const [partial] = packs;
      if (partial) {
        await resumePack(partial.pack, request.cityId, onProgress);
        return partial.summary;
      }
      return toSummary(await createPack(request, onProgress), request.cityId);
    }),
};
