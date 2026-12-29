import type { SearchResult } from '@modules/chat/domain/ports/web-search.port';
import type { KnowledgeBaseService } from '@modules/chat/useCase/knowledge/knowledge-base.service';
import type { UserMemoryService } from '@modules/chat/useCase/memory/user-memory.service';
import type { WebSearchService } from '@modules/chat/useCase/web-search/web-search.service';
import type { DbLookupService } from '@modules/knowledge-extraction/useCase/lookup/db-lookup.service';

interface EnrichmentDeps {
  userMemory?: UserMemoryService;
  knowledgeBase?: KnowledgeBaseService;
  webSearch?: WebSearchService;
  dbLookup?: DbLookupService;
}

export function extractSearchTerm(
  history: { role: string; metadata?: Record<string, unknown> | null }[],
  inputText?: string,
): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role === 'assistant' && msg.metadata) {
      const meta = msg.metadata as { detectedArtwork?: { title?: string } };
      if (meta.detectedArtwork?.title) {
        return meta.detectedArtwork.title;
      }
    }
  }
  if (inputText && inputText.split(/\s+/).length >= 3) {
    return inputText;
  }
  return null;
}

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
  searchTerm: string | null,
  locale: string,
): Promise<string | undefined> {
  if (!deps.dbLookup || !searchTerm) return NONE;
  return failOpen(deps.dbLookup.lookup(searchTerm, locale));
}

export interface FetchEnrichmentArgs {
  deps: EnrichmentDeps;
  history: { role: string; metadata?: Record<string, unknown> | null }[];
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
  const { deps, history, inputText, ownerId, locale } = args;
  const searchTerm = extractSearchTerm(history, inputText);
  const resolvedLocale = locale ?? 'en';

  const [memory, kb, webResults, localKb] = await Promise.all([
    fetchMemory(deps, ownerId),
    fetchKnowledgeBase(deps, searchTerm),
    fetchWebSearchRaw(deps, searchTerm),
    fetchLocalKnowledge(deps, searchTerm, resolvedLocale),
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
