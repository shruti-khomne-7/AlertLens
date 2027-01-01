import { expect, test } from '@playwright/test';

test('a judge can copy credentials and open the correlated incident from the dashboard', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  const access = page.getByRole('region', { name: 'Assessment demo' });
  await access.getByRole('button', { name: 'Copy email' }).click();
  await expect(access.getByRole('status')).toHaveText('Email copied.');
  const email = await page.evaluate(() => navigator.clipboard.readText());
  await access.getByRole('button', { name: 'Copy password' }).click();
  await expect(access.getByRole('status')).toHaveText('Password copied.');
  const password = await page.evaluate(() => navigator.clipboard.readText());
  await access.getByRole('button', { name: 'Fill in demo credentials' }).click();
  await expect(page.getByLabel('Work email')).toHaveValue(email);
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue(password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  const generate = page.getByRole('button', { name: 'Generate demo incident' });
  await generate.click();
  const incident = page.getByRole('dialog', { name: /Synthetic.*checkout database connection timeouts/i });
  await expect(incident.getByText('2 related alerts', { exact: false })).toBeVisible();
  await expect(incident.getByText('×2', { exact: true })).toBeVisible();
  await expect(incident.getByRole('heading', { name: /Incident timeline/ })).toBeVisible();
  await expect(incident.getByText('v2.18.4-demo')).toBeVisible();
  await expect(incident.getByText('possible contributor', { exact: false })).toBeVisible();
  await expect(incident.getByRole('heading', { name: 'Response actions' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(generate).toBeFocused();
  await expect(page.getByText('Synthetic incident generated.')).toBeVisible();
  await expect(page.locator('.summary-card').filter({ hasText: 'Firing alerts' }).locator('strong')).not.toHaveText('0');
  await generate.click();
  await expect(incident.getByText('×2', { exact: true })).toBeVisible();
});
