import { createJpegWithExif } from 'tests/helpers/chat/image-fixtures';
import { InMemoryCacheService } from 'tests/helpers/cache/inMemoryCacheService';
import { buildChatTestService, InMemoryChatRepository } from 'tests/helpers/chat/chatTestApp';

import type { ChatAssistantMetadata } from '@modules/chat/domain/chat.types';
import type { OrchestratorOutput } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { KnowledgeRouterResult } from '@modules/chat/useCase/knowledge/knowledge-router.service';

const USER_ID = 512;
const LIBERTY = { title: 'La Liberté guidant le peuple', artist: 'Eugène Delacroix' };
const JOCONDE = { title: 'La Joconde', artist: 'Léonard de Vinci' };
const QUESTION = 'Qui est cette femme ?';

const open = async (...recognised: ChatAssistantMetadata['detectedArtwork'][]) => {
  const terms: string[] = [];
  const answered: string[] = [];
  const repository = new InMemoryChatRepository();
  const service = buildChatTestService({
    repository,
    cache: new InMemoryCacheService(),
    orchestrator: {
      generate: ({ text }): Promise<OrchestratorOutput> => {
        answered.push(text ?? '');
        const detectedArtwork = recognised.shift();
        return Promise.resolve({
          text: 'Réponse du guide.',
          metadata: detectedArtwork ? { detectedArtwork } : {},
          degraded: false,
        });
      },
    },
    knowledgeRouter: {
      resolve: (term: string): Promise<KnowledgeRouterResult> => {
        terms.push(term);
        return Promise.resolve({
          facts: [],
          sources: [],
          source: 'none',
          fallback_triggered: false,
        });
      },
    },
  });
  const session = await service.createSession({ userId: USER_ID });
  const photo = (await createJpegWithExif()).toString('base64');
  const ask = (text: string | undefined, withPhoto = false) =>
    service.postMessage(
      session.id,
      {
        ...(text !== undefined && { text }),
        ...(withPhoto && {
          image: {
            source: 'base64' as const,
            value: `data:image/jpeg;base64,${photo}`,
            mimeType: 'image/jpeg',
          },
        }),
      },
      undefined,
      USER_ID,
    );
  const compare = () =>
    repository.persistMessage({
      sessionId: session.id,
      role: 'assistant',
      metadata: { compareResults: { matches: [] } },
    });
  return { answered, ask, compare, terms };
};

describe('CHAT-SOURCES-1 · les sources cherchées portent sur l’œuvre regardée', () => {
  it('CHAT-SOURCES-1 · une question sur l’œuvre reconnue la cherche par son titre et son artiste', async () => {
    const { ask, terms } = await open(LIBERTY);
    await ask(undefined, true);
    await ask(QUESTION);

    expect(terms).toEqual([`${LIBERTY.title} ${LIBERTY.artist} ${QUESTION}`]);
  });

  it('CHAT-SOURCES-1 · une photo pas encore reconnue ne lance aucune recherche sur la phrase seule', async () => {
    const { ask, terms } = await open();
    await ask(QUESTION, true);
    await ask(QUESTION);

    expect(terms).toEqual([]);
  });

  it('CHAT-SOURCES-1 · une nouvelle photo fait oublier l’œuvre précédente', async () => {
    const { ask, terms } = await open(LIBERTY);
    await ask(undefined, true);
    await ask(QUESTION, true);

    expect(terms).toEqual([]);
  });

  it('CHAT-SOURCES-1 · une photo non reconnue le reste après une longue conversation', async () => {
    const { ask, terms } = await open();
    await ask(QUESTION, true);
    for (let turn = 0; turn < 8; turn += 1) await ask(QUESTION);

    expect(terms).toEqual([]);
  });

  it('CHAT-SOURCES-1 · l’œuvre reconnue reste cherchée après une longue conversation', async () => {
    const { ask, terms } = await open(LIBERTY);
    await ask(undefined, true);
    for (let turn = 0; turn < 8; turn += 1) await ask(QUESTION);

    expect(terms).toEqual(Array(8).fill(`${LIBERTY.title} ${LIBERTY.artist} ${QUESTION}`));
  });

  it('CHAT-SOURCES-1 · la photo d’une comparaison fait oublier l’œuvre précédente', async () => {
    const { ask, compare, terms } = await open(LIBERTY);
    await ask(undefined, true);
    await compare();
    await ask(QUESTION);

    expect(terms).toEqual([]);
  });

  it('CHAT-SOURCES-1 · la même question sur une autre œuvre reçoit sa propre réponse', async () => {
    const { answered, ask, terms } = await open(LIBERTY, LIBERTY, JOCONDE, JOCONDE);
    await ask(undefined, true);
    await ask(QUESTION);
    await ask(undefined, true);
    await ask(QUESTION);
    await ask('Qui a peint ce tableau ?');

    expect(answered).toHaveLength(5);
    expect(terms.at(-1)).toBe(`${JOCONDE.title} ${JOCONDE.artist} Qui a peint ce tableau ?`);
  });

  it('CHAT-SOURCES-1 · deux photos non reconnues ne partagent pas leur réponse', async () => {
    const { answered, ask } = await open();
    await ask(undefined, true);
    await ask(QUESTION);
    await ask(undefined, true);
    await ask(QUESTION);

    expect(answered).toHaveLength(4);
  });

  it('CHAT-SOURCES-1 · la même question sur la même œuvre reprend sa réponse', async () => {
    const { answered, ask } = await open(LIBERTY);
    await ask(undefined, true);
    await ask(QUESTION);
    await ask(QUESTION);

    expect(answered).toHaveLength(2);
  });

  it('CHAT-SOURCES-1 · la même photo avec la même question reprend sa réponse', async () => {
    const { answered, ask } = await open();
    await ask(QUESTION, true);
    await ask(QUESTION, true);

    expect(answered).toHaveLength(1);
  });

  it('CHAT-SOURCES-1 · sans photo ni œuvre, la question part telle quelle', async () => {
    const { ask, terms } = await open();
    await ask('Quelles expositions voir à Bordeaux ?');

    expect(terms).toEqual(['Quelles expositions voir à Bordeaux ?']);
  });
});
