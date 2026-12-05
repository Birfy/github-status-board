const { test, expect } = require('../.e2e/node_modules/@playwright/test');

for (const [width, height] of [[1440, 1000], [900, 600], [390, 844]]) {
  test(`generic producer table renders inside E2E gate board at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/generic-summary/#tests');
    await expect(page.locator('#repo-link')).toHaveText('acme/weather-service');
    const board = page.locator('#e2e-records .e2eg-board');
    await expect(board).toHaveCount(1);
    const rows = board.locator('.e2eg-row');
    await expect(rows).toHaveCount(2);
    // Failures are pinned first; XSS payloads remain escaped.
    await expect(rows.first()).toContainText('probe-b');
    await expect(rows.first()).toContainText('失败');
    await expect(rows.nth(1)).toContainText('<script>window.injected=true</script> probe-a');
    await expect(rows.nth(1)).toContainText('通过');
    expect(await page.evaluate(() => window.injected)).toBeUndefined();
    await expect(board.locator('script')).toHaveCount(0);
    expect(errors).toEqual([]);
    const geometry = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth, viewport: window.innerWidth,
    }));
    expect(geometry.page).toBeLessThanOrEqual(geometry.viewport + 1);
  });
}

test('legacy counts-only summary keeps its existing view', async ({ page }) => {
  await page.route('**/generic-summary/data/snapshot.json*', async route => {
    const response = await route.fetch(), doc = await response.json();
    delete doc.sections.tests.data.executed[0].table;
    delete doc.sections.tests.data.summary_tables;
    await route.fulfill({ response, json: doc });
  });
  await page.goto('/generic-summary/#tests');
  await expect(page.locator('#e2e-records .e2eg-board')).toHaveCount(0);
  await expect(page.locator('#tab-tests')).toContainText('CI 最近 E2E 用例');
  await expect(page.locator('#tab-tests .tile').filter({ hasText: 'CI 最近 E2E 用例' })).toContainText('2');
});

for (const width of [1440, 390]) {
  test(`producer groups keep separate counts and can be switched at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/tiered-summary/#tests');
    await expect(page.locator('#repo-link')).toHaveText('acme/weather-service');
    const board = page.locator('#e2e-records .e2eg-board');
    await expect(board.locator('.e2eg-card[data-e2eg-tier]')).toHaveCount(3);
    for (const [key, label, count, run] of [['smoke', 'L3 · smoke', 2, 101], ['regression', 'L4 · regression', 3, 102], ['full', 'L5 · full', 4, 103]]) {
      const card = board.locator(`[data-e2eg-tier="${key}"]`);
      await expect(card).toContainText(label);
      await card.click();
      await expect(card).toHaveAttribute('aria-pressed', 'true');
      await expect(board.locator('.e2eg-row')).toHaveCount(count);
      await expect(board.locator('.e2eg-row.failed')).toHaveCount(1);
      await expect(board.locator('.e2eg-row.passed')).toHaveCount(count - 1);
      await expect(board.locator('.e2eg-row').first()).toContainText(`${key}-probe`);
      await expect(board.locator('.e2eg-drawer')).toContainText(`Run #${run}`);
      await expect(board.locator('.e2eg-drawer').getByRole('link', { name: 'service-test-results ↗', exact: true }))
        .toHaveAttribute('href', `https://github.com/acme/weather-service/actions/runs/${run}/artifacts/${run}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    }
  });
}
