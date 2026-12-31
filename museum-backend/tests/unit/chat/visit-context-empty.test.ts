import {
  buildVisitContextPromptBlock,
  emptyContext,
  updateVisitContext,
} from '@modules/chat/useCase/session/visit-context';

describe('emptyContext', () => {
  it('starts a visit with nothing to tell the model', () => {
    const context = emptyContext();

    expect(context).toMatchObject({
      museumConfidence: 0,
      artworksDiscussed: [],
      roomsVisited: [],
      detectedExpertise: 'beginner',
      expertiseSignals: 0,
    });
    expect(buildVisitContextPromptBlock(context)).toBe('');
  });

  it('never shares its lists between two visits', () => {
    const first = emptyContext();
    first.roomsVisited.push('Room 1');
    first.artworksDiscussed.push({ title: 'A', messageId: 'message-0', discussedAt: '' });

    for (const next of [emptyContext(), updateVisitContext(null, {}, 'message-1')]) {
      expect(next).toMatchObject({ roomsVisited: [], artworksDiscussed: [] });
    }
  });
});
