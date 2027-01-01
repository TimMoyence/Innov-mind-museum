import { test, expect, type Page } from '@playwright/test';

import { getAdminCreds } from '../fixtures/auth';

const openSeededAdmin = async (page: Page) => {
  await page.goto('/en/admin/users');
  await page.getByRole('searchbox').fill(getAdminCreds().email);
  const links = page.getByRole('navigation', { name: 'Users' }).getByRole('link');
  await expect(links).toHaveCount(1, { timeout: 10_000 });
  await links.click();
  await page.waitForURL(/\/admin\/users\/\d+$/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'PlaywrightTest Admin' })).toBeVisible({
    timeout: 10_000,
  });
};

test('admin opens a person from the list, which stays in place', async ({ page }) => {
  await openSeededAdmin(page);

  await expect(page.getByRole('navigation', { name: 'Users' })).toBeVisible();
  await expect(page.getByText('Admin role')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Visits' })).toContainText('No question');
  await expect(page.getByText(`${getAdminCreds().email} · Account created on`)).toBeVisible();
});

test('on a phone, the person replaces the list and leads back to it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openSeededAdmin(page);

  const people = page.getByRole('navigation', { name: 'Users' });
  await expect(people).toBeHidden();
  for (const name of ['Visits', 'Account']) {
    const block = await page.getByRole('region', { name }).boundingBox();
    expect((block?.x ?? 0) + (block?.width ?? Infinity)).toBeLessThanOrEqual(375);
  }

  await page.getByRole('link', { name: /back to users/i }).click();
  await expect(people).toBeVisible();
});

test('super admin changes a category, then hands it back to the server', async ({ page }) => {
  await openSeededAdmin(page);
  const change = async (option: string) => {
    await page.getByRole('button', { name: 'Change category' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Category').selectOption(option);
    await dialog.getByRole('button', { name: 'Confirm' }).click();
    await expect(dialog).toBeHidden();
  };

  await change('Automated test');
  await expect(page.getByText('Chosen by hand')).toBeVisible();
  await change('Automatic');
  await expect(page.getByText('Admin role')).toBeVisible();
});

test('admin opens the change-role modal from detail page', async ({ page }) => {
  await openSeededAdmin(page);

  await page.getByRole('button', { name: /change role/i }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel(/new role/i)).toBeVisible();
  await expect(dialog.getByRole('button', { name: /confirm/i })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
