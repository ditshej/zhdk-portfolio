import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type State = {
  room: string;
  night: boolean;
  ghost: Pt;
  onJetty: boolean;
  jettyEnd: Pt;
  houseOpacity: number[];
  houses: { door: Pt; targetRoom: string | null }[];
  houseHideSpots: (Pt | null)[];
  lanterns: number;
  fireflies: number;
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as unknown as State);
const room = (page: Page) => state(page).then((s) => s?.room);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
});

test.describe('mirror garden', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/mirror-garden');
    await expect.poll(() => room(page)).toBe('mirror-garden');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  });

  test('opened directly: the ghost stands at the end of the jetty', async ({
    page,
  }) => {
    const s = await state(page);
    expect(s.night).toBe(true);
    expect(s.onJetty).toBe(true);
    expect(dist(s.ghost, s.jettyEnd)).toBeLessThan(0.01);
    expect(s.lanterns).toBeGreaterThan(0);
    expect(s.fireflies).toBeGreaterThan(0);
  });

  test('no door opens, no projects button, no glasses', async ({ page }) => {
    const s = await state(page);
    expect(s.houses.every((h) => h.targetRoom === null)).toBe(true);
    await expect(page.getByTestId('projects-button')).toBeHidden();
    // The glasses key does nothing here.
    await page.keyboard.press('KeyG');
    expect((await state(page)).room).toBe('mirror-garden');
    await expect(page.getByTestId('glasses-toggle')).toHaveCount(0);
  });

  test('a house that hides the ghost becomes transparent', async ({ page }) => {
    const s = await state(page);
    const index = s.houseHideSpots.findIndex((p) => p !== null);
    const spot = s.houseHideSpots[index];
    if (!spot) throw new Error('no spot behind a house');
    expect(s.houseOpacity[index]).toBe(1);
    await page.evaluate(
      ([x, z]) => window.__game?.teleport(x as number, z as number),
      [spot.x, spot.z],
    );
    await expect
      .poll(async () => (await state(page)).houseOpacity[index])
      .toBeLessThan(0.5);
    // Walking out from behind it makes it solid again.
    await page.evaluate(() => window.__game?.teleport(0, 0));
    await expect
      .poll(async () => (await state(page)).houseOpacity[index])
      .toBe(1);
  });

  test('keys walk the ghost off the jetty onto land', async ({ page }) => {
    await page.evaluate(() => window.__game?.setTimeScale(6));
    // The mirrored jetty runs along z; its land end is at larger z.
    await page.keyboard.down('KeyS');
    await expect.poll(async () => (await state(page)).onJetty).toBe(false);
    await page.keyboard.up('KeyS');
    expect((await state(page)).room).toBe('mirror-garden');
  });

  test('German room title, and the menu entry leads back to the entrance garden', async ({
    page,
  }) => {
    await expect(page.getByTestId('room-title')).toHaveText('Mirror garden');
    await page.getByTestId('menu-button').click();
    await page.locator('[data-locale="de"]').click();
    await expect(page.getByTestId('room-title')).toHaveText('Spiegel-Garten');
    await expect(page.getByTestId('menu-exit')).toHaveText(
      'Zurück zum Vorraum',
    );
    await page.getByTestId('menu-exit').click();
    await expect(page).toHaveURL(/#\/entrance$/);
    await expect.poll(() => room(page)).toBe('entrance');
  });

  test('no console errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.reload();
    await expect.poll(() => room(page)).toBe('mirror-garden');
    await page.evaluate(() => window.__game?.setTimeScale(4));
    // Exception (reason): let the scene render a few frames before reading errors.
    await page.evaluate(async () => {
      for (let i = 0; i < 20; i++)
        await new Promise((r) => requestAnimationFrame(r));
    });
    expect(errors).toEqual([]);
  });

  test('screenshots at night', async ({ page }, info) => {
    // Exception (screenshots only): let the scene render a few frames first.
    await page.evaluate(async () => {
      for (let i = 0; i < 30; i++)
        await new Promise((r) => requestAnimationFrame(r));
    });
    await page.screenshot({
      path: info.outputPath(`mirror-garden-${info.project.name}.png`),
    });
  });
});
