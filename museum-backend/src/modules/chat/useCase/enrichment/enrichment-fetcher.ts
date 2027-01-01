import type { KnowledgeBaseService } from '@modules/chat/useCase/knowledge/knowledge-base.service';
import type { UserMemoryService } from '@modules/chat/useCase/memory/user-memory.service';

interface EnrichmentDeps {
  userMemory?: UserMemoryService;
  knowledgeBase?: KnowledgeBaseService;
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

export interface FetchEnrichmentArgs {
  deps: EnrichmentDeps;
  lookedAt: LookedAt;
  inputText: string | undefined;
  ownerId: number | undefined;
}

export async function fetchEnrichmentData(args: FetchEnrichmentArgs): Promise<{
  userMemoryBlock: string;
  knowledgeBaseBlock: string;
}> {
  const { deps, lookedAt, inputText, ownerId } = args;
  const searchTerm = extractSearchTerm(lookedAt, inputText);

  const [memory, kb] = await Promise.all([
    fetchMemory(deps, ownerId),
    fetchKnowledgeBase(deps, searchTerm),
  ]);

  return {
    userMemoryBlock: memory ?? '',
    knowledgeBaseBlock: kb ?? '',
  };
}
