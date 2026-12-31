import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_CHAT_PURGE_RETENTION_DAYS } from '@modules/chat/jobs/chat-purge.job';
import { loadPrivacyCanonical } from '@shared/legal';

const REPO = join(__dirname, '..', '..', '..', '..');
const read = (relative: string): string => readFileSync(join(REPO, relative), 'utf8');

const SOURCE_PRIVACY = 'museum-backend/src/shared/legal/privacy-content.canonical.json';
const SOURCE_TERMS = 'museum-backend/src/shared/legal/terms-content.canonical.json';
const WEB_PRIVACY = 'museum-web/src/lib/legal/privacy-content.canonical.json';
const WEB_TERMS = 'museum-web/src/lib/legal/terms-content.canonical.json';
const WEB_PRIVACY_MODULE = 'museum-web/src/lib/privacy-content.ts';
const MOBILE_PRIVACY = 'museum-frontend/features/legal/privacyPolicyContent.ts';
const CODEGEN = 'museum-frontend/scripts/codegen-legal-content.mjs';

const RETIRED_SUBPROCESSORS = /Langfuse|LLM.?Guard|Presidio|Grafana|Prometheus|PgBouncer/i;

describe('APP-CARNET-8 · la politique donne le délai que la purge applique', () => {
  it.each([
    ['fr', 'jours', 'supprimée de votre carnet', "durée d'utilisation du service"],
    ['en', 'days', 'deleted from your notebook', 'duration of service use'],
  ] as const)('%s', (locale, days, deleted, former) => {
    const retention = loadPrivacyCanonical().locales[locale].sections.find(
      ({ id }) => id === 'retention',
    );
    const chat = retention?.paragraphs.find((text) => text.includes(deleted));

    expect(chat).toContain(`${String(DEFAULT_CHAT_PURGE_RETENTION_DAYS)} ${days}`);
    expect(chat).toContain('contact@musaium.com');
    expect(chat).not.toContain(former);
    expect(retention?.paragraphs.filter((text) => /chat|conversation/i.test(text))).toEqual([chat]);
  });
});

describe('APP-CARNET-9 · la politique dit ce qui est gardé, et où', () => {
  const paragraphs = (locale: 'en' | 'fr') =>
    loadPrivacyCanonical().locales[locale].sections.flatMap((section) => section.paragraphs);

  it.each([
    ['fr', 'Données visuelles et audio', 'selon la section 7', 'le temps nécessaire au traitement'],
    ['en', 'Visual and audio data', 'as described in section 7', 'time required for processing'],
  ] as const)('gives photos a single duration in %s', (locale, start, kept, former) => {
    const visual = paragraphs(locale).find((text) => text.startsWith(start));

    expect(visual).toContain(kept);
    expect(paragraphs(locale).join(' ')).not.toContain(former);
  });

  it.each([
    ['fr', 'Conversations', ['position', "jusqu'à la suppression de votre compte", 'sauvegarde']],
    ['en', 'Conversations', ['location', 'until you delete your account', 'backup']],
    ['fr', 'Les messages vocaux', ["audio d'une réponse lue", 'section 7']],
    ['en', 'Voice messages', ['audio of a spoken reply', 'section 7']],
  ] as const)('names what outlives the request in %s: %s', (locale, start, kept) => {
    const text = paragraphs(locale).find((paragraph) => paragraph.startsWith(start));

    for (const words of kept) expect(text).toContain(words);
  });
});

describe('APP-CARNET-9 · la réserve sur les sauvegardes vaut pour tout effacement', () => {
  it.each([
    [
      'fr',
      'Après tout effacement, des copies de sauvegarde chiffrées peuvent encore contenir ces données.',
    ],
    ['en', 'After any erasure, encrypted backup copies may still contain this data.'],
  ] as const)('closes the paragraph in %s', (locale, reserve) => {
    const chat = loadPrivacyCanonical()
      .locales[locale].sections.flatMap(({ paragraphs }) => paragraphs)
      .find((paragraph) => paragraph.startsWith('Conversations'));

    expect(chat?.endsWith(`contact@musaium.com. ${reserve}`)).toBe(true);
  });
});

describe('APP-PHOTO-3 · la politique ne cite que les accès que l’app demande', () => {
  it.each([
    ['fr', "Permissions d'appareil (caméra, microphone) — Consentement"],
    ['en', 'Device permissions (camera, microphone) — Consent'],
  ] as const)('%s', (locale, permissions) => {
    const text = loadPrivacyCanonical()
      .locales[locale].sections.flatMap(({ paragraphs }) => paragraphs)
      .find((paragraph) => paragraph.startsWith(permissions.split(' (')[0]));

    expect(text).toContain(permissions);
  });
});

describe('RAZ-M12b', () => {
  it('RAZ-M12b · la copie web de la politique et des CGU est identique à la source backend', () => {
    expect(read(WEB_PRIVACY)).toBe(read(SOURCE_PRIVACY));
    expect(read(WEB_TERMS)).toBe(read(SOURCE_TERMS));
  });

  it('RAZ-M12b · le texte mobile est exactement celui que génère la source', () => {
    expect(() =>
      execFileSync(process.execPath, [join(REPO, CODEGEN), '--check'], { stdio: 'pipe' }),
    ).not.toThrow();
  });

  it('RAZ-M12b · aucune surface de la politique ne cite un sous-traitant retiré', () => {
    const surfaces = [SOURCE_PRIVACY, WEB_PRIVACY, WEB_PRIVACY_MODULE, MOBILE_PRIVACY];
    const citing = surfaces.filter((surface) => RETIRED_SUBPROCESSORS.test(read(surface)));

    expect(read(SOURCE_PRIVACY)).toContain('OpenAI');
    expect(citing).toEqual([]);
  });
});
