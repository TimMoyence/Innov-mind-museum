import { extractSourceQuery } from '@modules/chat/useCase/enrichment/enrichment-fetcher';
import {
  establishedLines,
  tellMemory,
} from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';

import { givenPages, type GivenPage } from './given-pages';

import type { KnowledgeRouterPort, KnowledgeRouterSource } from './knowledge-router.service';
import type { MemoryCheck, MemoryVerdict } from './memory-check';
import type { CitationSource } from '@modules/chat/domain/chat.types';
import type { LookedAt } from '@modules/chat/useCase/enrichment/enrichment-fetcher';
import type {
  PageMemory,
  Recollection,
} from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';

const MIN_SEARCHED_WORDS = 3;

export interface KnowledgeDeps {
  pageMemory?: PageMemory;
  checkMemory?: MemoryCheck;
  knowledgeRouter?: KnowledgeRouterPort;
}

export interface FoundKnowledge {
  localKnowledgeBlock: string;
  routerFacts: readonly string[];
  routerSource: KnowledgeRouterSource;
  foundPages: readonly CitationSource[];
  givenPages: readonly GivenPage[];
  answeredFromMemory: boolean;
  freshUntil?: Date;
}

const NOTHING: FoundKnowledge = {
  localKnowledgeBlock: '',
  routerFacts: [],
  routerSource: 'none',
  foundPages: [],
  givenPages: [],
  answeredFromMemory: false,
};

const checkSubjects = async (
  recollection: Recollection,
  question: string | undefined,
  check: MemoryCheck | undefined,
): Promise<{ kept: Recollection; answers: boolean }> => {
  const told = tellMemory(recollection);
  const judged = await Promise.all(
    recollection.subjects.map(async (subject) => {
      const facts = establishedLines(subject, told);
      const verdict: MemoryVerdict =
        question && check && facts.length > 0
          ? await check({ question, title: subject.title, artist: subject.artist, facts })
          : 'insufficient';
      return { subject, verdict };
    }),
  );
  const kept = judged.filter(({ verdict }) => verdict !== 'other_subject');
  return {
    kept: { ...recollection, subjects: kept.map(({ subject }) => subject) },
    answers: kept.some(({ subject, verdict }) => verdict === 'answers' && !subject.contested),
  };
};

export const findKnowledge = async (
  { pageMemory, checkMemory, knowledgeRouter }: KnowledgeDeps,
  { lookedAt, question, locale }: { lookedAt: LookedAt; question?: string; locale: string },
): Promise<FoundKnowledge> => {
  if (lookedAt && !('title' in lookedAt)) return NOTHING;

  const recollection = (await pageMemory?.recall({ lookedAt, question }, locale)) ?? {
    subjects: [],
    museums: [],
  };
  const { kept, answers } = await checkSubjects(recollection, question, checkMemory);
  const memory = tellMemory(kept);
  const known = { ...NOTHING, localKnowledgeBlock: memory.block, freshUntil: memory.freshUntil };
  if (answers) {
    return { ...known, givenPages: givenPages([], memory.pages), answeredFromMemory: true };
  }

  const query = extractSourceQuery(lookedAt, question);
  if (!knowledgeRouter || !query) return { ...known, givenPages: givenPages([], memory.pages) };

  const isWorthSearching = Boolean(lookedAt) || query.split(/\s+/).length >= MIN_SEARCHED_WORDS;
  const { facts, source, sources } = await knowledgeRouter.resolve(
    query,
    undefined,
    isWorthSearching,
  );
  return {
    ...known,
    routerFacts: facts,
    routerSource: source,
    foundPages: sources,
    givenPages: givenPages(sources, memory.pages),
  };
};
