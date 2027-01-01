import { expect, test } from '@playwright/test';

const adminEmail = 'admin@example.test';
const adminPassword = 'playwright-test-password-is-long-enough';
const ingestionKey = 'playwright-ingestion-key-with-more-than-thirty-two-characters';

test('admin ingests and deduplicates alerts, reviews a deployment, and resolves its incident', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Work email').fill(adminEmail);
  await page.getByLabel('Password').fill(adminPassword);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Open incidents', { exact: true })).toBeVisible();

  const occurredAt = new Date();
  const deploymentResponse = await page.request.post('/api/deployments', {
    headers: { 'x-alertlens-key': ingestionKey },
    data: {
      source: 'playwright-ci',
      externalId: 'release-checkout-e2e',
      service: 'checkout',
      environment: 'production',
      version: 'release-e2e-42',
      deployedAt: new Date(occurredAt.getTime() - 15 * 60 * 1000).toISOString(),
    },
  });
  expect(deploymentResponse.status()).toBe(201);

  const alertPayload = {
    source: 'playwright-monitor',
    externalId: 'checkout-latency-e2e',
    correlationKey: 'checkout-latency-e2e',
    title: 'Checkout latency exceeded threshold',
    description: 'p95 latency rose above 700ms',
    service: 'checkout',
    environment: 'production',
    severity: 'high',
    occurredAt: occurredAt.toISOString(),
    labels: { team: 'payments' },
  };
  const firstResponse = await page.request.post('/api/alerts', {
    headers: { 'x-alertlens-key': ingestionKey, 'idempotency-key': 'e2e-alert-retry' },
    data: alertPayload,
  });
  const duplicateResponse = await page.request.post('/api/alerts', {
    headers: { 'x-alertlens-key': ingestionKey, 'idempotency-key': 'e2e-alert-retry' },
    data: alertPayload,
  });
  const secondResponse = await page.request.post('/api/alerts', {
    headers: { 'x-alertlens-key': ingestionKey, 'idempotency-key': 'e2e-alert-related' },
    data: { ...alertPayload, externalId: 'checkout-latency-e2e-related', title: 'Checkout latency 900ms' },
  });

  expect(firstResponse.status()).toBe(201);
  expect(duplicateResponse.status()).toBe(200);
  expect((await duplicateResponse.json()).deduplicated).toBe(true);
  expect(secondResponse.status()).toBe(201);
  expect((await secondResponse.json()).alert.incidentId).toBe((await firstResponse.json()).alert.incidentId);

  await page.getByRole('button', { name: 'Incidents', exact: true }).click();
  await page.getByRole('button', { name: 'View checkout: Checkout latency exceeded threshold' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'checkout: Checkout latency exceeded threshold' })).toBeVisible();
  await expect(page.getByText('release-e2e-42')).toBeVisible();
  await expect(page.getByText('2 related alerts')).toBeVisible();

  await page.getByLabel('Add a timeline note').fill('Verified the checkout deployment timing.');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('Verified the checkout deployment timing.')).toBeVisible();
  await page.getByRole('button', { name: 'Mark acknowledged' }).click();
  await expect(page.getByText('acknowledged', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mark investigating' }).click();
  await page.getByRole('button', { name: 'Resolve incident' }).click();
  await expect(page.getByText('resolved', { exact: true })).toBeVisible();
});
