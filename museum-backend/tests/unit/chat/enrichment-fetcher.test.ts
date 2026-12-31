jest.mock('@shared/logger/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

import {
  extractSearchTerm,
  extractSourceQuery,
} from '@modules/chat/useCase/enrichment/enrichment-fetcher';

describe('extractSearchTerm', () => {
  it('returns the last assistant detectedArtwork.title when present', () => {
    expect(extractSearchTerm({ title: 'Mona Lisa' }, 'unrelated input')).toBe('Mona Lisa');
  });

  it('falls back to inputText only when length ≥3 words and no detected title in history', () => {
    expect(extractSearchTerm(undefined, 'tell me about Monet')).toBe('tell me about Monet');
    expect(extractSearchTerm(undefined, 'two words')).toBeNull();
  });

  it('returns null when neither history detection nor input text qualifies', () => {
    expect(extractSearchTerm(undefined, 'one')).toBeNull();
    expect(extractSearchTerm(undefined)).toBeNull();
    expect(extractSearchTerm({ unrecognisedIn: 'photo' }, 'tell me about Monet')).toBeNull();
  });
});

describe('extractSourceQuery', () => {
  it('cherche le titre, puis l’artiste, puis la question', () => {
    expect(extractSourceQuery({ title: 'Mona Lisa', artist: 'Léonard' }, 'Qui est-ce ?')).toBe(
      'Mona Lisa Léonard Qui est-ce ?',
    );
  });

  it('se passe de l’artiste quand il est inconnu', () => {
    expect(extractSourceQuery({ title: 'Mona Lisa' }, 'Qui ?')).toBe('Mona Lisa Qui ?');
  });

  it('ne cherche rien quand la dernière photo n’est pas reconnue', () => {
    expect(extractSourceQuery({ unrecognisedIn: 'photo' }, 'Qui ?')).toBeNull();
  });

  it('ne cherche rien sans question', () => {
    expect(extractSourceQuery({ title: 'Mona Lisa' })).toBeNull();
    expect(extractSourceQuery(undefined, '')).toBeNull();
  });
});
