const { test, expect } = require('../.e2e/node_modules/@playwright/test');

for (const width of [1440, 900, 390]) {
  test(`local release preview shows Biomni metrics in E2E gate drawer at ${width}px`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/github-status-board/#tests');
    await page.locator('#tab-tests [data-line="release"]').click();
    const board = page.locator('#e2e-records .e2eg-board');
    await expect(board.locator('[data-e2eg-tier="release"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(board.locator('.e2eg-row')).toHaveCount(46);
    await board.locator('[data-e2eg-suite="BiomniBench-DA"]').click();
    await expect(board.locator('.e2eg-row')).toHaveCount(45);
    await board.locator('.e2eg-row', { hasText: 'da-1-1' }).first().click();
    const drawer = board.locator('.e2eg-drawer');
    await expect(drawer).toContainText('da-1-1');
    await expect(drawer).toContainText('Run #1003');
    await expect(drawer).toContainText('releases/v0.3.0.beta');
    await expect(drawer.locator('.e2eg-kpi')).toHaveCount(4);
    await expect(drawer.locator('.e2eg-kpi')).toContainText(['0.84', '1.6 min', '10K', '2.5 GB']);
    const tabs = drawer.locator('.e2eg-metric-btn');
    await expect(tabs).toHaveCount(4);
    for (const [key, latest] of [['score', '0.84'], ['tokens', '10K'], ['duration', '1.6'], ['memory', '2.5']]) {
      await drawer.locator(`[data-e2eg-metric="${key}"]`).click();
      await expect(drawer.locator('.stabs-chart circle')).toHaveCount(3);
      await expect(drawer.locator('.stabs-chart circle title').last()).toContainText(latest);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('Biomni resource metrics retain zero and handle missing values without fabricated points', async ({ page }) => {
  await page.goto('/github-status-board/#tests');
  await page.locator('#tab-tests [data-line="release"]').click();
  const board = page.locator('#e2e-records .e2eg-board');
  await board.locator('.e2eg-row', { hasText: 'da-1-2' }).first().click();
  const drawer = board.locator('.e2eg-drawer');
  await drawer.locator('[data-e2eg-metric="tokens"]').click();
  await expect(drawer.locator('.stabs-chart circle')).toHaveCount(1);
  await expect(drawer.locator('.stabs-chart circle title')).toContainText('0');
  await drawer.locator('[data-e2eg-metric="duration"]').click();
  await expect(drawer.locator('.stabs-chart circle')).toHaveCount(1);
  await expect(drawer.locator('[data-e2eg-metric="memory"]')).toHaveCount(0);
});

test('Biomni tokens scale K and M correctly and exclude unrelated report history', async ({ page }) => {
  await page.route('**/github-status-board/data/snapshot.json*', async route => {
    const response = await route.fetch(), doc = await response.json();
    const data = doc.line_sections.release.tests.data;
    data.summary_tables[0].table.rows[0].all = '1.5M';
    data.summary_table_history[0].table.rows[0].all = '1.5M';
    data.summary_table_history[1].table.rows[0].all = 'invalid';
    const other = JSON.parse(JSON.stringify(data.summary_table_history[0]));
    other.artifact = 'unrelated-results';
    other.table.rows[0].all = '99B';
    data.summary_table_history.push(other);
    await route.fulfill({ response, json: doc });
  });
  await page.goto('/github-status-board/#tests');
  await page.locator('#tab-tests [data-line="release"]').click();
  const board = page.locator('#e2e-records .e2eg-board');
  await board.locator('.e2eg-row', { hasText: 'da-1-1' }).first().click();
  const drawer = board.locator('.e2eg-drawer');
  await drawer.locator('[data-e2eg-metric="tokens"]').click();
  await expect(drawer.locator('.stabs-chart circle')).toHaveCount(2);
  await expect(drawer.locator('.stabs-chart circle title').first()).toContainText('8K');
  await expect(drawer.locator('.stabs-chart circle title').last()).toContainText('1.5M');
  const y = await drawer.locator('.stabs-chart circle').evaluateAll(es => es.map(e => Number(e.getAttribute('cy'))));
  expect(y[0]).toBeGreaterThan(y[1]);
});
