import { describe, it, expect } from '@jest/globals';
import { stepsOf } from './helpers/maestro-flows.mjs';

describe('CITATION', () => {
  it('CITATION-1 · le lien des sources est amené au milieu de l’écran, hors de la barre de saisie, avant d’être touché', () => {
    const steps = stepsOf('modal-chat-source-citation.yaml');
    const tap = steps.findIndex(
      (step) => step.startsWith('- tapOn:') && step.includes("'source-citation-marker'"),
    );

    expect(steps[tap - 1]).toContain('- scrollUntilVisible:');
    expect(steps[tap - 1]).toContain("'source-citation-marker'");
    expect(steps[tap - 1]).toContain('centerElement: true');
  });
});
