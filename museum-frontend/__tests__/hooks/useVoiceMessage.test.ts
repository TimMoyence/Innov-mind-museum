import { act, renderHook } from '@testing-library/react-native';

import { useVoiceMessage } from '@/features/chat/application/useVoiceMessage';

const mockRecorder = {
  phase: 'idle',
  readStatus: jest.fn(),
  startRecording: jest.fn(),
  finishRecording: jest.fn(),
  cancelRecording: jest.fn(),
};
jest.mock('@/features/chat/application/useAudioRecorder', () => ({
  useAudioRecorder: () => mockRecorder,
}));

const mockDisclosure = {
  shouldShowDisclosure: false,
  isAcknowledged: true,
  acknowledge: jest.fn(),
};
jest.mock('@/features/chat/hooks/useVoiceDisclosure', () => ({
  useVoiceDisclosure: () => mockDisclosure,
}));

const openSheet = jest.fn();
const sendMessage = jest.fn();
const openVoice = (isAiBlocked = false) =>
  renderHook(
    (props: { isAiBlocked: boolean }) =>
      useVoiceMessage({ sessionId: 's1', locale: 'fr-FR', openSheet, sendMessage, ...props }),
    { initialProps: { isAiBlocked } },
  );
const request = (voice: ReturnType<typeof openVoice>['result']) =>
  act(async () => {
    voice.current.requestVoice();
    await Promise.resolve();
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockRecorder.startRecording.mockResolvedValue(undefined);
  sendMessage.mockResolvedValue(true);
  Object.assign(mockDisclosure, { shouldShowDisclosure: false, isAcknowledged: true });
});

describe('useVoiceMessage', () => {
  it('never records without a request', () => {
    openVoice();
    expect(mockRecorder.startRecording).not.toHaveBeenCalled();
  });

  it('keeps the request until the AI consent is known, then records once', async () => {
    const { result, rerender } = openVoice(true);
    await request(result);
    expect(mockRecorder.startRecording).not.toHaveBeenCalled();

    await act(async () => {
      rerender({ isAiBlocked: false });
      await Promise.resolve();
    });
    rerender({ isAiBlocked: true });
    rerender({ isAiBlocked: false });
    expect(mockRecorder.startRecording).toHaveBeenCalledTimes(1);
  });

  it('shows the voice notice before any recording', async () => {
    Object.assign(mockDisclosure, { shouldShowDisclosure: true, isAcknowledged: false });
    const { result } = openVoice();
    await request(result);
    expect(openSheet).toHaveBeenCalledWith(
      'voice-intro',
      expect.objectContaining({ locale: 'fr-FR' }),
    );
    expect(mockRecorder.startRecording).not.toHaveBeenCalled();
  });

  it.each([
    ['sends the recording', { audioUri: 'file:///voice.m4a' }, 1],
    ['sends nothing when the recording was lost', null, 0],
  ])('%s', async (_case, clip, sent) => {
    mockRecorder.finishRecording.mockResolvedValue(clip);
    const { result } = openVoice();
    await act(() => result.current.sendVoice());
    expect(sendMessage).toHaveBeenCalledTimes(sent);
    if (clip) expect(sendMessage).toHaveBeenCalledWith(clip);
  });
});
