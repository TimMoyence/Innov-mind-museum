import { createRerankerAdapter } from '@modules/chat/adapters/secondary/rerank/reranker.factory';
import { KnowledgeRouterService } from '@modules/chat/useCase/knowledge/knowledge-router.service';
import { LlmJudgeGuardrail } from '@modules/chat/useCase/llm/llm-judge-guardrail';
import { env } from '@src/config/env';

import type { ChatModel } from '@modules/chat/domain/llm/chat-model.port';
import type { KnowledgeBaseProvider } from '@modules/chat/domain/ports/knowledge-base.port';
import type { WebSearchProvider } from '@modules/chat/domain/ports/web-search.port';

export const buildKnowledgeRouter = (
  kb: KnowledgeBaseProvider,
  ws: WebSearchProvider,
  judgeModel: ChatModel | null,
): KnowledgeRouterService =>
  new KnowledgeRouterService({
    kb,
    ws,
    judge: new LlmJudgeGuardrail({ model: judgeModel }),
    reranker: createRerankerAdapter(env),
    config: {
      threshold: env.knowledgeRouter.threshold,
      kbTimeoutMs: env.knowledgeRouter.kbTimeoutMs,
      judgeTimeoutMs: env.knowledgeRouter.judgeTimeoutMs,
      wsTimeoutMs: env.knowledgeRouter.wsTimeoutMs,
      rerankTimeoutMs: env.rerank.timeoutMs,
    },
  });
