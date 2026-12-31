import { expect, it, vi } from 'vitest';

vi.mock('@sentry/nextjs', () => ({ withSentryConfig: (config: unknown) => config }));
vi.mock('next-plausible', () => ({ withPlausibleProxy: () => (config: unknown) => config }));

it('SITE-IMG-2 · le cache d’images ne dépasse jamais 500 Mo sur le disque', async () => {
  const config = (await import('../../../next.config')).default as unknown as {
    images: { formats: string[]; maximumDiskCacheSize?: number };
  };

  expect(config.images.formats).toEqual(['image/avif', 'image/webp']);
  expect(config.images.maximumDiskCacheSize).toBe(500_000_000);
});
