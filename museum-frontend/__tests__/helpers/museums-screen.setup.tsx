import './test-utils';
import type * as ReactTypes from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { createContext, useContext, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { mockServer, wait } from './composer-screen.setup';
import { makeCreateSessionResponse } from './factories';
import {
  makeMuseumDetail,
  makeMuseumEnrichmentView,
  makeMuseumListItem,
} from './factories/museum.factories';
import { fireEvent, render, screen, within } from './render-chat-screen';
import { speakAppLanguage } from './real-i18n';

const mockPlace = { latitude: null as number | null, longitude: null as number | null };
jest.mock('@/features/museum/application/useLocation', () => ({
  useLocation: () => ({
    ...mockPlace,
    status: mockPlace.latitude === null ? 'denied' : 'granted',
    precision: 'fresh',
    error: null,
  }),
}));
jest.mock('@/features/museum/application/useGeofencePreCache', () => ({
  useGeofencePreCache: jest.fn(),
}));
jest.mock('@/features/museum/application/useOfflinePackPromptTrigger', () => ({
  useOfflinePackPromptTrigger: () => ({ visible: false, packState: { status: 'absent' } }),
}));
jest.mock('@/features/diagnostics/PerfOverlay', () => ({ PerfOverlay: () => null }));

export const mockMuseums = {
  searchMuseums: jest.fn(),
  listMuseumDirectory: jest.fn(),
  getMuseum: jest.fn(),
  getEnrichment: jest.fn(),
  getEnrichmentStatus: jest.fn(),
};
jest.mock('@/features/museum/infrastructure/museumApi', () => ({
  museumApi: {
    searchMuseums: (...args: unknown[]) => mockMuseums.searchMuseums(...args),
    listMuseumDirectory: (...args: unknown[]) => mockMuseums.listMuseumDirectory(...args),
    getMuseum: (...args: unknown[]) => mockMuseums.getMuseum(...args),
    getEnrichment: (...args: unknown[]) => mockMuseums.getEnrichment(...args),
    getEnrichmentStatus: (...args: unknown[]) => mockMuseums.getEnrichmentStatus(...args),
  },
}));

const mockCamera = { mounted: 0, moves: jest.fn() };
export const camera = mockCamera;
jest.mock('@maplibre/maplibre-react-native', () => {
  const ReactRuntime = require('react') as typeof ReactTypes;
  const { View: NativeView } = require('react-native');
  return {
    Map: (props: Record<string, unknown>) => <NativeView testID="map" {...props} />,
    Camera: ({ ref }: { ref: ReactTypes.Ref<unknown> }) => {
      ReactRuntime.useImperativeHandle(ref, () => ({
        fitBounds: mockCamera.moves,
        flyTo: mockCamera.moves,
      }));
      ReactRuntime.useEffect(() => {
        mockCamera.mounted += 1;
      }, []);
      return null;
    },
    GeoJSONSource: ({
      id,
      data,
      onPress,
      children,
    }: ReactTypes.PropsWithChildren<Record<string, unknown>>) => (
      <NativeView testID={`source-${String(id)}`} data={data} onPress={onPress}>
        {children}
      </NativeView>
    ),
    Layer: () => null,
    LogManager: { setLogLevel: jest.fn(), onLog: jest.fn(), start: jest.fn() },
    OfflineManager: { getPacks: () => Promise.resolve([]) },
  };
});

import MuseumDetailScreen from '@/app/(stack)/museum-detail';
import MuseumsScreen from '@/app/(tabs)/museums';

type Params = Record<string, string>;

const PageParams = createContext<Params>({});
const usePageParams = () => useContext(PageParams);

let pages: Params[] = [];
let redraw: () => void = () => undefined;
const show = (next: Params[]) => {
  pages = next;
  redraw();
};

const App = () => {
  const opened = useSyncExternalStore(
    (listener) => {
      redraw = listener;
      return () => undefined;
    },
    () => pages,
  );
  return (
    <>
      <View testID="tab">
        <MuseumsScreen />
      </View>
      {opened.map((params, rank) => (
        <PageParams.Provider key={rank} value={params}>
          <View testID="page">
            <MuseumDetailScreen />
          </View>
        </PageParams.Provider>
      ))}
    </>
  );
};

export const { router } = jest.requireMock<{ router: Record<'push' | 'back', jest.Mock> }>(
  'expo-router',
);

interface MuseumsSetup {
  position?: { latitude: number; longitude: number };
  page?: Params;
  queryClient?: QueryClient;
}

export const BORDEAUX = { latitude: 44.84, longitude: -0.57 };

export const openMuseums = async ({
  position,
  page,
  queryClient,
}: MuseumsSetup = {}): Promise<void> => {
  jest.useFakeTimers();
  speakAppLanguage('fr');
  Object.assign(mockPlace, position ?? { latitude: null, longitude: null });
  mockCamera.mounted = 0;
  pages = page ? [page] : [];
  jest.requireMock<Record<string, unknown>>('expo-router').useLocalSearchParams = usePageParams;
  router.push.mockImplementation((address: string | { pathname: string; params: Params }) => {
    if (typeof address === 'string' || !address.pathname.endsWith('/museum-detail')) return;
    show([...pages, address.params]);
  });
  router.back.mockImplementation(() => {
    show(pages.slice(0, -1));
  });
  render(<App />, { queryClient });
  await wait();
};

export const inTab = () => within(screen.getByTestId('tab'));
export const inPage = () => within(screen.getByTestId('page'));
export const isPageOpen = (): boolean => screen.queryByTestId('page') !== null;

type Area = ReturnType<typeof within>;

export const press = async (area: Area, label: string): Promise<void> => {
  fireEvent.press(area.getByLabelText(label));
  await wait();
};

export const search = async (text: string): Promise<void> => {
  fireEvent.changeText(inTab().getByPlaceholderText('Rechercher des musées...'), text);
  await wait();
  await wait();
};

export const searchedText = (): unknown =>
  inTab().getByPlaceholderText('Rechercher des musées...').props.value;

export const showMap = (): Promise<void> => press(inTab(), 'Vue carte');

export const listedMuseums = (): unknown[] =>
  inTab()
    .queryAllByTestId('museum-card')
    .map(({ props }) => props.accessibilityLabel as unknown);

interface Marker {
  geometry: unknown;
  properties: { name: string };
}

export const pressMarker = async (name: string): Promise<void> => {
  const source = inTab().getByTestId('source-museums');
  const { features } = source.props.data as { features: Marker[] };
  fireEvent(source, 'press', {
    nativeEvent: { features: features.filter(({ properties }) => properties.name === name) },
  });
  await wait();
};

export const moveMap = async (): Promise<void> => {
  fireEvent(inTab().getByTestId('map'), 'regionDidChange', {
    nativeEvent: {
      center: [2.35, 48.85],
      bounds: [2, 48, 3, 49],
      zoom: 11,
      userInteraction: true,
    },
  });
  await wait();
};

interface RenderedNode {
  props: { source?: { uri?: string } };
  children: (RenderedNode | string)[] | null;
}

const readingOrder = (node: RenderedNode | string): string[] =>
  typeof node === 'string'
    ? [node]
    : [
        ...(node.props.source?.uri ? [node.props.source.uri] : []),
        ...(node.children ?? []).flatMap(readingOrder),
      ];

export const shownInPage = (): string[] => {
  const nodes = screen.toJSON() as unknown as RenderedNode[];
  return nodes.slice(1).flatMap(readingOrder);
};

export const retryLoading = async (area: Area): Promise<void> => {
  fireEvent.press(area.getByText('common.retry'));
  await wait();
};

beforeEach(() => {
  mockServer.createSession.mockResolvedValue(makeCreateSessionResponse());
  mockMuseums.getMuseum.mockResolvedValue(makeMuseumDetail());
  mockMuseums.getEnrichment.mockResolvedValue({
    status: 'ready',
    data: makeMuseumEnrichmentView(),
  });
  mockMuseums.searchMuseums.mockResolvedValue({ museums: [], count: 0 });
  mockMuseums.listMuseumDirectory.mockResolvedValue([
    makeMuseumListItem({ id: 12, name: 'Louvre', latitude: 48.8606, longitude: 2.3376 }),
    makeMuseumListItem({ id: 13, name: 'Orsay', latitude: 48.86, longitude: 2.3266 }),
  ]);
});
