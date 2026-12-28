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
  await expect(page.getByTestId('room-title')).toHaveText('Vorraum');
  await expect(page).toHaveURL(/#\/entrance$/);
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
  // Reach the entry for test room A with Tab alone (no jump with focus()).
  const target = page.locator('[data-room-id="test-a"]');
  for (
    let i = 0;
    i < 12 && !(await target.evaluate((el) => el === document.activeElement));
    i++
  )
    await page.keyboard.press('Tab');
  await expect(target).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/test-a$/);
  await expect(page.getByTestId('menu-panel')).toBeHidden();
  await page.getByTestId('menu-button').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu-panel')).toBeHidden();
});

test('unknown room id leads to the start room', async ({ page }) => {
  await page.goto('/#/does-not-exist');
  await expect(page.getByTestId('room-title')).toHaveText('Vorraum');
  await expect(page).toHaveURL(/#\/entrance$/);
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
    await page.goto('/#/test-a');
    const before = await state(page);
    await page.keyboard.down(key);
    await expect
      .poll(async () => (await state(page)).cube.x, { timeout: 10_000 })
      .toBeGreaterThan(before.cube.x + 0.3);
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
  await page.goto('/#/test-a');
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
  await expect(page.getByTestId('room-title')).toHaveText('Entrance garden');
  // Do not wait for the load event: under load the WebGL page can take long to finish loading,
  // and the language is set on DOMContentLoaded-time script execution anyway.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en', {
    timeout: 15_000,
  });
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

test('Space and Enter interact again after the menu was used', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'keyboard test');
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  await page.locator('[data-room-id="test-b"]').click();
  await expect(page.getByTestId('menu-panel')).toBeHidden();
  const before = (await state(page)) as State & { interactions: number };
  // One frame apart, so both presses count as separate interactions.
  await page.keyboard.press('Space');
  await expect
    .poll(async () => ((await state(page)) as typeof before).interactions)
    .toBe(before.interactions + 1);
  await page.keyboard.press('Enter');
  await expect
    .poll(async () => ((await state(page)) as typeof before).interactions)
    .toBe(before.interactions + 2);
  await expect(page.getByTestId('menu-panel')).toBeHidden();
});

test('Tab stays inside the open menu', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  const count = await page.getByTestId('menu-panel').locator('button').count();
  for (let i = 0; i < count + 2; i++) await page.keyboard.press('Tab');
  const inside = await page.evaluate(() =>
    document
      .querySelector('[data-testid="menu-panel"]')
      ?.contains(document.activeElement),
  );
  expect(inside).toBe(true);
});

test('shows a notice when the browser has no WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      if (type.startsWith('webgl') || type === 'experimental-webgl')
        return null;
      return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof orig;
  });
  await page.goto('/');
  await expect(page.getByTestId('no-webgl-notice')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('shadows: default follows the device, the menu switch persists', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  const shadows = () =>
    page.evaluate(() => window.__game?.state()['shadows'] as boolean);
  // Touch devices start without shadows, all others with.
  await expect.poll(shadows).toBe(!isMobile);
  await page.getByTestId('menu-button').click();
  const sw = page.getByTestId('shadows-switch');
  await expect(sw).toHaveAttribute('aria-checked', String(!isMobile));
  await sw.click();
  await expect.poll(shadows).toBe(isMobile);
  await expect(sw).toHaveAttribute('aria-checked', String(isMobile));
  await page.reload();
  await expect.poll(shadows).toBe(isMobile);
});

for (const [lang, title, htmlLang] of [
  ['de-CH', 'Vorraum', 'de'],
  ['en-US', 'Entrance garden', 'en'],
  ['fr-FR', 'Entrance garden', 'en'],
] as const) {
  test(`browser language ${lang}: URL stays #/entrance, UI is ${htmlLang}`, async ({
    browser,
  }) => {
    const context = await browser.newContext({ locale: lang });
    await context.addInitScript((l) => {
      Object.defineProperty(navigator, 'languages', { get: () => [l] });
    }, lang);
    const page = await context.newPage();
    await page.goto('/');
    await expect(page).toHaveURL(/#\/entrance$/);
    await expect(page.locator('html')).toHaveAttribute('lang', htmlLang);
    await expect(page.getByTestId('room-title')).toHaveText(title);
    // Switching the language never touches the URL.
    await page.getByTestId('menu-button').click();
    await page
      .locator(`[data-locale="${htmlLang === 'de' ? 'en' : 'de'}"]`)
      .click();
    await expect(page).toHaveURL(/#\/entrance$/);
    await context.close();
  });
}
