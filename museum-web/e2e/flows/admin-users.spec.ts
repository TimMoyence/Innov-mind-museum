import { test, expect } from '@playwright/test';

import { getAdminCreds } from '../fixtures/auth';

test('admin finds the seeded admin by email', async ({ page }) => {
  const { email } = getAdminCreds();
  await page.goto('/en/admin/users');
  const people = page.getByRole('navigation', { name: 'Users' });
  const search = page.getByRole('searchbox');

  await search.fill(email);
  await expect(people.getByRole('link')).toHaveCount(1, { timeout: 10_000 });
  await expect(people.getByRole('link', { name: /PlaywrightTest Admin.*Team/ })).toBeVisible();

  await search.fill('zzzz-no-match-zzzz');
  await expect(people.getByRole('link')).toHaveCount(0);
});

test('super admin adds then deletes a known network', async ({ page }) => {
  const name = `Office ${String(Date.now())}`;
  await page.goto('/en/admin/users');
  const networks = page.getByRole('region', { name: 'Known networks' });

  await networks.getByLabel('Address or range').fill('10.0.0.1');
  await networks.getByLabel('Name', { exact: true }).fill(name);
  await networks.getByRole('button', { name: 'Save' }).click();
  await expect(networks.getByText('This address is not public.')).toBeVisible();

  await networks.getByLabel('Address or range').fill('93.184.216.0/24');
  await networks.getByRole('button', { name: 'Save' }).click();
  await networks.getByRole('button', { name: `Delete ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(networks.getByText(name)).toHaveCount(0);
});
