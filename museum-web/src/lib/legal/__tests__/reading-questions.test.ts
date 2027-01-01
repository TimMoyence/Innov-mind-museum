import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import privacy from '@/lib/legal/privacy-content.canonical.json';

const paragraphs = (locale: 'fr' | 'en', section: string): string =>
  privacy.locales[locale].sections.find(({ id }) => id === section)?.paragraphs.join('\n') ?? '';

describe('ADM-9 · la lecture des questions est annoncée', () => {
  it.each([
    [
      'fr',
      /peut lire les questions .* et les réponses du guide/,
      /améliorer le guide/,
      /Chaque lecture est enregistrée/,
    ],
    [
      'en',
      /may read the questions .* and the guide's answers/,
      /improve the guide/,
      /Every reading is recorded/,
    ],
  ] as const)('ADM-9 · %s · les destinataires disent la lecture et sa trace', (locale, ...said) => {
    for (const sentence of said) expect(paragraphs(locale, 'recipients')).toMatch(sentence);
  });

  it.each([
    ['fr', /adresse IP/, /13 mois/, /l'équipe et les tests des visiteurs/],
    ['en', /IP address/, /13 months/, /the team and tests from visitors/],
  ] as const)('ADM-9 · %s · les durées disent l’adresse et ses 13 mois', (locale, ...said) => {
    for (const sentence of said) expect(paragraphs(locale, 'retention')).toMatch(sentence);
  });

  it('ADM-9 · la politique porte la date du changement', () => {
    expect(privacy.lastUpdated >= '2027-01-01').toBe(true);
  });

  it('ADM-9 · les copies web et mobile suivent la source', () => {
    const script = resolve(process.cwd(), '../museum-frontend/scripts/codegen-legal-content.mjs');
    const { status, stderr } = spawnSync(process.execPath, [script, '--check'], {
      encoding: 'utf8',
    });
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
  });
});
