import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

const SCREENS = [
  { name: 'téléphone', width: 412, height: 823 },
  { name: 'ordinateur', width: 1280, height: 800 },
];
const ARTWORKS = [
  { slug: 'night-watch', ratio: 1224 / 1024 },
  { slug: 'venus-de-milo', ratio: 1280 / 2407 },
];

for (const { name, width, height } of SCREENS) {
  for (const { slug, ratio } of ARTWORKS) {
    test(`OEUVRE-PLACE-1 · ${slug} garde sa place avant son arrivée, sur ${name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.route('**/_next/image**', () => undefined);
      await page.goto(`/fr/oeuvres/${slug}`, { waitUntil: 'domcontentloaded' });
      const image = page.locator('figure img').first();
      const before = await image.boundingBox();

      await page.unroute('**/_next/image**');
      await expect
        .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
        .toBeGreaterThan(0);
      const after = await image.boundingBox();

      expect(before?.height).toBeCloseTo(after?.height ?? 0, 0);
      expect(before?.width).toBeCloseTo(after?.width ?? 0, 0);
      expect((after?.width ?? 0) / (after?.height ?? 1)).toBeCloseTo(ratio, 1);
      expect(after?.height).toBeLessThanOrEqual(height * 0.8 + 1);
    });
  }
}
