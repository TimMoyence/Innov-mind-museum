jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { LlmCacheServiceImpl } from '@modules/chat/useCase/llm/llm-cache.service';

import { makeLlmCacheKeyInput } from '../../helpers/chat/cache.fixtures';
import { makeMockCache } from '../../helpers/chat/cacheService.fixtures';

const askAgain = async (version?: string) => {
  const cache = makeMockCache();
  const llmCache = new LlmCacheServiceImpl(cache);
  const input = makeLlmCacheKeyInput();
  const key = llmCache.computeKey(input);
  await cache.set(version ? key.replace(/^llm:v\d+:/, `llm:${version}:`) : key, {
    text: 'Regarde son sourire.',
  });
  return await llmCache.lookup(input);
};

describe('FIN-7 · une réponse gardée avant la consigne de vouvoiement', () => {
  it("n'est pas resservie", async () => {
    await expect(askAgain('v5')).resolves.toMatchObject({ hit: false });
  });

  it('une réponse gardée depuis reste resservie', async () => {
    await expect(askAgain()).resolves.toMatchObject({ hit: true });
  });
});
