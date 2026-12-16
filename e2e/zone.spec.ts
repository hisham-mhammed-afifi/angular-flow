import { expect, test } from '@playwright/test';

import { dragConnectDelete } from './helpers';

// The same app built with the zone.js polyfill and `provideZoneChangeDetection`: the library has to work in both modes.
test('drag, connect and delete work with zone.js', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  expect(await page.evaluate(() => typeof (window as { Zone?: unknown }).Zone)).toBe('undefined');
  await page.goto('/basic');
  expect(await page.evaluate(() => typeof (window as { Zone?: unknown }).Zone)).toBe('function');
  await dragConnectDelete(page);
  expect(errors).toEqual([]);
});
