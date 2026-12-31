import { randomUUID } from 'node:crypto';

import { forgetSessionPages } from '@modules/chat/useCase/session/session-cache';
import { InMemoryCacheService } from 'tests/helpers/cache/inMemoryCacheService';

const seed = async () => {
  const cache = new InMemoryCacheService();
  const [sessionId, otherId] = [randomUUID(), randomUUID()];
  const keys = {
    page: `session:${sessionId}:first:50`,
    nextPage: `session:${sessionId}:cursor:50`,
    list: 'sessions:user:4:first:20',
    otherPage: `session:${otherId}:first:50`,
    otherList: 'sessions:user:42:first:20',
  };
  await Promise.all(Object.values(keys).map((key) => cache.set(key, 'page')));
  const kept = () =>
    Object.entries(keys)
      .filter(([, key]) => cache.has(key))
      .map(([name]) => name);
  return { cache, sessionId, kept };
};

describe('forgetSessionPages', () => {
  it('oublie toutes les pages de la conversation et la liste de son propriétaire', async () => {
    const { cache, sessionId, kept } = await seed();

    await forgetSessionPages(cache, sessionId, 4);

    expect(kept()).toEqual(['otherPage', 'otherList']);
  });

  it('sans propriétaire, garde toutes les listes', async () => {
    const { cache, sessionId, kept } = await seed();

    await forgetSessionPages(cache, sessionId, undefined);

    expect(kept()).toEqual(['list', 'otherPage', 'otherList']);
  });

  it('un identifiant invalide n’oublie rien', async () => {
    const { cache, kept } = await seed();

    await forgetSessionPages(cache, '*', 4);

    expect(kept()).toHaveLength(5);
  });

  it('sans cache, ne fait rien', async () => {
    await expect(forgetSessionPages(undefined, randomUUID(), 4)).resolves.toBeUndefined();
  });
});
