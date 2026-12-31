import privacy from '@shared/legal/privacy-content.canonical.json';
import terms from '@shared/legal/terms-content.canonical.json';

import { CANONICAL_VENDORS } from '../../helpers/legal/vendors.fixtures';

const LANGUAGES = Object.entries(privacy.locales);

describe('T2.3 / R14 — privacy-content.canonical.json shape', () => {
  it('exposes en + fr locale keys', () => {
    expect(new Set(Object.keys(privacy.locales))).toEqual(new Set(['en', 'fr']));
  });

  it('has version "1.0.0"', () => {
    expect(privacy.version).toBe('1.0.0');
  });

  it('has lastUpdated "2026-12-31"', () => {
    expect(privacy.lastUpdated).toBe('2026-12-31');
  });

  it.each(LANGUAGES)('locale %s has exactly 14 sections', (_language, { sections }) => {
    expect(sections).toHaveLength(14);
  });

  it.each(LANGUAGES)(
    'locale %s has exactly 19 recipients, Plausible included',
    (_language, { recipients }) => {
      expect(recipients).toHaveLength(19);
      expect(recipients).toContainEqual(expect.objectContaining({ name: 'Plausible' }));
    },
  );

  it.each(LANGUAGES)(
    'locale %s recipients carry required fields (name, role, jurisdiction, transferMechanism, category)',
    (_language, { recipients }) => {
      for (const recipient of recipients) {
        expect(recipient.name).toEqual(expect.any(String));
        expect(recipient.role).toEqual(expect.any(String));
        expect(recipient.jurisdiction).toEqual(expect.any(String));
        expect(['SCC', 'adequacy', 'none', 'internal']).toContain(recipient.transferMechanism);
        expect(recipient.category).toEqual(expect.any(String));
      }
    },
  );

  it.each(LANGUAGES)(
    'locale %s recipients include every vendor from the R11 list',
    (_language, { recipients }) => {
      const declared = new Set(recipients.map((r) => r.name.toLowerCase()));
      for (const vendor of CANONICAL_VENDORS) {
        const found = vendor.searchAliases.some((alias) => declared.has(alias.toLowerCase()));
        expect({ vendor: vendor.name, found }).toEqual({
          vendor: vendor.name,
          found: true,
        });
      }
    },
  );

  it('Article 10 (EN) text cites "15" years and CNIL Délibération 2021-018', () => {
    const article10 = privacy.locales.en.sections[9];
    expect(article10).toBeDefined();
    const joined = article10.paragraphs.join('\n');
    expect(joined).toMatch(/15\s+years?/i);
    expect(joined).toMatch(/D[ée]lib[ée]ration\s*2021-018/);
  });

  it('Article 10 (FR) text says "15 ans" and cites CNIL Délibération 2021-018', () => {
    const article10 = privacy.locales.fr.sections[9];
    expect(article10).toBeDefined();
    const joined = article10.paragraphs.join('\n');
    expect(joined).toMatch(/15\s+ans/);
    expect(joined).not.toMatch(/16\s+ans/);
    expect(joined).toMatch(/D[ée]lib[ée]ration\s*2021-018/);
  });
});

describe('T2.3 / R16 — terms-content.canonical.json shape', () => {
  it('has version "1.0.0" and lastUpdated "2026-05-21"', () => {
    expect(terms.version).toBe('1.0.0');
    expect(terms.lastUpdated).toBe('2026-05-21');
  });

  it('exposes en + fr locale keys', () => {
    expect(new Set(Object.keys(terms.locales))).toEqual(new Set(['en', 'fr']));
  });
});
