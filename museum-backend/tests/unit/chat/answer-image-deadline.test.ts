import { chatRouteSocketCeilingMs } from '@modules/chat/adapters/primary/http/helpers/chat-route.helpers';
import { env } from '@src/config/env';

describe('CHAT-IMG-7 · la connexion attend l’image cherchée après la réponse', () => {
  it('CHAT-IMG-7 · le délai couvre l’IA, le garde-fou puis la recherche d’image', () => {
    const slowestAnswer =
      env.llm.totalBudgetMs + env.guardrails.judgeTimeoutMs + env.imageEnrichment.fetchTimeoutMs;

    expect(chatRouteSocketCeilingMs).toBeGreaterThan(slowestAnswer);
  });
});
