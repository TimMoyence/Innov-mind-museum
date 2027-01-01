import { describe, expect, it } from 'vitest';

import fr from '@/dictionaries/fr.json';

const textsOf = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(textsOf);

const INFORMAL = new Set(['tu', 'te', 'toi', 'ton', 'ta', 'tes', 't', 'réessaie']);

describe('FIN-9 · le site vouvoie', () => {
  it('propose de réessayer au vouvoiement', () => {
    expect(fr.admin.login.oauthError).toBe(
      'La connexion Google a échoué. Réessayez ou utilisez votre mot de passe.',
    );
  });

  it('ne tutoie dans aucun texte', () => {
    const informal = textsOf(fr).filter((text) =>
      text
        .toLowerCase()
        .split(/[^\p{L}]+/u)
        .some((word) => INFORMAL.has(word)),
    );
    expect(informal).toEqual([]);
  });
});
