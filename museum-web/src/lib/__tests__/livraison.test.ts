import { describe, expect, it, vi } from 'vitest';

vi.mock('@sentry/nextjs', () => ({ withSentryConfig: (config: unknown) => config }));
vi.mock('next-plausible', () => ({ withPlausibleProxy: () => (config: unknown) => config }));

interface Delivery {
  htmlLimitedBots: RegExp;
  headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>;
}

const load = async () => (await import('../../../next.config')).default as unknown as Delivery;

describe('SITE-PERF-1 · livraison des pages et du décor', () => {
  it.each(['Chrome-Lighthouse', 'Mozilla/5.0 (Macintosh)', ''])(
    'SITE-PERF-1 · « %s » reçoit la description dans l’en-tête de la page',
    async (agent) => {
      expect((await load()).htmlLimitedBots.test(agent)).toBe(true);
    },
  );

  it.each(['3d', 'fins', 'visite', 'oeuvres'])(
    'SITE-PERF-1 · images/%s : une seconde visite ne redemande pas le décor',
    async (folder) => {
      const rules = await (await load()).headers();
      const rule = rules.find(({ source }) => source.startsWith('/images/:dossier'));
      const cache = rule?.headers.find(({ key }) => key === 'Cache-Control')?.value;

      expect(rule?.source).toMatch(new RegExp(`\\b${folder}\\b`));
      expect(Number(/max-age=(\d+)/.exec(cache ?? '')?.[1])).toBeGreaterThanOrEqual(86_400);
      expect(cache).toContain('stale-while-revalidate');
    },
  );
});
