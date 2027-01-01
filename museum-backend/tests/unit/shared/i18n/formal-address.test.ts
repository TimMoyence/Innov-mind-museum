import { EXPLANATION_REASONS } from '@shared/i18n/explanation-reasons';
import { GUARDRAIL_REFUSALS } from '@shared/i18n/guardrail-refusals';

const INFORMAL = {
  fr: 'tu te toi ton ta tes t utilise repose retire attends contacte',
  de: 'du dich dir dein deine deinen deinem deiner nutze stelle entferne warte sende wende',
};

const isInformal = (text: string, informal: string): boolean => {
  const words = text.toLowerCase().split(/[^\p{L}]+/u);
  return informal.split(' ').some((word) => words.includes(word));
};

describe('FIN-4 · le serveur vouvoie en français et en allemand', () => {
  it('refuse au vouvoiement en français', () => {
    expect(GUARDRAIL_REFUSALS.fr.serviceUnavailable).toBe(
      "Service temporairement indisponible. Réessayez dans un instant — votre message n'a pas été signalé.",
    );
    expect(GUARDRAIL_REFUSALS.fr.refocus).toBe(
      "Je suis votre compagnon culturel — restons sur l'art, les monuments et le patrimoine. On reprend quand vous voulez.",
    );
  });

  it('refuse avec « Sie » en allemand', () => {
    expect(GUARDRAIL_REFUSALS.de.serviceUnavailable).toBe(
      'Dienst vorübergehend nicht verfügbar. Bitte versuchen Sie es gleich erneut — Ihre Nachricht wurde nicht markiert.',
    );
    expect(GUARDRAIL_REFUSALS.de.refocus).toBe(
      'Ich bin Ihr Kulturbegleiter — bleiben wir bei Kunst, Denkmälern und Kulturerbe. Wir machen weiter, wann immer Sie möchten.',
    );
  });

  it('explique un message hors sujet au vouvoiement', () => {
    expect(EXPLANATION_REASONS.fr.off_topic).toMatchObject({
      summary:
        'Votre message sortait du périmètre de Musaium (art, monuments, musées, architecture, patrimoine).',
      recourse: {
        description: "Reformulez votre question autour d'un sujet culturel et réessayez.",
      },
    });
    expect(EXPLANATION_REASONS.de.off_topic).toMatchObject({
      summary:
        'Ihre Nachricht lag außerhalb des Themenrahmens von Musaium (Kunst, Denkmäler, Museen, Architektur, Kulturerbe).',
      recourse: {
        description:
          'Formulieren Sie Ihre Frage zu einem kulturellen Thema um und versuchen Sie es erneut.',
      },
    });
  });

  it.each([
    ['fr', EXPLANATION_REASONS.fr, INFORMAL.fr],
    ['de', EXPLANATION_REASONS.de, INFORMAL.de],
  ])('ne tutoie dans aucune des sept explications en %s', (_locale, reasons, informal) => {
    const texts = Object.values(reasons).flatMap(({ summary, recourse }) => [
      summary,
      recourse.description,
    ]);
    expect(texts).toHaveLength(14);
    expect(texts.filter((text) => isInformal(text, informal))).toEqual([]);
  });

  it("laisse l'espagnol et l'italien au tutoiement", () => {
    expect(GUARDRAIL_REFUSALS.es.refocus).toContain('Soy tu compañero cultural');
    expect(GUARDRAIL_REFUSALS.it.refocus).toContain('Sono il tuo compagno culturale');
  });
});
