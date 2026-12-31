import { describe, it, expect } from '@jest/globals';
import { stepsOf } from './helpers/maestro-flows.mjs';

describe('RETOUR-CHAT', () => {
  it('RET-2 · le retour d’une conversation ouverte sur la page d’un musée ramène à cette page, puis à la liste', () => {
    const steps = stepsOf('chat-history-pagination.yaml');
    const afterChat = steps.slice(steps.findIndex((step) => step.includes("'chat-back-button'")));
    const position = (target) => afterChat.findIndex((step) => step.includes(target));

    expect(position("'museum-start-chat'")).toBeGreaterThan(0);
    expect(position("'screen-back-button'")).toBeGreaterThan(position("'museum-start-chat'"));
    expect(position('Musées à proximité')).toBeGreaterThan(position("'screen-back-button'"));
  });
});
