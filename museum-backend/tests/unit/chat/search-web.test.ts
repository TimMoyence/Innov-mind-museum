import { resultLimit, searchWeb } from '@modules/chat/adapters/secondary/search/search-web';
import { logger } from '@shared/logger/logger';

const call = (query: string) =>
  searchWeb<{ hits: string[] }>({
    engine: 'engine',
    query: { query },
    url: 'https://search.example/?q=x',
    context: { instance: 'one' },
    read: ({ hits }) => hits.map((title) => ({ url: 'https://a.example', title, snippet: '' })),
  });

describe('searchWeb', () => {
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  const warn = jest.spyOn(logger, 'warn').mockImplementation();

  beforeEach(() => {
    fetchMock.mockReset();
    warn.mockClear();
  });

  afterAll(() => {
    fetchMock.mockRestore();
    warn.mockRestore();
  });

  it('asks nothing for a blank question', async () => {
    await expect(call('  ')).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns what the engine answers', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ hits: ['Mona Lisa'] })));
    await expect(call('x')).resolves.toEqual([
      { url: 'https://a.example', title: 'Mona Lisa', snippet: '' },
    ]);
  });

  it.each([
    ['a refusal', () => Promise.resolve(new Response('', { status: 429 })), 'http_error'],
    ['a breakdown', () => Promise.reject(new Error('down')), 'exception'],
    ['an unreadable answer', () => Promise.resolve(new Response('null')), 'exception'],
  ])('returns nothing and traces %s', async (_name, answer, event) => {
    fetchMock.mockImplementation(answer);
    await expect(call('x')).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      `engine_search_${event}`,
      expect.objectContaining({ instance: 'one' }),
    );
    expect(warn.mock.calls[0][1]).not.toHaveProperty('query');
  });
});

describe('resultLimit', () => {
  it.each([
    [undefined, 5],
    [3, 3],
    [50, 10],
  ])('turns %s into %s', (maxResults, expected) => {
    expect(resultLimit({ query: 'x', maxResults })).toBe(expected);
  });
});
