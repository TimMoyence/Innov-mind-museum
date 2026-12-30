import { describe, expect, it } from 'vitest';

import { getAccessibilityContent } from '@/lib/accessibility-content';
import { getDictionary, locales } from '@/lib/i18n';
import privacy from '@/lib/legal/privacy-content.canonical.json';
import terms from '@/lib/legal/terms-content.canonical.json';
import { getSecurityContent } from '@/lib/security-content';

const LIES =
  /Google Play|iOS \+ Android|partenaires? musées?|musées? partenaires?|museum (data )?partners?/i;

describe('SITE-VRAI-3 · les pages du pied de page ne promettent que le vrai', () => {
  it.each(locales)(
    'SITE-VRAI-3 · en %s, ni app Android distribuée ni musée partenaire',
    async (locale) => {
      const { footer, landing, support } = await getDictionary(locale);
      const texts = {
        securite: getSecurityContent(locale),
        accessibilite: getAccessibilityContent(locale),
        confidentialite: privacy.locales[locale],
        conditions: terms.locales[locale],
        pages: { footer, landing, support },
      };

      const found = Object.entries(texts).flatMap(([page, text]) => {
        const lie = LIES.exec(JSON.stringify(text));
        return lie ? [`${page} : ${lie[0]}`] : [];
      });

      expect(found).toEqual([]);
    },
  );
});
