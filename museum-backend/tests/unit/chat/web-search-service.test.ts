import { WebSearchService } from '@modules/chat/useCase/web-search/web-search.service';
import { makeMockCache } from '../../helpers/chat/cacheService.fixtures';
import type {
  SearchResult,
  WebSearchProvider,
  WebSearchServiceConfig,
} from '@modules/chat/domain/ports/web-search.port';

jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

class FakeProvider implements WebSearchProvider {
  public callCount = 0;
  public delay = 0;
  public shouldThrow = false;
  public results: SearchResult[] = [
    {
      url: 'https://example.com/article',
      title: 'Sample Result',
      snippet: 'A sample snippet from the web.',
    },
  ];

  async search(): Promise<SearchResult[]> {
    this.callCount++;
    if (this.shouldThrow) throw new Error('Network error');
    if (this.delay > 0) await new Promise((r) => setTimeout(r, this.delay));
    return this.results;
  }
}

const defaultConfig: WebSearchServiceConfig = {
  timeoutMs: 5_000,
  cacheTtlSeconds: 300,
  maxResults: 5,
};

const makeService = (
  provider: FakeProvider = new FakeProvider(),
  config: WebSearchServiceConfig = defaultConfig,
  cache = makeMockCache(),
) => ({ service: new WebSearchService(provider, config, cache), provider, cache });

describe('WebSearchService', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns the pages found', async () => {
    const { service } = makeService();

    const results = await service.searchRaw('current exhibitions CAPC');

    expect(results).toHaveLength(1);
    expect(results[0].url).toBe('https://example.com/article');
  });

  it('returns no page when provider returns empty array', async () => {
    const provider = new FakeProvider();
    provider.results = [];
    const { service } = makeService(provider);

    const result = await service.searchRaw('nothing here');

    expect(result).toEqual([]);
  });

  it('returns no page for empty query', async () => {
    const { service } = makeService();

    const result = await service.searchRaw('   ');

    expect(result).toEqual([]);
  });

  it('returns no page on timeout', async () => {
    const provider = new FakeProvider();
    provider.delay = 600;
    const { service } = makeService(provider, { ...defaultConfig, timeoutMs: 100 });

    const result = await service.searchRaw('slow query');

    expect(result).toEqual([]);
  }, 10_000);

  it('returns no page when provider throws (fail-open)', async () => {
    const provider = new FakeProvider();
    provider.shouldThrow = true;
    const { service } = makeService(provider);

    const result = await service.searchRaw('boom');

    expect(result).toEqual([]);
  });

  it('caches results — second call does not hit provider', async () => {
    const { service, provider } = makeService();

    await service.searchRaw('Mona Lisa');
    await service.searchRaw('Mona Lisa');

    expect(provider.callCount).toBe(1);
  });

  it('normalizes cache key (case + trim)', async () => {
    const { service, provider } = makeService();

    await service.searchRaw('Mona Lisa');
    await service.searchRaw('  MONA LISA  ');

    expect(provider.callCount).toBe(1);
  });
});
