import { withoutGonePages } from '@modules/chat/useCase/knowledge/given-pages';
import { commitAssistantResponse } from '@modules/chat/useCase/orchestration/message-commit';

import { makeCitationSource } from '../../helpers/chat/citation-source.fixtures';
import { makeMessage, makeSession } from '../../helpers/chat/message.fixtures';
import { makeArtOutput } from '../../helpers/chat/orchestratorOutput.fixtures';
import { makeChatRepo } from '../../helpers/chat/repo.fixtures';

import type { CitationSource } from '@modules/chat/domain/chat.types';
import type { GuardrailEvaluationService } from '@modules/chat/useCase/guardrail/guardrail-evaluation.service';
import type { UrlHeadProbe } from '@modules/chat/useCase/orchestration/url-head-probe';

const cite = (url: string, title: string) =>
  makeCitationSource({
    url,
    title,
    type: 'web',
    quote: 'A man stands on a rock above the fog.',
  });

const FIRST = cite(
  'https://en.wikipedia.org/wiki/Wanderer_above_the_Sea_of_Fog',
  'Wanderer above the Sea of Fog - Wikipedia',
);
const SECOND = cite(
  'https://en.wikipedia.org/wiki/en:Wanderer_above_the_Sea_of_Fog',
  'Wanderer Above the Sea of Fog - Wikipedia',
);

const shownSources = async (cited: CitationSource[], gone: string[] = []) => {
  const guardrail = {
    evaluateOutput: jest.fn(async ({ metadata }: { metadata: Record<string, unknown> }) => ({
      text: 'Answer.',
      metadata: { ...metadata },
      allowed: true,
    })),
  } as unknown as GuardrailEvaluationService;
  const urlHeadProbe = {
    probeBatch: jest.fn(
      async (urls: string[]) =>
        new Map(urls.map((url) => [url, { statusCode: gone.includes(url) ? 404 : 200 }])),
    ),
  } as unknown as UrlHeadProbe;
  const repository = makeChatRepo({
    persistMessage: jest
      .fn()
      .mockResolvedValue(makeMessage({ id: 'assistant-1', role: 'assistant' })),
  });

  const { metadata } = await commitAssistantResponse(
    { guardrail, repository },
    'session-1',
    makeSession({ id: 'session-1' }),
    makeArtOutput({ metadata: { sources: cited } }),
    {
      requestedLocale: 'en',
      ownerId: 1,
      givenPages: await withoutGonePages(
        cited.map((source) => ({ source, urls: [source.url], facts: [], found: true })),
        urlHeadProbe,
      ),
    },
  );
  return metadata.sources;
};

describe('CHAT-SRC-2 · une page citée par l’IA sous deux adresses', () => {
  it('CHAT-SRC-2 · ne s’affiche qu’une fois dans l’app', async () => {
    await expect(shownSources([FIRST, SECOND])).resolves.toEqual([FIRST]);
  });

  it('CHAT-SRC-2 · garde l’adresse qui répond', async () => {
    await expect(shownSources([FIRST, SECOND], [FIRST.url])).resolves.toEqual([SECOND]);
  });

  it('CHAT-SRC-2 · deux fiches de musée au même titre restent deux sources', async () => {
    const kisses = ['klimt', 'rodin'].map((id) =>
      makeCitationSource({
        type: 'museum-catalog',
        url: `https://catalogue.example/${id}`,
        title: 'The Kiss',
      }),
    );

    await expect(shownSources([...kisses, FIRST, SECOND])).resolves.toEqual([...kisses, FIRST]);
  });

  it('CHAT-SRC-2 · l’ordre des sources ne bouge pas', async () => {
    const catalogue = makeCitationSource({
      type: 'museum-catalog',
      url: 'https://catalogue.example/mona-lisa',
    });
    const commons = makeCitationSource({
      type: 'commons',
      url: 'https://commons.wikimedia.org/wiki/File:Wanderer.jpg',
    });

    await expect(shownSources([catalogue, FIRST, SECOND, commons])).resolves.toEqual([
      catalogue,
      FIRST,
      commons,
    ]);
  });
});
