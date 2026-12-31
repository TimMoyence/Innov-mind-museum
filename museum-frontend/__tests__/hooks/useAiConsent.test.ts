import '@/__tests__/helpers/test-utils';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useAiConsent, clearConsentAcceptedFlag } from '@/features/chat/application/useAiConsent';
import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';

const mockReadAccepted = jest.fn<Promise<string | null>, []>();
const mockSetAccepted = jest.fn<Promise<void>, []>();
const mockClearAccepted = jest.fn<Promise<void>, []>();

jest.mock('@/features/chat/infrastructure/consentStorageService', () => ({
  consentStorageService: {
    readAccepted: () => mockReadAccepted(),
    setAccepted: () => mockSetAccepted(),
    clearAccepted: () => mockClearAccepted(),
  },
  clearConsentAcceptedFlag: () => mockClearAccepted(),
}));

const mockListConsents = jest.fn<Promise<{ scope: string; revokedAt: string | null }[]>, []>();
const mockGrantConsentScope = jest.fn<Promise<void>, [string]>();
const mockRevokeConsentScope = jest.fn<Promise<void>, [string]>();
jest.mock('@/features/chat/infrastructure/consentApi', () => ({
  consentApi: {
    list: () => mockListConsents(),
    grant: (scope: string) => mockGrantConsentScope(scope),
    revoke: (scope: string) => mockRevokeConsentScope(scope),
  },
}));

const mockSentryCapture: jest.Mock = require('@sentry/react-native').captureException;

describe('useAiConsent', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReadAccepted.mockResolvedValue(null);
    mockSetAccepted.mockResolvedValue(undefined);
    mockClearAccepted.mockResolvedValue(undefined);
    mockListConsents.mockResolvedValue([]);
    mockGrantConsentScope.mockResolvedValue(undefined);
    mockRevokeConsentScope.mockResolvedValue(undefined);
  });

  it('shows consent modal when no consent is stored', async () => {
    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    expect(result.current.showAiConsent).toBe(true);
  });

  it('hides consent modal when consent was previously accepted', async () => {
    mockReadAccepted.mockResolvedValue('true');

    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    expect(result.current.showAiConsent).toBe(false);
  });

  it('persists consent and hides modal on accept', async () => {
    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    expect(result.current.showAiConsent).toBe(true);

    await act(async () => {
      await result.current.acceptAiConsent();
    });

    expect(mockSetAccepted).toHaveBeenCalledTimes(1);
    expect(result.current.showAiConsent).toBe(false);
  });

  it('still hides modal even when persistence fails', async () => {
    mockSetAccepted.mockResolvedValue(undefined);

    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    await act(async () => {
      await result.current.acceptAiConsent();
    });

    expect(result.current.showAiConsent).toBe(false);
  });

  it('re-shows modal on recheck when consent is not stored', async () => {
    mockReadAccepted.mockResolvedValue('true');

    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    expect(result.current.showAiConsent).toBe(false);

    mockReadAccepted.mockResolvedValue(null);

    await act(async () => {
      result.current.recheckConsent();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.showAiConsent).toBe(true);
    });
  });

  it('keeps modal hidden on recheck when consent is stored', async () => {
    mockReadAccepted.mockResolvedValue('true');

    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    await act(async () => {
      result.current.recheckConsent();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(mockReadAccepted).toHaveBeenCalledTimes(2);
    });

    expect(result.current.showAiConsent).toBe(false);
  });

  it('shows consent modal when storage read fails', async () => {
    mockReadAccepted.mockRejectedValue(new Error('Storage read failed'));

    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    expect(result.current.showAiConsent).toBe(true);
  });

  it('POSTs each granted scope to BE on scoped acceptance', async () => {
    const { result } = renderHook(() => useAiConsent());

    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    await act(async () => {
      await result.current.acceptAiConsent([
        'third_party_ai_text_openai',
        'third_party_ai_image_openai',
      ]);
    });

    expect(mockGrantConsentScope).toHaveBeenCalledTimes(2);
    expect(mockGrantConsentScope).toHaveBeenNthCalledWith(1, 'third_party_ai_text_openai');
    expect(mockGrantConsentScope).toHaveBeenNthCalledWith(2, 'third_party_ai_image_openai');
    expect(mockSetAccepted).toHaveBeenCalled();
    expect(result.current.showAiConsent).toBe(false);
  });

  it('ACCORD-APP-1 · un accord refusé part dans Sentry, laisse passer les suivants et sera redemandé', async () => {
    mockGrantConsentScope
      .mockImplementationOnce(() => Promise.reject(new Error('Network down')))
      .mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useAiConsent());
    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    await act(async () => {
      await result.current.acceptAiConsent([
        'third_party_ai_text_openai',
        'third_party_ai_image_openai',
      ]);
    });

    expect(mockGrantConsentScope).toHaveBeenCalledTimes(2);
    expect(mockSentryCapture).toHaveBeenCalledTimes(1);
    expect(mockSentryCapture).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        tags: expect.objectContaining({
          flow: 'consent.grant',
          scope: 'third_party_ai_text_openai',
        }),
      }),
    );
    expect(mockSetAccepted).not.toHaveBeenCalled();
    expect(result.current.showAiConsent).toBe(false);

    act(() => {
      result.current.recheckConsent();
    });
    await waitFor(() => {
      expect(result.current.showAiConsent).toBe(true);
    });
  });

  describe('ACCORD-APP-2 · le serveur finit avec exactement le choix du visiteur', () => {
    const CHOICE = ['third_party_ai_text_openai', 'location_coarse_to_llm'] as const;
    const acceptChoice = async () => {
      const { result } = renderHook(() => useAiConsent());
      await waitFor(() => {
        expect(result.current.consentResolved).toBe(true);
      });
      await act(async () => {
        await result.current.acceptAiConsent(CHOICE);
      });
      expect(mockGrantConsentScope.mock.calls).toEqual(CHOICE.map((scope) => [scope]));
      expect(result.current.showAiConsent).toBe(false);
    };

    it('ACCORD-APP-2 · retire une seule fois un accord encore actif et non choisi', async () => {
      mockListConsents.mockResolvedValue([
        { scope: 'location_to_llm', revokedAt: null },
        { scope: 'location_to_llm', revokedAt: null },
        { scope: 'third_party_ai_text_openai', revokedAt: null },
        { scope: 'third_party_ai_audio_openai', revokedAt: '2026-12-30T10:00:00.000Z' },
        { scope: 'analytics', revokedAt: null },
      ]);
      await acceptChoice();
      expect(mockRevokeConsentScope.mock.calls).toEqual([['location_to_llm']]);
      expect(mockSetAccepted).toHaveBeenCalledTimes(1);
    });

    it('ACCORD-APP-2 · un retrait refusé laisse passer les accords et sera redemandé', async () => {
      mockListConsents.mockResolvedValue([{ scope: 'location_to_llm', revokedAt: null }]);
      mockRevokeConsentScope.mockRejectedValue(new Error('Network down'));
      await acceptChoice();
      expect(mockSentryCapture).toHaveBeenCalledTimes(1);
      expect(mockSetAccepted).not.toHaveBeenCalled();
    });

    it('ACCORD-APP-2 · une liste illisible laisse passer les accords et sera redemandée', async () => {
      mockListConsents.mockRejectedValue(new Error('Network down'));
      await acceptChoice();
      expect(mockSentryCapture).toHaveBeenCalledTimes(1);
      expect(mockRevokeConsentScope).not.toHaveBeenCalled();
      expect(mockSetAccepted).not.toHaveBeenCalled();
    });
  });

  it('ACCORD-APP-3 · un changement de compte arrête les envois et ne mémorise rien', async () => {
    mockGrantConsentScope.mockImplementationOnce(() => {
      forgetAcceptedPreferences();
      return Promise.resolve();
    });
    const { result } = renderHook(() => useAiConsent());
    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    await act(async () => {
      await result.current.acceptAiConsent([
        'third_party_ai_text_openai',
        'third_party_ai_image_openai',
      ]);
    });

    expect(mockGrantConsentScope.mock.calls).toEqual([['third_party_ai_text_openai']]);
    expect(mockSetAccepted).not.toHaveBeenCalled();
  });

  it('skips BE round-trips entirely on legacy back-compat acceptAiConsent() call', async () => {
    const { result } = renderHook(() => useAiConsent());
    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    await act(async () => {
      await result.current.acceptAiConsent();
    });

    expect(mockGrantConsentScope).not.toHaveBeenCalled();
    expect(mockSentryCapture).not.toHaveBeenCalled();
    expect(mockSetAccepted).toHaveBeenCalled();
  });

  it('skips BE round-trips when scopes array is empty', async () => {
    const { result } = renderHook(() => useAiConsent());
    await waitFor(() => {
      expect(result.current.consentResolved).toBe(true);
    });

    await act(async () => {
      await result.current.acceptAiConsent([]);
    });

    expect(mockGrantConsentScope).not.toHaveBeenCalled();
  });

  it('clearConsentAcceptedFlag delegates to consentStorageService.clearAccepted (R6/AC-B8-1)', async () => {
    await clearConsentAcceptedFlag();
    expect(mockClearAccepted).toHaveBeenCalledTimes(1);
  });
});
