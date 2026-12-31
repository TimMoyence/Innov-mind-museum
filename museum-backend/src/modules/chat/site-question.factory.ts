import { LangChainChatOrchestrator } from '@modules/chat/adapters/secondary/llm/langchain.orchestrator';
import { GuardrailEvaluationService } from '@modules/chat/useCase/guardrail/guardrail-evaluation.service';
import { LlmCacheServiceImpl } from '@modules/chat/useCase/llm/llm-cache.service';
import { judgeWithLlm } from '@modules/chat/useCase/llm/llm-judge-guardrail';
import { SiteQuestionService } from '@modules/chat/useCase/site/site-question.service';

import { buildKnowledgeRouter } from './knowledge-router.factory';

import type { ChatModel } from '@modules/chat/domain/llm/chat-model.port';
import type { KnowledgeBaseProvider } from '@modules/chat/domain/ports/knowledge-base.port';
import type { ChatRepository } from '@modules/chat/domain/session/chat.repository.interface';
import type { WebSearchService } from '@modules/chat/useCase/web-search/web-search.service';
import type { CacheService } from '@shared/cache/cache.port';

const DAY_SECONDS = 86_400;

export interface SiteQuestionDeps {
  repository: ChatRepository;
  model: ChatModel | null;
  judgeModel: ChatModel | null;
  knowledgeBase: KnowledgeBaseProvider;
  webSearch: WebSearchService;
  cache?: CacheService;
}

export const buildSiteQuestionService = ({
  repository,
  model,
  judgeModel,
  knowledgeBase,
  webSearch,
  cache,
}: SiteQuestionDeps): SiteQuestionService =>
  new SiteQuestionService({
    orchestrator: new LangChainChatOrchestrator({ model }),
    guardrail: new GuardrailEvaluationService({
      repository,
      llmJudgeEnabled: true,
      llmJudge: async (message) =>
        await judgeWithLlm(message, { model: judgeModel ?? undefined, sharedBudget: false }),
    }),
    knowledgeRouter: buildKnowledgeRouter(
      knowledgeBase,
      {
        search: async ({ query, maxResults }) =>
          await webSearch.searchRaw(query, DAY_SECONDS, maxResults),
      },
      null,
    ),
    llmCache: cache ? new LlmCacheServiceImpl(cache) : undefined,
  });
