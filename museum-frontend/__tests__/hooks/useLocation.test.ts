import '@/__tests__/helpers/test-utils';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useLocation } from '@/features/museum/application/useLocation';
import { locationCache } from '@/features/museum/infrastructure/locationCache';
import { storage } from '@/shared/infrastructure/storage';

const mockRequestForegroundPermissionsAsync = jest.fn();
const mockGetCurrentPositionAsync = jest.fn();

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: () => mockRequestForegroundPermissionsAsync(),
  getCurrentPositionAsync: (opts: unknown) => mockGetCurrentPositionAsync(opts),
  Accuracy: { Balanced: 3 },
  PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
}));

describe('useLocation', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await locationCache.clear();
    mockRequestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    mockGetCurrentPositionAsync.mockResolvedValue({
      coords: { latitude: 48.8606, longitude: 2.3376 },
    });
  });

  it('starts with idle status and null coordinates', () => {
    mockRequestForegroundPermissionsAsync.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useLocation());

    expect(result.current.latitude).toBeNull();
    expect(result.current.longitude).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('knows the position from the first render of the next page', async () => {
    const home = renderHook(() => useLocation());
    await waitFor(() => {
      expect(home.result.current.precision).toBe('fresh');
    });
    const seen: (number | null)[] = [];
    renderHook(() => {
      seen.push(useLocation().latitude);
    });

    expect(seen[0]).toBe(48.8606);
  });

  it('knows the saved position from the first render while the GPS is silent', async () => {
    mockGetCurrentPositionAsync.mockReturnValue(new Promise(() => undefined));
    await storage.setJSON('museum.lastKnownPosition.v1', {
      latitude: 38.7223,
      longitude: -9.1393,
      storedAt: Date.now(),
    });
    const home = renderHook(() => useLocation());
    await waitFor(() => {
      expect(home.result.current.precision).toBe('cached');
    });
    const seen: (number | null)[] = [];
    renderHook(() => {
      seen.push(useLocation().latitude);
    });

    expect(seen[0]).toBe(38.7223);
  });

  it('requests permission and fetches location on mount', async () => {
    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.latitude).toBe(48.8606);
    });

    expect(result.current.longitude).toBe(2.3376);
    expect(result.current.status).toBe('granted');
    expect(result.current.error).toBeNull();
  });

  it('sets status to denied when permission is not granted', async () => {
    mockRequestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.status).toBe('denied');
    });

    expect(result.current.latitude).toBeNull();
    expect(result.current.longitude).toBeNull();
  });

  it('sets error when getCurrentPositionAsync fails', async () => {
    mockGetCurrentPositionAsync.mockRejectedValue(new Error('Location unavailable'));

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.error).toBe('Unable to determine your location.');
    });
  });

  it('sets generic error message for non-Error exceptions', async () => {
    mockGetCurrentPositionAsync.mockRejectedValue('unknown failure');

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.error).toBe('Unable to determine your location.');
    });
  });

  it('does not update state after unmount (cancellation guard)', () => {
    let resolvePermission: ((val: { status: string }) => void) | undefined;
    mockRequestForegroundPermissionsAsync.mockReturnValue(
      new Promise<{ status: string }>((resolve) => {
        resolvePermission = resolve;
      }),
    );

    const { result, unmount } = renderHook(() => useLocation());

    unmount();

    if (!resolvePermission) throw new Error('Expected resolvePermission to be assigned');
    resolvePermission({ status: 'granted' });
  });

  it('transitions through requesting status', async () => {
    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.status).not.toBe('idle');
    });

    await waitFor(() => {
      expect(result.current.status).toBe('granted');
    });
  });

  it('sets error when requestForegroundPermissionsAsync throws', async () => {
    mockRequestForegroundPermissionsAsync.mockRejectedValue(new Error('Permission API crashed'));

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.error).toBe('Unable to determine your location.');
    });

    expect(result.current.latitude).toBeNull();
    expect(result.current.longitude).toBeNull();
  });

  it('sets status to denied for unexpected permission status value', async () => {
    mockRequestForegroundPermissionsAsync.mockResolvedValue({ status: 'undetermined' });

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.status).toBe('denied');
    });

    expect(result.current.latitude).toBeNull();
    expect(result.current.longitude).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it('stores NaN coordinates when position returns NaN values', async () => {
    mockGetCurrentPositionAsync.mockResolvedValue({
      coords: { latitude: NaN, longitude: NaN },
    });

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.status).toBe('granted');
    });

    expect(result.current.latitude).toBeNaN();
    expect(result.current.longitude).toBeNaN();
  });

  it('reports precision=fresh after a successful GPS fix', async () => {
    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.precision).toBe('fresh');
    });
  });

  it('hydrates from cache and reports precision=cached before GPS resolves', async () => {
    await locationCache.save({ latitude: 38.7223, longitude: -9.1393 });

    mockGetCurrentPositionAsync.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.precision).toBe('cached');
    });
    expect(result.current.latitude).toBe(38.7223);
    expect(result.current.longitude).toBe(-9.1393);
  });

  it('falls back to cached position and sets error=timeout when GPS exceeds timeout', async () => {
    jest.useFakeTimers();
    await locationCache.save({ latitude: 38.7223, longitude: -9.1393 });

    mockGetCurrentPositionAsync.mockReturnValue(new Promise(() => {}));

    const { result } = renderHook(() => useLocation());

    await act(async () => {
      await jest.advanceTimersByTimeAsync(8_500);
    });

    await waitFor(() => {
      expect(result.current.error).toBe('Location lookup timed out.');
    });
    expect(result.current.latitude).toBe(38.7223);
    expect(result.current.longitude).toBe(-9.1393);
    expect(result.current.precision).toBe('cached');

    jest.useRealTimers();
  });

  it('does not update state when unmounted during getCurrentPositionAsync', async () => {
    let resolvePosition:
      | ((val: { coords: { latitude: number; longitude: number } }) => void)
      | undefined;
    mockGetCurrentPositionAsync.mockReturnValue(
      new Promise<{ coords: { latitude: number; longitude: number } }>((resolve) => {
        resolvePosition = resolve;
      }),
    );

    const { result, unmount } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(result.current.status).toBe('granted');
    });

    unmount();

    if (!resolvePosition) throw new Error('Expected resolvePosition to be assigned');
    resolvePosition({ coords: { latitude: 48.86, longitude: 2.34 } });
  });
});
