import { expect, test } from '@playwright/test';

test.describe('user list @critical', () => {
  test('shows users from the live API', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('app-user-card').first()).toBeVisible();
  });
});
