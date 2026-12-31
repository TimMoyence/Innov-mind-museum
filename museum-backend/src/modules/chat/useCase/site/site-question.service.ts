import { buildGuardrailRefusal } from '@modules/chat/useCase/guardrail/art-topic-guardrail';
import { mapOrchestratorError } from '@modules/chat/useCase/message/chat-message.service';
import { shownPages } from '@modules/chat/useCase/web-search/shown-pages';
import { serviceUnavailable } from '@shared/errors/app.error';
import { maskPersonalData } from '@shared/pii/mask-personal-data';
import { env } from '@src/config/env';

import { SITE_ARTWORKS, type SiteArtworkId } from './site-artworks';

import type { ChatOrchestrator } from '@modules/chat/domain/ports/chat-orchestrator.port';
import type { GuardrailEvaluationService } from '@modules/chat/useCase/guardrail/guardrail-evaluation.service';
import type { KnowledgeRouterPort } from '@modules/chat/useCase/knowledge/knowledge-router.service';
import type { LlmCacheKeyInput, LlmCacheService } from '@modules/chat/useCase/llm/llm-cache.types';

export interface SiteQuestion {
  artwork: SiteArtworkId;
  question: string;
  locale: 'fr' | 'en';
  requestId?: string;
}

export interface SiteAnswer {
  text: string;
  sources: { title: string; url: string }[];
}

export interface SiteQuestionServiceDeps {
  orchestrator: ChatOrchestrator;
  guardrail: GuardrailEvaluationService;
  knowledgeRouter: KnowledgeRouterPort;
  llmCache?: LlmCacheService;
}

const refusal = (
  locale: SiteQuestion['locale'],
  reason: Parameters<typeof buildGuardrailRefusal>[1],
): SiteAnswer => ({ text: buildGuardrailRefusal(locale, reason), sources: [] });

export class SiteQuestionService {
  constructor(private readonly deps: SiteQuestionServiceDeps) {}

  async ask(input: SiteQuestion): Promise<SiteAnswer> {
    const { guardrail, llmCache } = this.deps;
    const { artwork, locale, requestId } = input;
    const text = maskPersonalData(input.question).text;

    const keywords = await guardrail.evaluateInput(text);
    if (!keywords.allow) return refusal(locale, keywords.reason);

    const cacheKey: LlmCacheKeyInput = {
      model: env.llm.model,
      userId: 'anon',
      systemSection: 'site',
      locale,
      prompt: text,
      currentArtworkKey: artwork,
    };
    const kept = await llmCache?.lookup<SiteAnswer>(cacheKey);
    if (kept?.value) return kept.value;

    const [verdict, answer] = await Promise.all([
      guardrail.evaluateInputSemantic(text, { requestId }),
      this.generate(input, text),
    ]);
    if (verdict.verdict !== 'allow') return refusal(locale, verdict.reason);
    if (answer.allowed) await llmCache?.store(cacheKey, answer.content);
    return answer.content;
  }

  private async generate(
    { artwork, locale, requestId }: SiteQuestion,
    text: string,
  ): Promise<{ allowed: boolean; content: SiteAnswer }> {
    const { artist, ...titles } = SITE_ARTWORKS[artwork];
    const knowledge = await this.deps.knowledgeRouter.resolve(`${titles.en} ${artist}`);

    const output = await this.deps.orchestrator
      .generate({
        history: [],
        text,
        locale,
        museumMode: false,
        requestId,
        facts: knowledge.facts,
        factsSource: knowledge.source,
        currentArtwork: { title: `${titles[locale]}, ${artist}`, roomId: null },
      })
      .catch((error: unknown) => {
        throw mapOrchestratorError(error, requestId);
      });
    if (output.degraded) {
      throw serviceUnavailable('LLM provider unavailable', { code: 'LLM_UNAVAILABLE' });
    }

    const checked = await this.deps.guardrail.evaluateOutput({
      text: output.text,
      metadata: output.metadata,
      requestedLocale: locale,
    });
    const sources = checked.allowed
      ? shownPages(output.metadata.sources ?? [], knowledge.sources).map(({ title, url }) => ({
          title,
          url,
        }))
      : [];
    return { allowed: checked.allowed, content: { text: checked.text, sources } };
  }
}
