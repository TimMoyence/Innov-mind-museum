import '../helpers/test-utils';
import { render, screen } from '../helpers/render-chat-screen';

import { makeAssistantMessage } from '../helpers/factories';
import { ChatMessageList } from '@/features/chat/ui/ChatMessageList';

jest.mock('@/features/chat/infrastructure/chatApi', () => ({
  chatApi: { setMessageFeedback: jest.fn() },
}));

jest.mock('@/features/chat/application/useTextToSpeech', () => ({
  useTextToSpeech: () => ({
    isPlaying: false,
    isLoading: false,
    activeMessageId: null,
    failedMessageId: null,
    skippedLowDataMessageId: null,
    togglePlayback: jest.fn(),
    stopPlayback: jest.fn(),
  }),
}));

describe('M9 · aucune relance automatique sous une réponse', () => {
  it('M9 · une réponse ancienne qui portait une relance ne l’affiche plus, les pistes restent', () => {
    const stored = makeAssistantMessage();
    const storedMetadata = {
      suggestedFollowUp: 'Who designed the Pont de Pierre?',
      recommendations: ['Bory et les ponts de Bordeaux'],
    };

    render(
      <ChatMessageList
        messages={[{ ...stored, metadata: storedMetadata }]}
        isSending={false}
        locale="fr"
        onRecommendationPress={jest.fn()}
        onCamera={jest.fn()}
        onImageError={jest.fn()}
        onReport={jest.fn()}
      />,
    );

    expect(screen.getByText('Bory et les ponts de Bordeaux')).toBeTruthy();
    expect(screen.queryByText('Who designed the Pont de Pierre?')).toBeNull();
  });
});
