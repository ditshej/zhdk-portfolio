import { expect, test, type Page } from '@playwright/test';

type State = {
  room: string;
  cube: { x: number; z: number };
  target: { x: number; z: number } | null;
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));

const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as State);

test.beforeEach(async ({ context }) => {
  // Start every test with the browser language German and no stored choice.
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', {
      get: () => ['de-CH', 'de'],
    });
  });
});

test('loads without console errors and shows a canvas', async ({ page }) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('room-title')).toHaveText('Testraum A');
  await expect(page).toHaveURL(/#\/test-a$/);
  expect(errors).toEqual([]);
});

test('menu switches room, URL hash and survives reload', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  await page.locator('[data-room-id="test-b"]').click();
  await expect(page).toHaveURL(/#\/test-b$/);
  await expect(page.getByTestId('room-title')).toHaveText('Testraum B');
  await page.reload();
  await expect(page.getByTestId('room-title')).toHaveText('Testraum B');
  expect((await state(page)).room).toBe('test-b');
});

test('menu works with the keyboard and Escape closes it', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-button').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu-panel')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/test-b$/);
  await expect(page.getByTestId('menu-panel')).toBeHidden();
  await page.getByTestId('menu-button').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu-panel')).toBeHidden();
});

test('unknown room id leads to the start room', async ({ page }) => {
  await page.goto('/#/does-not-exist');
  await expect(page.getByTestId('room-title')).toHaveText('Testraum A');
  await expect(page).toHaveURL(/#\/test-a$/);
});

test('direct link opens room 2', async ({ page }) => {
  await page.goto('/#/test-b');
  await expect(page.getByTestId('room-title')).toHaveText('Testraum B');
});

for (const [key, label] of [
  ['d', 'D'],
  ['ArrowRight', 'arrow right'],
] as const) {
  test(`key ${label} moves the cube`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard test');
    await page.goto('/');
    const before = await state(page);
    await page.keyboard.down(key);
    await page.waitForTimeout(300);
    await page.keyboard.up(key);
    const after = await state(page);
    // Right on screen is +x and -z in world space.
    expect(after.cube.x).toBeGreaterThan(before.cube.x + 0.3);
    expect(after.cube.z).toBeLessThan(before.cube.z - 0.3);
  });
}

test('tap/click on the floor sets a target and the cube walks there', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('canvas has no box');
  // Slightly right of the screen centre is on the floor in the isometric view.
  const x = box.x + box.width * 0.6;
  const y = box.y + box.height * 0.5;
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect
    .poll(async () => {
      const s = await state(page);
      return Math.hypot(s.cube.x, s.cube.z);
    })
    .toBeGreaterThan(0.5);
});

test('language switch to EN updates texts, html lang and survives reload', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.getByTestId('menu-button').click();
  await page.locator('[data-locale="en"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('menu-button')).toHaveText('Menu');
  await expect(page.getByTestId('room-title')).toHaveText('Test room A');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('menu-button')).toHaveText('Menu');
});

test('browser language en starts in English', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'en-US' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en-US'] });
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await context.close();
});
