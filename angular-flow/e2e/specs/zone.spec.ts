import { dragConnectDelete } from '../fixtures/journeys';
import { expect, test } from '../fixtures/test';

// The same app built with the zone.js polyfill and `provideZoneChangeDetection`: the library has to work in both modes.
test('drag, connect and delete work with zone.js', { tag: '@parity' }, async ({ flow, page }) => {
  expect(await page.evaluate(() => typeof (window as { Zone?: unknown }).Zone)).toBe('undefined');
  await page.goto('/basic');
  expect(await page.evaluate(() => typeof (window as { Zone?: unknown }).Zone)).toBe('function');
  await dragConnectDelete(flow);
});
