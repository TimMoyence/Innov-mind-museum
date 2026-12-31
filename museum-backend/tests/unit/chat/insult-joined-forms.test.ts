import { evaluateUserInputGuardrail } from '@modules/chat/useCase/guardrail/art-topic-guardrail';

describe('CHAT-GARDE-3 · les formes collées ou au pluriel d’une insulte restent refusées', () => {
  it.each([
    'you bitches',
    'fuckyou',
    'fuck_you',
    'motherfucking painting',
    'espèce de connarde',
    'siete stronze',
    'an idiotic answer',
  ])('CHAT-GARDE-3 · « %s » est refusé', (text) => {
    expect(evaluateUserInputGuardrail({ text })).toEqual({ allow: false, reason: 'insult' });
  });

  it.each(['des œuvres réputées', 'IMG_disputed_attribution.jpg'])(
    'CHAT-GARDE-3 · « %s » est accepté',
    (text) => {
      expect(evaluateUserInputGuardrail({ text })).toEqual({ allow: true });
    },
  );
});
