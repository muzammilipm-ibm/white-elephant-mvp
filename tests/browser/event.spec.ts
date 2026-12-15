import { expect, test, type Page } from '@playwright/test';
async function demo(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Or take a peek with demo data' }).click();
  await page.getByRole('button', { name: 'Load demo', exact: true }).click();
  await expect(page.locator('.gift-card')).toHaveCount(12);
}
async function pick(page: Page, name: string) {
  await page.getByRole('button', { name: /Using the physical wheel/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(name) })
    .click();
  await expect(page.locator('.turn-copy h2')).toContainText(name);
}
const card = (page: Page, name: string) =>
  page.locator('.gift-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
test('register participants and gifts, validate duplicates, and persist after refresh', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add participant', exact: true }).click();
  await page.getByLabel('Participant name').fill('Alex');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Add participant', exact: true })
    .click();
  await page.getByRole('button', { name: 'Add participant', exact: true }).click();
  await page.getByLabel('Participant name').fill('alex');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Add participant', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('already');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add gift', exact: true }).click();
  await page.getByLabel('Gift name').fill('Wonderful coffee');
  await page.getByRole('button', { name: 'Choose ☕', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add gift', exact: true }).click();
  await page.reload();
  await expect(card(page, 'Wonderful coffee')).toBeVisible();
  await pick(page, 'Alex');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByText('Everyone’s got a little joy.')).toBeVisible();
});
test('runs steal chains, prevents immediate steal-back, locks on third steal, and undoes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await demo(page);
  await pick(page, 'Alex Morgan');
  await card(page, 'The morning ritual').getByRole('button', { name: 'Open', exact: true }).click();
  for (const [player, replacement] of [
    ['Jamie Chen', 'A little green friend'],
    ['Sam Taylor', 'Sound investment'],
    ['Jordan Lee', 'Cozy season kit'],
  ]) {
    await pick(page, player);
    await card(page, 'The morning ritual')
      .getByRole('button', { name: 'Steal', exact: true })
      .click();
    await expect(card(page, 'The morning ritual').getByRole('button')).toBeDisabled();
    await card(page, replacement).getByRole('button', { name: 'Open', exact: true }).click();
  }
  await expect(card(page, 'The morning ritual').getByText('Locked', { exact: true })).toBeVisible();
  await pick(page, 'Riley Patel');
  await expect(card(page, 'The morning ritual').getByRole('button')).toBeDisabled();
  await page.getByRole('button', { name: 'Undo last action' }).click();
  await expect(page.locator('.turn-copy h2')).toContainText('Who’s up next?');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/dashboard-tv.png', fullPage: true });
  expect(errors).toEqual([]);
});
test('Space spins the central wheel exactly once without a popup or overlapping operations', async ({
  page,
}) => {
  await demo(page);
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await expect(page.locator('.decorative-wheel')).toHaveClass(/spinning/);
  await expect(page.locator('.spin-button')).toBeDisabled();
  await expect(page.getByRole('button', { name: /Using the physical wheel/ })).toBeDisabled();
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Event settings', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.decorative-wheel')).not.toHaveClass(/spinning/);
  await expect(page.getByRole('button', { name: 'Choose a gift', exact: true })).toBeVisible();
  const value = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('white-elephant.event.v1')!),
  );
  expect(value.activeId).toBeTruthy();
  expect(
    value.activity.filter((a: { text: string }) => a.text.includes('is up next')),
  ).toHaveLength(1);
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  await expect(page.locator('.decorative-wheel')).not.toHaveClass(/spinning/);
  await page.getByRole('button', { name: 'Choose a gift', exact: true }).click();
  await expect(page.locator('.turn-banner')).toBeInViewport();
});
test('production app reloads offline with event data intact', async ({ page, context }) => {
  await demo(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        }),
      );
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.gift-card')).toHaveCount(12);
  await pick(page, 'Alex Morgan');
  await card(page, 'The morning ritual').getByRole('button', { name: 'Open', exact: true }).click();
  await page.reload();
  await expect(card(page, 'The morning ritual').getByText('Alex Morgan')).toBeVisible();
  await context.setOffline(false);
});
test('backs up and restores without replacing data on invalid import', async ({ page }) => {
  await demo(page);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup', exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/white-elephant-.*\.json/);
  await page.getByRole('button', { name: 'Event settings', exact: true }).click();
  await page.getByRole('button', { name: /Start a fresh event/ }).click();
  await page.getByRole('button', { name: 'Start fresh', exact: true }).click();
  await expect(page.locator('.gift-card')).toHaveCount(0);
  await page.locator('input[type=file]').setInputFiles((await download.path())!);
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('.gift-card')).toHaveCount(12);
  await page.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":1}'),
  });
  await expect(page.getByRole('status')).toContainText('not a valid');
  await expect(page.locator('.gift-card')).toHaveCount(12);
});
test('corrupt local data is preserved until an explicit recovery', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('white-elephant.event.v1', '{broken'));
  await page.reload();
  await expect(page.getByRole('status')).toContainText('not been overwritten');
  expect(await page.evaluate(() => localStorage.getItem('white-elephant.event.v1'))).toBe(
    '{broken',
  );
  await page.getByRole('button', { name: 'Or take a peek with demo data' }).click();
  await page.getByRole('button', { name: 'Load demo', exact: true }).click();
  await page.reload();
  await expect(page.locator('.gift-card')).toHaveCount(12);
});
test('fits phone and TV screens without horizontal overflow', async ({ page }) => {
  await demo(page);
  for (const width of [375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width === 1920 ? 1080 : 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (width === 375)
      await page.screenshot({ path: 'test-results/dashboard-mobile.png', fullPage: true });
  }
});

test('fullscreen switches to a larger TV layout without horizontal overflow', async ({ page }) => {
  await demo(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByRole('button', { name: 'Toggle fullscreen' }).click();
  await expect(page.locator('.app-shell')).toHaveClass(/tv-mode/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Toggle fullscreen' }).click();
  await expect(page.locator('.app-shell')).not.toHaveClass(/tv-mode/);
});
test('handles a 100-participant event with synchronized manual selection', async ({ page }) => {
  await page.goto('/');
  const state = {
    version: 1,
    name: 'Large exchange',
    started: false,
    activeId: null,
    blockedGiftId: null,
    activity: [],
    participants: Array.from({ length: 100 }, (_, i) => ({
      id: `p-${i}`,
      name: `Guest ${i + 1}`,
      turns: 0,
    })),
    gifts: Array.from({ length: 100 }, (_, i) => ({
      id: `g-${i}`,
      name: `Surprise ${i + 1}`,
      emoji: '🎁',
      ownerId: null,
      steals: 0,
    })),
  };
  await page.locator('input[type=file]').setInputFiles({
    name: 'large.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('.gift-card')).toHaveCount(100);
  await pick(page, 'Guest 100');
  await card(page, 'Surprise 100').getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByText('99 participants in the running')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('celebrates with blue-and-white branding, holiday colors, and a green active turn', async ({
  page,
}) => {
  await demo(page);
  await expect(page.locator('.brand-icon')).toHaveCSS('background-color', 'rgb(15, 98, 254)');
  await expect(page.locator('.brand-icon')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(page.locator('.spin-button')).toHaveCSS('background-color', 'rgb(218, 30, 40)');
  await expect(page.locator('.turn-banner')).toHaveCSS(
    'border-left-color',
    'rgba(250, 77, 86, 0.376)',
  );
  const wheel = await page
    .locator('.decorative-wheel')
    .evaluate((el) => getComputedStyle(el).backgroundImage);
  for (const color of [
    'rgb(218, 30, 40)',
    'rgb(255, 255, 255)',
    'rgb(25, 128, 56)',
    'rgb(15, 98, 254)',
  ])
    expect(wheel).toContain(color);
  await pick(page, 'Alex Morgan');
  await expect(page.locator('.turn-banner')).toHaveClass(/has-active-player/);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/holiday-party-tv.png', fullPage: false });
});

test('makes the wheel large, centered, and above the statistics on desktop and TV', async ({
  page,
}) => {
  await demo(page);
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 1080 });
    const stage = await page.locator('.wheel-spotlight').boundingBox();
    const wheel = await page.locator('.decorative-wheel').boundingBox();
    const stats = await page.locator('.stats-grid').boundingBox();
    expect(stage).not.toBeNull();
    expect(wheel).not.toBeNull();
    expect(stats).not.toBeNull();
    expect(wheel!.width).toBeGreaterThanOrEqual(width === 1440 ? 400 : 490);
    expect(Math.abs(wheel!.x + wheel!.width / 2 - (stage!.x + stage!.width / 2))).toBeLessThan(3);
    expect(stage!.y + stage!.height).toBeLessThan(stats!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/center-stage-tv.png', fullPage: false });
  await page.setViewportSize({ width: 375, height: 900 });
  const mobileWheel = await page.locator('.decorative-wheel').boundingBox();
  expect(mobileWheel!.width).toBeGreaterThanOrEqual(240);
  await expect(page.locator('.spin-button')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('returns to the central wheel when a spin starts from the gift board', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await demo(page);
  await page.getByRole('button', { name: 'Pick next player', exact: true }).click();
  await expect(page.locator('.wheel-spotlight')).toBeInViewport({ ratio: 0.9 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.decorative-wheel')).not.toHaveClass(/spinning/);
  await expect(page.getByRole('button', { name: 'Choose a gift', exact: true })).toBeVisible();
});
