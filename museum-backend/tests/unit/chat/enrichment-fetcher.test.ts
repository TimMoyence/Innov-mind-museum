jest.mock('@shared/logger/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

import { extractSearchTerm } from '@modules/chat/useCase/enrichment/enrichment-fetcher';

describe('extractSearchTerm', () => {
  it('returns the last assistant detectedArtwork.title when present', () => {
    const history = [
      { role: 'user', metadata: null },
      { role: 'assistant', metadata: { detectedArtwork: { title: 'Mona Lisa' } } },
      { role: 'user', metadata: null },
    ];
    expect(extractSearchTerm(history, 'unrelated input')).toBe('Mona Lisa');
  });

  it('falls back to inputText only when length ≥3 words and no detected title in history', () => {
    expect(extractSearchTerm([], 'tell me about Monet')).toBe('tell me about Monet');
    expect(extractSearchTerm([], 'two words')).toBeNull();
  });

  it('returns null when neither history detection nor input text qualifies', () => {
    expect(extractSearchTerm([], 'one')).toBeNull();
    expect(extractSearchTerm([], undefined)).toBeNull();
  });
});
