import {
  sortByTime,
  mapApiMessageToUiMessage,
  buildOptimisticMessage,
  buildVisitSummary,
  bumpSuccessfulSend,
  formatLocation,
} from '@/features/chat/application/chatSessionLogic.pure';
import type { ChatUiMessage, ApiMessage } from '@/features/chat/application/chatSessionLogic.pure';

describe('sortByTime', () => {
  it('sorts messages by createdAt ascending', () => {
    const messages: ChatUiMessage[] = [
      { id: '3', role: 'user', text: 'third', createdAt: '2026-01-03T00:00:00Z', image: null },
      { id: '1', role: 'user', text: 'first', createdAt: '2026-01-01T00:00:00Z', image: null },
      {
        id: '2',
        role: 'assistant',
        text: 'second',
        createdAt: '2026-01-02T00:00:00Z',
        image: null,
      },
    ];

    const sorted = sortByTime(messages);

    expect(sorted[0]?.id).toBe('1');
    expect(sorted[1]?.id).toBe('2');
    expect(sorted[2]?.id).toBe('3');
  });

  it('does not mutate the original array', () => {
    const messages: ChatUiMessage[] = [
      { id: 'b', role: 'user', text: 'b', createdAt: '2026-01-02T00:00:00Z', image: null },
      { id: 'a', role: 'user', text: 'a', createdAt: '2026-01-01T00:00:00Z', image: null },
    ];

    const sorted = sortByTime(messages);

    expect(messages[0]?.id).toBe('b');
    expect(sorted[0]?.id).toBe('a');
  });

  it('handles empty array', () => {
    const sorted = sortByTime([]);
    expect(sorted).toStrictEqual([]);
  });

  it('handles single element', () => {
    const messages: ChatUiMessage[] = [
      { id: '1', role: 'user', text: 'only', createdAt: '2026-01-01T00:00:00Z', image: null },
    ];

    const sorted = sortByTime(messages);
    expect(sorted.length).toBe(1);
    expect(sorted[0]?.id).toBe('1');
  });
});

describe('mapApiMessageToUiMessage', () => {
  it('maps a full API message to UI format', () => {
    const apiMsg: ApiMessage = {
      id: 'msg-1',
      role: 'assistant',
      text: 'Hello',
      createdAt: '2026-01-01T12:00:00Z',
      imageRef: 'ref-abc',
      image: { url: 'https://example.com/img.jpg', expiresAt: '2026-01-02T00:00:00Z' },
      metadata: { detectedArtwork: { title: 'Mona Lisa' } },
    };

    const uiMsg = mapApiMessageToUiMessage(apiMsg);

    expect(uiMsg.id).toBe('msg-1');
    expect(uiMsg.role).toBe('assistant');
    expect(uiMsg.text).toBe('Hello');
    expect(uiMsg.createdAt).toBe('2026-01-01T12:00:00Z');
    expect(uiMsg.imageRef).toBe('ref-abc');
    expect(uiMsg.image).toStrictEqual({
      url: 'https://example.com/img.jpg',
      expiresAt: '2026-01-02T00:00:00Z',
    });
    expect(uiMsg.metadata).toStrictEqual({ detectedArtwork: { title: 'Mona Lisa' } });
  });

  it('defaults text to empty string when undefined', () => {
    const apiMsg: ApiMessage = {
      id: 'msg-2',
      role: 'user',
      createdAt: '2026-01-01T00:00:00Z',
    };

    const uiMsg = mapApiMessageToUiMessage(apiMsg);
    expect(uiMsg.text).toBe('');
  });

  it('defaults image and metadata to null when missing', () => {
    const apiMsg: ApiMessage = {
      id: 'msg-3',
      role: 'system',
      text: 'Welcome',
      createdAt: '2026-01-01T00:00:00Z',
    };

    const uiMsg = mapApiMessageToUiMessage(apiMsg);
    expect(uiMsg.image).toBeNull();
    expect(uiMsg.metadata).toBeNull();
  });
});

describe('buildOptimisticMessage', () => {
  it('builds a user message with trimmed text', () => {
    const msg = buildOptimisticMessage({ text: '  Hello world  ' });

    expect(msg.role).toBe('user');
    expect(msg.text).toBe('Hello world');
    expect(msg.id.endsWith('-user')).toBe(true);
    expect(msg.image).toBeNull();
  });

  it('uses default image fallback when text is empty and imageUri is provided', () => {
    const msg = buildOptimisticMessage({ text: '', imageUri: 'file:///photo.jpg' });

    expect(msg.text).toBe('Image sent');
    expect(msg.image).toStrictEqual({ url: 'file:///photo.jpg', expiresAt: '' });
  });

  it('uses custom image fallback label when provided (i18n injection)', () => {
    const msg = buildOptimisticMessage({
      imageUri: 'file:///photo.jpg',
      imageFallbackLabel: 'Image envoyée',
    });
    expect(msg.text).toBe('Image envoyée');
  });

  it('uses default audio fallback when hasAudio is true and text is empty', () => {
    const msg = buildOptimisticMessage({ hasAudio: true });

    expect(msg.text).toBe('Voice message');
    expect(msg.image).toBeNull();
  });

  it('uses custom audio fallback label when provided (i18n injection)', () => {
    const msg = buildOptimisticMessage({
      hasAudio: true,
      audioFallbackLabel: 'Message vocal',
    });
    expect(msg.text).toBe('Message vocal');
  });

  it('prefers text over audio fallback when both provided', () => {
    const msg = buildOptimisticMessage({ text: 'transcript', hasAudio: true });

    expect(msg.text).toBe('transcript');
  });

  it('prefers voice over image fallback when both present and no text', () => {
    const msg = buildOptimisticMessage({
      imageUri: 'file://x.jpg',
      hasAudio: true,
    });

    expect(msg.text).toBe('Voice message');
  });

  it('uses empty string when no text, no image, no audio', () => {
    const msg = buildOptimisticMessage({});

    expect(msg.text).toBe('');
  });

  it('uses a custom id when provided (e.g. offline queued id)', () => {
    const msg = buildOptimisticMessage({ text: 'hi', id: 'queued-42' });

    expect(msg.id).toBe('queued-42');
  });

  it('defaults to a timestamped id ending with -user', () => {
    const msg = buildOptimisticMessage({ text: 'hi' });

    expect(msg.id.endsWith('-user')).toBe(true);
  });

  it('sets createdAt to a valid ISO date string', () => {
    const before = new Date().toISOString();
    const msg = buildOptimisticMessage({ text: 'test' });
    const after = new Date().toISOString();

    expect(msg.createdAt >= before).toBe(true);
    expect(msg.createdAt <= after).toBe(true);
  });

  it('preserves sendFailed as undefined (not set) on optimistic message', () => {
    const msg = buildOptimisticMessage({ text: 'hello' });

    expect(msg.sendFailed).toBeUndefined();
  });

  it('returns image fallback when whitespace-only text is provided with imageUri', () => {
    const msg = buildOptimisticMessage({ text: '   ', imageUri: 'file://x.jpg' });

    expect(msg.text).toBe('Image sent');
  });
});

describe('bumpSuccessfulSend', () => {
  it('increments the ref counter', () => {
    const ref = { current: 0 };
    bumpSuccessfulSend(ref);
    expect(ref.current).toBe(1);
  });

  it('returns true exactly on threshold crossing (default 3)', () => {
    const ref = { current: 0 };
    expect(bumpSuccessfulSend(ref)).toBe(false);
    expect(bumpSuccessfulSend(ref)).toBe(false);
    expect(bumpSuccessfulSend(ref)).toBe(true);
    expect(bumpSuccessfulSend(ref)).toBe(false);
  });

  it('respects a custom threshold', () => {
    const ref = { current: 0 };
    expect(bumpSuccessfulSend(ref, 1)).toBe(true);
    expect(bumpSuccessfulSend(ref, 1)).toBe(false);
  });
});

describe('formatLocation', () => {
  it('returns undefined when latitude is null', () => {
    expect(formatLocation(null, 2.3)).toBeUndefined();
  });

  it('returns undefined when longitude is null', () => {
    expect(formatLocation(48.8, null)).toBeUndefined();
  });

  it('returns undefined when both are undefined', () => {
    expect(formatLocation(undefined, undefined)).toBeUndefined();
  });

  it('formats "lat:LAT,lng:LNG" when both coordinates present', () => {
    expect(formatLocation(48.8566, 2.3522)).toBe('lat:48.8566,lng:2.3522');
  });

  it('accepts zero coordinates (equator / prime meridian)', () => {
    expect(formatLocation(0, 0)).toBe('lat:0,lng:0');
  });
});

describe('buildVisitSummary', () => {
  it('returns empty summary for empty messages', () => {
    const summary = buildVisitSummary([], null);

    expect(summary.artworks.length).toBe(0);
    expect(summary.roomsVisited.length).toBe(0);
    expect(summary.messageCount).toBe(0);
    expect(summary.expertiseLevel).toBeNull();
    expect(summary.museumName).toBeNull();
  });

  it('uses sessionTitle as museumName fallback when no museum in metadata', () => {
    const messages: ChatUiMessage[] = [
      { id: '1', role: 'user', text: 'hello', createdAt: '2026-01-01T10:00:00Z', image: null },
    ];

    const summary = buildVisitSummary(messages, 'Louvre Visit');

    expect(summary.museumName).toBe('Louvre Visit');
  });

  it('extracts artworks from assistant messages with detectedArtwork', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'user',
        text: 'what is this?',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
      },
      {
        id: '2',
        role: 'assistant',
        text: 'This is the Mona Lisa.',
        createdAt: '2026-01-01T10:01:00Z',
        image: null,
        metadata: {
          detectedArtwork: {
            title: 'Mona Lisa',
            artist: 'Leonardo da Vinci',
            room: 'Room 711',
            museum: 'Louvre',
          },
        },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.artworks.length).toBe(1);
    expect(summary.artworks[0]?.title).toBe('Mona Lisa');
    expect(summary.artworks[0]?.artist).toBe('Leonardo da Vinci');
    expect(summary.artworks[0]?.room).toBe('Room 711');
    expect(summary.museumName).toBe('Louvre');
  });

  it('deduplicates artworks with the same title', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'assistant',
        text: 'First mention',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Starry Night', artist: 'Van Gogh' } },
      },
      {
        id: '2',
        role: 'assistant',
        text: 'Second mention',
        createdAt: '2026-01-01T10:05:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Starry Night', artist: 'Van Gogh' } },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.artworks.length).toBe(1);
    expect(summary.artworks[0]?.title).toBe('Starry Night');
  });

  it('extracts imageUrl from enriched images', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'assistant',
        text: 'A painting.',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
        metadata: {
          detectedArtwork: { title: 'Water Lilies', artist: 'Monet' },
          images: [
            {
              url: 'https://img.example.com/full.jpg',
              thumbnailUrl: 'https://img.example.com/thumb.jpg',
              caption: 'Water Lilies',
              source: 'wikidata' as const,
              score: 0.9,
            },
          ],
        },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.artworks[0]?.imageUrl).toBe('https://img.example.com/thumb.jpg');
  });

  it('falls back to url when thumbnailUrl is missing from enriched images', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'assistant',
        text: 'A painting.',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
        metadata: {
          detectedArtwork: { title: 'Impression Sunrise', artist: 'Monet' },
          images: [
            {
              url: 'https://img.example.com/full.jpg',
              caption: 'Sunrise',
              source: 'unsplash' as const,
              score: 0.8,
            } as any,
          ],
        },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.artworks[0]?.imageUrl).toBe('https://img.example.com/full.jpg');
  });

  it('calculates duration correctly', () => {
    const messages: ChatUiMessage[] = [
      { id: '1', role: 'user', text: 'start', createdAt: '2026-01-01T10:00:00Z', image: null },
      { id: '2', role: 'assistant', text: 'reply', createdAt: '2026-01-01T10:30:00Z', image: null },
      { id: '3', role: 'user', text: 'end', createdAt: '2026-01-01T11:00:00Z', image: null },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.duration.startedAt).toBe('2026-01-01T10:00:00Z');
    expect(summary.duration.endedAt).toBe('2026-01-01T11:00:00Z');
    expect(summary.duration.minutes).toBe(60);
    expect(summary.messageCount).toBe(3);
  });

  it('collects unique rooms visited', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'assistant',
        text: 'In Room A.',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Art 1', room: 'Room A' } },
      },
      {
        id: '2',
        role: 'assistant',
        text: 'In Room B.',
        createdAt: '2026-01-01T10:05:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Art 2', room: 'Room B' } },
      },
      {
        id: '3',
        role: 'assistant',
        text: 'Back in Room A.',
        createdAt: '2026-01-01T10:10:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Art 3', room: 'Room A' } },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.roomsVisited.length).toBe(2);
    expect(summary.roomsVisited.includes('Room A')).toBe(true);
    expect(summary.roomsVisited.includes('Room B')).toBe(true);
  });

  it('tracks last expertise signal', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'assistant',
        text: 'Basic info.',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
        metadata: { expertiseSignal: 'beginner' },
      },
      {
        id: '2',
        role: 'assistant',
        text: 'Advanced info.',
        createdAt: '2026-01-01T10:05:00Z',
        image: null,
        metadata: { expertiseSignal: 'expert' },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.expertiseLevel).toBe('expert');
  });

  it('ignores user messages when extracting metadata', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'user',
        text: 'question',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Should be ignored' } },
      },
      {
        id: '2',
        role: 'assistant',
        text: 'answer',
        createdAt: '2026-01-01T10:01:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Actual Art' } },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.artworks.length).toBe(1);
    expect(summary.artworks[0]?.title).toBe('Actual Art');
  });

  it('skips assistant messages without metadata', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'assistant',
        text: 'generic reply',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
      },
      {
        id: '2',
        role: 'assistant',
        text: 'specific reply',
        createdAt: '2026-01-01T10:01:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'The Thinker', artist: 'Rodin' } },
      },
    ];

    const summary = buildVisitSummary(messages, null);

    expect(summary.artworks.length).toBe(1);
    expect(summary.artworks[0]?.title).toBe('The Thinker');
  });

  it('uses first museum name found when multiple are present', () => {
    const messages: ChatUiMessage[] = [
      {
        id: '1',
        role: 'assistant',
        text: 'first',
        createdAt: '2026-01-01T10:00:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Art A', museum: 'Louvre' } },
      },
      {
        id: '2',
        role: 'assistant',
        text: 'second',
        createdAt: '2026-01-01T10:05:00Z',
        image: null,
        metadata: { detectedArtwork: { title: 'Art B', museum: 'Orsay' } },
      },
    ];

    const summary = buildVisitSummary(messages, 'Default Title');

    expect(summary.museumName).toBe('Louvre');
  });
});
