import '../helpers/test-utils';
import { AppState, type AppStateStatus } from 'react-native';
import type * as ReactTypes from 'react';
import { act, screen, within } from '@testing-library/react-native';

import type { ParsedOpeningHours } from '@/features/museum/infrastructure/museumApi';

import { wait } from '../helpers/composer-screen.setup';
import { createTestQueryClient } from '../helpers/data/renderWithQueryClient';
import { makeAppError } from '../helpers/factories';
import { makeMuseumEnrichmentView } from '../helpers/factories/museum.factories';
import {
  inPage,
  inTab,
  isPageOpen,
  mockMuseums,
  openMuseums,
  press,
} from '../helpers/museums-screen.setup';

const SUMMARY = 'Une ancienne gare.';
const FAILED = 'Impossible de charger les informations';
const RANGE = { opens: '09:30', closes: '18:00' };
const PENDING = { status: 'pending', jobId: 'job-1' };
const SHORT_BREAK = 60_000;

const OPEN: ParsedOpeningHours = {
  raw: 'Tu-Su 09:30-18:00',
  status: 'open',
  statusReason: 'currently_open',
  opensAtLocal: '09:30',
  closesAtLocal: '18:00',
  weekly: [
    { day: 'mon', opens: null, closes: null, ranges: [] },
    { day: 'tue', ...RANGE, ranges: [RANGE] },
  ],
};
const CLOSED: ParsedOpeningHours = {
  ...OPEN,
  status: 'closed',
  statusReason: 'currently_closed',
  opensAtLocal: null,
  closesAtLocal: null,
};

const ready = (openingHours: ParsedOpeningHours) => ({
  status: 'ready',
  data: makeMuseumEnrichmentView({ summary: SUMMARY, website: 'https://orsay.fr', openingHours }),
});

const says = (text: string | RegExp): boolean => inPage().queryByText(text) !== null;
const isStatusShown = (): boolean => says(/^(Ouvert|Fermé)( ·|$)/);
const knownContent = () => [SUMMARY, 'orsay.fr', 'Lun Fermé', 'Mar 09:30–18:00'].map(says);
const ALL_KNOWN = [true, true, true, true];

const answerLater = () => {
  let answer: (value: unknown) => void = () => undefined;
  mockMuseums.getEnrichment.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  return async (hours: ParsedOpeningHours) => {
    answer(ready(hours));
    await wait();
  };
};

let sheetsOpened: unknown[] = [];
let sheetsLeft: unknown[] = [];
let focusListeners: (() => void)[] = [];
const setFocused = async (isOnTop: boolean) => {
  act(() => {
    const [sheet] = sheetsOpened;
    sheetsLeft = isOnTop ? sheetsLeft.filter((left) => left !== sheet) : [...sheetsLeft, sheet];
    focusListeners.forEach((listener) => {
      listener();
    });
  });
  await wait();
};

let appStateListeners: ((state: AppStateStatus) => void)[] = [];
const setAppState = async (state: AppStateStatus) => {
  act(() => {
    appStateListeners.forEach((listener) => {
      listener(state);
    });
  });
  await wait();
};

beforeEach(() => {
  sheetsLeft = [];
  sheetsOpened = [];
  focusListeners = [];
  appStateListeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    appStateListeners.push(listener);
    return {
      remove: () => {
        appStateListeners = appStateListeners.filter((other) => other !== listener);
      },
    };
  });
  const { useEffect, useSyncExternalStore } = jest.requireActual<typeof ReactTypes>('react');
  const router = jest.requireMock<{ useLocalSearchParams: () => { id?: string } }>('expo-router');
  const useFocusEffect = (effect: ReactTypes.EffectCallback) => {
    const sheet = router.useLocalSearchParams();
    if (sheet.id && !sheetsOpened.includes(sheet)) sheetsOpened.push(sheet);
    const isOnTop = useSyncExternalStore(
      (listener) => {
        focusListeners.push(listener);
        return () => {
          focusListeners = focusListeners.filter((other) => other !== listener);
        };
      },
      () => !sheetsLeft.includes(sheet),
    );
    useEffect(() => (isOnTop ? effect() : undefined), [isOnTop, effect]);
  };
  jest.requireMock<Record<string, unknown>>('@react-navigation/native').useFocusEffect =
    useFocusEffect;
});

const openOnce = async () => {
  mockMuseums.getEnrichment.mockResolvedValue(ready(OPEN));
  await openMuseums();
  await press(inTab(), 'Louvre');
};

const reopen = async () => {
  await press(inPage(), 'Retour');
  expect(isPageOpen()).toBe(false);
  await wait(SHORT_BREAK);
  await press(inTab(), 'Louvre');
};

describe('APP-1 · every opening asks the server whether the museum is open', () => {
  it('asks once on the first opening and shows the status', async () => {
    await openOnce();

    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(1);
    expect(says('Ouvert · Ferme à 18:00')).toBe(true);
  });

  it('keeps what is known but the status until the new answer', async () => {
    await openOnce();
    const answer = answerLater();
    await reopen();

    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(2);
    expect(knownContent()).toEqual(ALL_KNOWN);
    expect(isStatusShown()).toBe(false);
    expect(inPage().queryByTestId('museum-detail-skeleton')).toBeNull();

    await answer(CLOSED);
    expect(says(/^Fermé · /)).toBe(true);
    expect(says(/^Ouvert/)).toBe(false);
  });

  it('keeps what is known and says that the loading failed', async () => {
    await openOnce();
    mockMuseums.getEnrichment.mockRejectedValue(makeAppError({ kind: 'Network' }));
    await reopen();
    await wait(5_000);

    expect(knownContent()).toEqual(ALL_KNOWN);
    expect(isStatusShown()).toBe(false);
    expect(says(FAILED)).toBe(true);
  });

  it('keeps what is known when the server is still searching after thirty seconds', async () => {
    await openOnce();
    mockMuseums.getEnrichment.mockResolvedValue(PENDING);
    mockMuseums.getEnrichmentStatus.mockResolvedValue(PENDING);
    await reopen();
    expect(knownContent()).toEqual(ALL_KNOWN);
    await wait(40_000);

    expect(knownContent()).toEqual(ALL_KNOWN);
    expect(isStatusShown()).toBe(false);
    expect(says(FAILED)).toBe(true);
  });

  it('shows no empty hours card while waiting', async () => {
    mockMuseums.getEnrichment.mockResolvedValue(ready({ ...OPEN, weekly: [] }));
    await openMuseums();
    await press(inTab(), 'Louvre');
    expect(says('Horaires')).toBe(true);
    const answer = answerLater();
    await reopen();

    expect(says(SUMMARY)).toBe(true);
    expect(says('Horaires')).toBe(false);

    await answer({ ...OPEN, weekly: [] });
    expect(says('Horaires')).toBe(true);
  });

  it('asks again when the visitor comes back from the chat', async () => {
    await openOnce();
    await setFocused(false);
    await wait(SHORT_BREAK);
    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(1);
    const answer = answerLater();
    await setFocused(true);

    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(2);
    expect(isStatusShown()).toBe(false);
    await answer(CLOSED);
    expect(says(/^Fermé · /)).toBe(true);
  });

  it('asks again when the app comes back to the foreground', async () => {
    await openOnce();
    await setAppState('background');
    await wait(SHORT_BREAK);
    const answer = answerLater();
    await setAppState('active');

    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(2);
    expect(isStatusShown()).toBe(false);
    await answer(CLOSED);
    expect(says(/^Fermé · /)).toBe(true);
  });

  it('asks again in the evening when the answer of noon never came', async () => {
    const answerOfNoon = answerLater();
    await openMuseums();
    await press(inTab(), 'Louvre');
    await setAppState('background');
    await wait(SHORT_BREAK);
    const answerOfEvening = answerLater();
    await setAppState('active');
    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(2);

    await answerOfNoon(OPEN);
    expect(isStatusShown()).toBe(false);
    await answerOfEvening(CLOSED);
    expect(says(/^Fermé · /)).toBe(true);
  });

  it('keeps the new answer when an abandoned search answers late', async () => {
    let answerAbandoned: (value: unknown) => void = () => undefined;
    mockMuseums.getEnrichment.mockReturnValueOnce(
      new Promise((resolve) => {
        answerAbandoned = resolve;
      }),
    );
    await openMuseums();
    await press(inTab(), 'Louvre');
    await setAppState('background');
    mockMuseums.getEnrichment.mockResolvedValue({ status: 'pending', jobId: 'job-2' });
    mockMuseums.getEnrichmentStatus.mockResolvedValue(ready(OPEN));
    await setAppState('active');
    answerAbandoned(PENDING);
    await wait(4_000);

    expect(knownContent()).toEqual(ALL_KNOWN);
    expect(says('Ouvert · Ferme à 18:00')).toBe(true);
  });

  it('stops searching once the visitor has left', async () => {
    mockMuseums.getEnrichment.mockResolvedValue(PENDING);
    mockMuseums.getEnrichmentStatus.mockResolvedValue(PENDING);
    await openMuseums();
    await press(inTab(), 'Louvre');
    await wait(4_000);
    await press(inPage(), 'Retour');
    await wait(2_000);
    const asked = mockMuseums.getEnrichmentStatus.mock.calls.length;
    await wait(10_000);

    expect(asked).toBeGreaterThan(0);
    expect(mockMuseums.getEnrichmentStatus).toHaveBeenCalledTimes(asked);
  });

  it('answers the sheet on top when a double tap opened two', async () => {
    const answer = answerLater();
    await openMuseums();
    await press(inTab(), 'Louvre');
    await press(inTab(), 'Louvre');
    await setFocused(false);
    await answer(OPEN);

    const [, onTop] = screen.getAllByTestId('page');
    expect(onTop && within(onTop).queryByText('Ouvert · Ferme à 18:00')).toBeTruthy();
  });

  it('opens a museum kept by the previous version of the app', async () => {
    const queryClient = createTestQueryClient();
    const weekOfPreviousVersion = OPEN.weekly.map(({ day, opens, closes }) => ({
      day,
      opens,
      closes,
    }));
    queryClient.setQueryData(
      ['museum-enrichment', 12, 'fr'],
      makeMuseumEnrichmentView({
        openingHours: { ...OPEN, weekly: weekOfPreviousVersion } as ParsedOpeningHours,
      }),
    );
    const answer = answerLater();
    await openMuseums({ page: { id: '12', name: 'Louvre' }, queryClient });
    expect(isStatusShown()).toBe(false);

    await answer(OPEN);
    expect(knownContent()).toEqual(ALL_KNOWN);
  });

  it('does not insist when the server asks to slow down', async () => {
    mockMuseums.getEnrichment.mockRejectedValue(makeAppError({ kind: 'RateLimited' }));
    await openMuseums({ page: { id: '12', name: 'Louvre' } });
    await wait(5_000);

    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(1);
  });

  it('does not ask again after a simple notification', async () => {
    await openOnce();
    await setAppState('inactive');
    await setAppState('active');

    expect(mockMuseums.getEnrichment).toHaveBeenCalledTimes(1);
    expect(isStatusShown()).toBe(true);
  });

  it('asks nothing for a place without a number', async () => {
    await openMuseums({ page: { name: 'Louvre' } });
    await setFocused(false);
    await setFocused(true);

    expect(mockMuseums.getEnrichment).not.toHaveBeenCalled();
  });
});
