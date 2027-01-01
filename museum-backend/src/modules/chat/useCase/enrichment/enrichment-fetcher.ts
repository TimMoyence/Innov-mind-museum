import type { SearchResult } from '@modules/chat/domain/ports/web-search.port';
import type { KnowledgeBaseService } from '@modules/chat/useCase/knowledge/knowledge-base.service';
import type { UserMemoryService } from '@modules/chat/useCase/memory/user-memory.service';
import type { WebSearchService } from '@modules/chat/useCase/web-search/web-search.service';
import type {
  DbLookupService,
  LookedUpSubject,
} from '@modules/knowledge-extraction/useCase/lookup/db-lookup.service';

interface EnrichmentDeps {
  userMemory?: UserMemoryService;
  knowledgeBase?: KnowledgeBaseService;
  webSearch?: WebSearchService;
  dbLookup?: DbLookupService;
}

export type LookedAt =
  | { title: string; artist?: string | null }
  | { unrecognisedIn: string }
  | undefined;

export function extractSearchTerm(lookedAt: LookedAt, inputText?: string): string | null {
  if (lookedAt) return 'title' in lookedAt ? lookedAt.title : null;
  return inputText && inputText.split(/\s+/).length >= 3 ? inputText : null;
}

export function extractSourceQuery(lookedAt: LookedAt, inputText?: string): string | null {
  if (!inputText) return null;
  if (!lookedAt) return inputText;
  if (!('title' in lookedAt)) return null;
  return [lookedAt.title, lookedAt.artist, inputText].filter(Boolean).join(' ');
}

const lookedUpSubject = (lookedAt: LookedAt, searchTerm: string | null): LookedUpSubject | null => {
  if (lookedAt && 'title' in lookedAt) return lookedAt;
  return searchTerm ? { title: searchTerm } : null;
};

function failOpen<T>(p: Promise<T>): Promise<T | undefined> {
  return p.catch<undefined>(() => Promise.resolve() as Promise<undefined>);
}

const NONE: Promise<undefined> = Promise.resolve() as Promise<undefined>;

function fetchMemory(
  deps: EnrichmentDeps,
  ownerId: number | undefined,
): Promise<string | undefined> {
  if (!deps.userMemory || !ownerId) return NONE;
  return failOpen(deps.userMemory.getMemoryForPrompt(ownerId));
}

function fetchKnowledgeBase(
  deps: EnrichmentDeps,
  searchTerm: string | null,
): Promise<string | undefined> {
  if (!deps.knowledgeBase || !searchTerm) return NONE;
  return failOpen(deps.knowledgeBase.lookup(searchTerm));
}

function fetchWebSearchRaw(
  deps: EnrichmentDeps,
  searchTerm: string | null,
): Promise<SearchResult[] | undefined> {
  if (!deps.webSearch || !searchTerm) return NONE;
  return failOpen(deps.webSearch.searchRaw(searchTerm));
}

function fetchLocalKnowledge(
  deps: EnrichmentDeps,
  subject: LookedUpSubject | null,
  locale: string,
): Promise<string | undefined> {
  if (!deps.dbLookup || !subject) return NONE;
  return failOpen(deps.dbLookup.lookup(subject, locale));
}

export interface FetchEnrichmentArgs {
  deps: EnrichmentDeps;
  lookedAt: LookedAt;
  inputText: string | undefined;
  ownerId: number | undefined;
  locale?: string;
}

export async function fetchEnrichmentData(args: FetchEnrichmentArgs): Promise<{
  userMemoryBlock: string;
  knowledgeBaseBlock: string;
  localKnowledgeBlock: string;
  webSearchBlock: string;
  webSearchResults: SearchResult[];
}> {
  const { deps, lookedAt, inputText, ownerId, locale } = args;
  const searchTerm = extractSearchTerm(lookedAt, inputText);
  const resolvedLocale = locale ?? 'en';

  const [memory, kb, webResults, localKb] = await Promise.all([
    fetchMemory(deps, ownerId),
    fetchKnowledgeBase(deps, searchTerm),
    fetchWebSearchRaw(deps, searchTerm),
    fetchLocalKnowledge(deps, lookedUpSubject(lookedAt, searchTerm), resolvedLocale),
  ]);

  const safeWebResults = webResults ?? [];

  let webSearchBlock = '';
  if (safeWebResults.length > 0 && deps.webSearch) {
    const { buildWebSearchPromptBlock } =
      await import('@modules/chat/useCase/web-search/web-search.prompt');
    webSearchBlock = buildWebSearchPromptBlock(safeWebResults);
  }

  return {
    userMemoryBlock: memory ?? '',
    knowledgeBaseBlock: kb ?? '',
    localKnowledgeBlock: localKb ?? '',
    webSearchBlock,
    webSearchResults: safeWebResults,
  };
}
