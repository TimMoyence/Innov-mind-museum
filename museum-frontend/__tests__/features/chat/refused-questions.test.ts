import { act, renderHook, waitFor } from '@testing-library/react-native';

import { makeAppError, makeChatUiMessage, makeQueuedMessage } from '@/__tests__/helpers/factories';

const mockDeleteFile = jest.fn((_uri: string) => Promise.resolve());
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  getInfoAsync: () => Promise.resolve({ exists: true }),
  deleteAsync: (uri: string) => mockDeleteFile(uri),
}));

const mockPostMessage = jest.fn();
jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: {
    postMessage: (params: unknown) => mockPostMessage(params) as unknown,
    getSession: () => Promise.reject(new Error('unused')),
  },
}));

jest.mock('@/features/auth/application/useBiometricAuth', () => ({
  useBiometricAuth: () => ({
    isAvailable: true,
    biometricLabel: 'Face ID',
    authenticate: jest.fn(),
  }),
}));
jest.mock('@/features/auth/infrastructure/biometricStore', () => ({
  getBiometricEnabled: () => Promise.resolve(true),
}));
jest.mock('@/features/auth/infrastructure/authTokenStore', () => ({
  authStorage: { getRefreshToken: () => Promise.resolve('stored') },
  getAccessToken: () => '',
}));
jest.mock('@/features/auth/infrastructure/authSessionService', () => ({ authSessionService: {} }));
jest.mock('@/features/auth/infrastructure/authApi', () => ({ authService: {} }));
jest.mock('@/features/auth/infrastructure/guestTrialStore', () => ({ guestTrialStore: {} }));

import { useSession, type SessionKind } from '@/features/auth/application/session';
import { useFaceIdSessionRestore } from '@/features/auth/application/useFaceIdSessionRestore';
import {
  dropRefusedQuestion,
  dropRefusedQuestionsOf,
  isRefusedQuestion,
  keepRefusedQuestion,
  useRefusedQuestionsStore,
  withRefusedQuestions,
} from '@/features/chat/application/refusedQuestions';
import { toCompareImage } from '@/features/chat/application/useCompareImagePicker';
import { useMessageRetry } from '@/features/chat/application/useMessageRetry';
import { useOfflineSync } from '@/features/chat/application/useOfflineSync';
import { forgetAcceptedPreferences } from '@/features/settings/infrastructure/accountPreference';

const OFFLINE_PHOTO = 'file:///docs/offline-images/img-1.jpg';
const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();
const photoMessage = (id: string, url: string) =>
  makeChatUiMessage({ id, createdAt: at(1), image: { url, expiresAt: '' } });

describe('les questions refusées par un essai', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useRefusedQuestionsStore.setState({ questions: [] });
  });

  it('go back into their own conversation, once and in order', () => {
    const [before, after] = [
      makeChatUiMessage({ id: 'before', createdAt: at(0) }),
      makeChatUiMessage({ id: 'after', createdAt: at(2) }),
    ];
    const refused = photoMessage('refused', 'file:///a.jpg');
    keepRefusedQuestion('c1', refused);

    const shown = withRefusedQuestions('c1', [before, refused, after]);
    expect(shown.map(({ id, sendFailed }) => [id, sendFailed ?? false])).toEqual([
      ['before', false],
      ['refused', true],
      ['after', false],
    ]);
    expect(withRefusedQuestions('c2', [before])).toEqual([before]);

    dropRefusedQuestion('refused');
    expect(withRefusedQuestions('c1', [before])).toEqual([before]);
  });

  it('leave with the conversation that is deleted', async () => {
    keepRefusedQuestion('c1', photoMessage('gone', OFFLINE_PHOTO));
    keepRefusedQuestion('c2', photoMessage('kept', 'file:///a.jpg'));
    expect(isRefusedQuestion('gone')).toBe(true);

    dropRefusedQuestionsOf('c1');

    expect(isRefusedQuestion('gone')).toBe(false);
    expect(isRefusedQuestion('kept')).toBe(true);
    await waitFor(() => {
      expect(mockDeleteFile).toHaveBeenCalledWith(OFFLINE_PHOTO);
    });
  });

  it('stay with the visitor who signs in, and leave with their photos otherwise', async () => {
    keepRefusedQuestion('c1', photoMessage('refused', OFFLINE_PHOTO));
    forgetAcceptedPreferences(true);
    expect(useRefusedQuestionsStore.getState().questions).toHaveLength(1);
    expect(mockDeleteFile).not.toHaveBeenCalled();

    forgetAcceptedPreferences();
    expect(useRefusedQuestionsStore.getState().questions).toEqual([]);
    await waitFor(() => {
      expect(mockDeleteFile).toHaveBeenCalledWith(OFFLINE_PHOTO);
    });
  });

  it.each([
    [
      'the trial',
      { kind: 'Forbidden' as const, status: 403, code: 'GUEST_LIMIT_REACHED' },
      true,
      1,
    ],
    ['the server', { kind: 'Validation' as const, status: 400, code: 'BAD_REQUEST' }, false, 0],
  ])('keep an offline photo when %s refuses it: %#', async (_who, error, keepsPhoto, kept) => {
    mockPostMessage.mockRejectedValue(makeAppError(error));
    let queue = [makeQueuedMessage({ sessionId: 'c1', text: undefined, imageUri: OFFLINE_PHOTO })];
    const dequeue = jest.fn(() => {
      queue = [];
    });
    renderHook(() =>
      useOfflineSync({
        sessionId: 'c2',
        isConnected: true,
        isSending: false,
        museumMode: true,
        guideLevel: 'beginner',
        locale: 'fr-FR',
        peek: () => queue[0],
        isQueued: () => false,
        dequeue,
        setMessages: jest.fn(),
        retry: (send) => send(),
      }),
    );
    await waitFor(() => {
      expect(dequeue).toHaveBeenCalledWith({ keepsPhoto });
    });

    const { questions } = useRefusedQuestionsStore.getState();
    expect(questions).toHaveLength(kept);
    expect(questions.map(({ sessionId, message }) => [sessionId, message.image?.url])).toEqual(
      kept ? [['c1', OFFLINE_PHOTO]] : [],
    );
  });

  it('go again the way they were sent', () => {
    const spies = {
      dropRefusedMessage: jest.fn(),
      retryMessage: jest.fn(),
    };
    const trigger = jest.fn((_image: unknown, onSent?: () => void) => {
      sent = onSent ?? sent;
    });
    let sent: () => void = () => undefined;
    const { result, rerender } = renderHook(
      ({ isPending }: { isPending: boolean }) =>
        useMessageRetry({ ...spies, compare: { trigger, isPending } }),
      { initialProps: { isPending: false } },
    );
    const photo = photoMessage('photo', 'file:///a.jpg');
    result.current(photo);
    expect(spies.retryMessage).toHaveBeenCalledWith(photo);
    expect(trigger).not.toHaveBeenCalled();

    const comparison = { ...photoMessage('compare', 'file:///b.png'), isComparison: true };
    result.current(comparison);
    expect(spies.retryMessage).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveBeenCalledWith(toCompareImage('file:///b.png'), expect.any(Function));
    expect(spies.dropRefusedMessage).not.toHaveBeenCalled();
    sent();
    expect(spies.dropRefusedMessage).toHaveBeenCalledWith(comparison);
    rerender({ isPending: true });
    result.current(comparison);
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(toCompareImage('file:///b.png')).toEqual({
      uri: 'file:///b.png',
      name: 'b.png',
      type: 'image/png',
    });
  });
});

describe('Face ID', () => {
  it.each([
    ['guest', false],
    ['account', true],
  ] as [SessionKind, boolean][])('offers to restore a %s session: %s', async (kind, expected) => {
    act(() => {
      useSession.setState({ kind });
    });
    const { result } = renderHook(() => useFaceIdSessionRestore());
    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });
    expect(result.current.canRestore).toBe(expected);
  });
});
