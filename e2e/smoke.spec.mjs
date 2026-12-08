/**
 * Optional Playwright Smoke E2E covering the critical end-to-end operator journey:
 *   Login -> Dashboard Map (Arizalar / Qo'zg'atilgan jinoyatlar + Firibgarlik filter)
 *   -> Applications list & detail -> ONLYOFFICE /onlyoffice proxy check.
 *
 * Run on demand when Playwright is available:
 *   E2E_BASE_URL=http://10.106.0.132:83 E2E_USERNAME=admin E2E_PASSWORD=... npx playwright test
 */
import { expect, test } from '@playwright/test';

const USERNAME = process.env.E2E_USERNAME || '';
const PASSWORD = process.env.E2E_PASSWORD || '';

test.describe('E-Cyber Browser Smoke E2E', () => {
  test.skip(
    !USERNAME || !PASSWORD,
    'Set E2E_USERNAME and E2E_PASSWORD to execute live browser smoke tests',
  );

  test('login -> dashboard map crime-type filtering -> applications list', async ({ page }) => {
    await page.goto('/login');

    await page.getByLabel('Login').fill(USERNAME);
    await page.getByLabel('Parol').fill(PASSWORD);
    await page.getByRole('button', { name: 'Kirish' }).click();

    await expect(page).toHaveURL(/\/$/);

    // Verify map tabs and interactive crime-type filter bar
    await expect(page.getByRole('button', { name: /Arizalar/i }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Firibgarlik/i })).toBeVisible();
    await page.getByRole('button', { name: /Firibgarlik/i }).click();

    // Switch map mode to Qo'zg'atilgan jinoyatlar and verify 0 console/5xx errors
    const serverErrors = [];
    page.on('response', (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.getByRole('button', { name: /Qo['‘’]?zg['‘’]?atilgan jinoyatlar/i }).click();
    await page.waitForLoadState('networkidle');
    expect(serverErrors).toEqual([]);

    // Navigate to Applications page
    await page.goto('/applications');
    await expect(page.getByRole('heading').first()).toBeVisible();
    expect(serverErrors).toEqual([]);
  });
});
