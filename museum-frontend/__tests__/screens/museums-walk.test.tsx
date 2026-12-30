import '../helpers/test-utils';

import type { ComponentType } from 'react';

import { mockServer, openComposerScreen, wait } from '../helpers/composer-screen.setup';
import { makeCreateSessionResponse, makeAppError } from '../helpers/factories';
import { makeMuseumWithDistance } from '../helpers/factories/museum.factories';
import { fireEvent, render, screen } from '../helpers/render-chat-screen';
import { speakAppLanguage } from '../helpers/real-i18n';

const mockLocation = { latitude: 44.84 as number | null, longitude: -0.57, status: 'granted' };
jest.mock('@/features/museum/application/useLocation', () => ({
  useLocation: () => mockLocation,
}));
jest.mock('@/features/museum/application/useGeofencePreCache', () => ({
  useGeofencePreCache: jest.fn(),
}));
const mockMuseums: unknown[] = [];
jest.mock('@/features/museum/application/useMuseumDirectory', () => ({
  useMuseumDirectory: () => ({
    museums: mockMuseums,
    isLoading: false,
    searchQuery: '',
    setSearchQuery: jest.fn(),
    refresh: jest.fn(),
    searchInBounds: jest.fn(),
  }),
}));
jest.mock('@/features/museum/ui/MuseumMapView', () => ({ MuseumMapView: () => null }));
jest.mock('@/features/museum/infrastructure/museumApi', () => ({
  museumApi: {
    getEnrichment: jest.fn(() => new Promise(() => undefined)),
    searchMuseums: jest.fn(),
    listMuseumDirectory: jest.fn(),
  },
}));
const mockPicked = { museum: {} as Record<string, unknown> };
jest.mock('@/features/museum/ui/MuseumPickerScreen', () => {
  const { Text } = require('react-native');
  return {
    MuseumPickerScreen: ({ onSelect }: { onSelect: (museum: unknown) => void }) => (
      <Text
        onPress={() => {
          onSelect(mockPicked.museum);
        }}
      >
        CAPC
      </Text>
    ),
  };
});

import MuseumsScreen from '@/app/(tabs)/museums';
import MuseumPickerRoute from '@/app/(stack)/museums-picker';
import MuseumDetailScreen from '@/app/(stack)/museum-detail';

const { router } = jest.requireMock<{ router: Record<'push' | 'replace' | 'back', jest.Mock> }>(
  'expo-router',
);

const open = async (Page: ComponentType) => {
  jest.useFakeTimers();
  speakAppLanguage('fr');
  const page = render(<Page />);
  await wait();
  return page;
};

const touch = async (label: string) => {
  fireEvent.press(screen.getByText(label));
  await wait();
};

const session = makeCreateSessionResponse();
const chatRoute = `/(stack)/chat/${session.session.id}`;

beforeEach(() => {
  mockServer.createSession.mockResolvedValue(session);
  Object.assign(mockLocation, { latitude: 44.84, status: 'granted' });
  mockMuseums.splice(0, mockMuseums.length, makeMuseumWithDistance({ id: 42, name: 'Louvre' }));
  mockPicked.museum = { kind: 'local', museumId: 7, name: 'CAPC' };
});

const unreachable = () => {
  mockServer.createSession.mockRejectedValue(makeAppError({ kind: 'Network' }));
};

const NETWORK_ERROR = /connexion|réseau|joindre/i;

describe("APP-MUSEES-1 · la balade part de l'onglet Musées", () => {
  it('opens a walk conversation from « Marche culturelle »', async () => {
    await open(MuseumsScreen);
    await touch('Marche culturelle');

    expect(mockServer.createSession).toHaveBeenCalledWith(
      expect.objectContaining({ intent: 'walk' }),
    );
    expect(router.push).toHaveBeenCalledWith(chatRoute);
  });

  it('keeps the walk mode of a conversation reopened without any hint in its address', async () => {
    await openComposerScreen({ savedIntent: 'walk' });

    expect(screen.getByTestId('walk-mode-banner')).toBeTruthy();
  });

  it('keeps the walk mode when the server no longer answers', async () => {
    const chat = await openComposerScreen({ savedIntent: 'walk' });
    chat.leave();
    mockServer.getSession.mockRejectedValue(makeAppError({ kind: 'Network' }));
    await chat.reopen();

    expect(screen.getByTestId('walk-mode-banner')).toBeTruthy();
  });

  it('never shows the walk banner in an ordinary conversation', async () => {
    await openComposerScreen({ savedIntent: 'default', intent: 'walk' });

    expect(screen.queryByTestId('walk-mode-banner')).toBeNull();
  });

  it('says so in the page when the walk cannot open', async () => {
    unreachable();
    await open(MuseumsScreen);
    await touch('Marche culturelle');

    expect(screen.getByText(NETWORK_ERROR)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('keeps the list and the walk without the position', async () => {
    Object.assign(mockLocation, { latitude: null, status: 'denied' });
    await open(MuseumsScreen);

    expect(screen.getByText('Accès à la localisation refusé')).toBeTruthy();
    expect(screen.getByText('Louvre')).toBeTruthy();
    await touch('Marche culturelle');
    expect(router.push).toHaveBeenCalledWith(chatRoute);
  });
});

describe('APP-MUSEES-2 · un musée qui ne s’ouvre pas le dit', () => {
  it('shows the error in the tab when the museum sheet cannot start', async () => {
    unreachable();
    await open(MuseumsScreen);
    await touch('Louvre');
    await touch('Démarrer un chat ici');

    expect(screen.getByText(NETWORK_ERROR)).toBeTruthy();
  });

  it('shows the error in the museum page', async () => {
    unreachable();
    await open(MuseumDetailScreen);
    await touch('Démarrer un chat ici');

    expect(screen.getByText(NETWORK_ERROR)).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens nothing once the choice is closed before the answer', async () => {
    let answer: (created: typeof session) => void = () => undefined;
    mockServer.createSession.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const choice = await open(MuseumPickerRoute);
    await touch('CAPC');
    choice.unmount();
    answer(session);
    await wait();

    expect(router.replace).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('keeps the museum choice open with the error', async () => {
    unreachable();
    await open(MuseumPickerRoute);
    await touch('CAPC');

    expect(screen.getByText(NETWORK_ERROR)).toBeTruthy();
    expect(screen.getByText('CAPC')).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('replaces the choice by the conversation at the chosen museum', async () => {
    await open(MuseumPickerRoute);
    await touch('CAPC');

    expect(mockServer.createSession).toHaveBeenCalledWith(
      expect.objectContaining({ museumMode: true, museumId: 7, museumName: 'CAPC' }),
    );
    expect(router.replace).toHaveBeenCalledWith(chatRoute);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens the conversation at a museum known only by the map', async () => {
    mockPicked.museum = { kind: 'osm', name: 'CAPC', latitude: 44.85, longitude: -0.57 };
    await open(MuseumPickerRoute);
    await touch('CAPC');

    expect(mockServer.createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        museumMode: true,
        museumName: 'CAPC',
        coordinates: { lat: 44.85, lng: -0.57 },
      }),
    );
  });
});
