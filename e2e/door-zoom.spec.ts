import { expect, test, type Page } from '@playwright/test';

type State = {
  room: string;
  transition: 'in' | 'out' | null;
  ghost: { x: number; z: number };
  houses?: { approach: { x: number; z: number } }[];
};

const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as unknown as State);
const transition = (page: Page) => state(page).then((s) => s?.transition);
const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));

/** Seconds from the first frame with a transition phase to the first one without; null phase counts. */
async function timePhase(page: Page, hash: string) {
  return page.evaluate(async (h) => {
    const game = window.__game;
    if (!game) throw new Error('no game hook');
    const phase = () =>
      (game.state() as { transition: string | null }).transition;
    location.hash = h;
    const seen = new Set<string>();
    let start = 0;
    let prev = performance.now();
    let gap = 0;
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
    for (;;) {
      const now = await frame();
      gap = Math.max(gap, now - prev);
      prev = now;
      const p = phase();
      if (p && !start) start = now;
      if (p) seen.add(p);
      if (!p && start)
        return {
          seconds: (now - start) / 1000,
          gap: gap / 1000,
          nominal: (game.state() as { transitionSeconds: number })
            .transitionSeconds,
          seen: [...seen],
        };
      if (!start && now > performance.now() + 5000) return null;
    }
  }, hash);
}

/** Brightness (0-255) of the centre of the page, from a screenshot. */
async function centreBrightness(page: Page): Promise<number> {
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(
      Math.floor(img.width / 2) - 10,
      Math.floor(img.height / 2) - 10,
      20,
      20,
    ).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4)
      sum += ((d[i] ?? 0) + (d[i + 1] ?? 0) + (d[i + 2] ?? 0)) / 3;
    return sum / (d.length / 4);
  }, png);
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
});

test('there and back: the state reports the phase, 0.8 to 1.5 s, then null', async ({
  page,
}) => {
  await page.goto('/#/entrance');
  await expect.poll(async () => (await state(page))?.room).toBe('entrance');
  const there = await timePhase(page, '#/leviathan');
  expect(there?.seen).toEqual(['in']);
  expect(there?.seconds).toBeGreaterThanOrEqual(0.8);
  // Nominal length 0.8-1.5 s; the software renderer of the container has frames of a second or more.
  expect(there?.nominal).toBeGreaterThanOrEqual(0.8);
  expect(there?.nominal).toBeLessThanOrEqual(1.5);
  expect(there?.seconds).toBeLessThanOrEqual(1.5 + 3 * (there?.gap ?? 0));
  expect((await state(page)).room).toBe('leviathan');
  expect(await transition(page)).toBeNull();

  const back = await timePhase(page, '#/entrance');
  expect(back?.seen).toEqual(['out']);
  expect(back?.seconds).toBeGreaterThanOrEqual(0.8);
  // Nominal length 0.8-1.5 s; the software renderer of the container has frames of a second or more.
  expect(back?.nominal).toBeGreaterThanOrEqual(0.8);
  expect(back?.nominal).toBeLessThanOrEqual(1.5);
  expect(back?.seconds).toBeLessThanOrEqual(1.5 + 3 * (back?.gap ?? 0));
  const after = await state(page);
  expect(after.room).toBe('entrance');
  const approach = after.houses?.[0]?.approach ?? after.ghost;
  expect(
    Math.hypot(after.ghost.x - approach.x, after.ghost.z - approach.z),
  ).toBeLessThan(5);
});

test('the picture is dark during the phase, not white', async ({ page }) => {
  await page.goto('/#/entrance');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  await expect.poll(async () => (await state(page))?.room).toBe('entrance');
  // Slowest game speed: the phase lasts long enough for a screenshot.
  await page.evaluate(() => {
    window.__game?.setTimeScale(0.1);
    location.hash = '#/leviathan';
  });
  await expect.poll(() => transition(page)).toBe('in');
  // Wait in the page until the veil is nearly black (the room switch happens in the dark).
  await page.evaluate(async () => {
    const veil = document.querySelector('[data-testid=veil]');
    if (!veil) throw new Error('no veil');
    while (Number(getComputedStyle(veil).opacity) < 0.85)
      await new Promise((r) => requestAnimationFrame(r));
  });
  expect(await centreBrightness(page)).toBeLessThan(90);
  await page.evaluate(() => window.__game?.setTimeScale(50));
  await expect.poll(() => transition(page)).toBeNull();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('only a fade: no zoom, the switch still works', async ({ page }) => {
    await page.goto('/#/entrance');
    await expect.poll(async () => (await state(page))?.room).toBe('entrance');
    await page.evaluate(() => {
      window.__game?.setTimeScale(0.1);
      location.hash = '#/leviathan';
    });
    await expect.poll(() => transition(page)).toBe('in');
    const scaled = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      return canvas ? canvas.style.transform : '';
    });
    expect(scaled).toBe('');
    await page.evaluate(() => window.__game?.setTimeScale(1));
    await expect.poll(() => transition(page)).toBeNull();
    expect((await state(page)).room).toBe('leviathan');
  });
});

test('a key held during the switch is not held afterwards', async ({
  page,
}) => {
  await page.goto('/#/entrance');
  await expect.poll(async () => (await state(page))?.room).toBe('entrance');
  await page.keyboard.down('KeyW');
  await page.evaluate(() => {
    location.hash = '#/leviathan';
  });
  await expect.poll(() => transition(page)).toBe('in');
  await expect.poll(() => transition(page)).toBeNull();
  const before = await state(page);
  // The key is still down physically, but the tracker was cleared: the figure stands.
  await page.keyboard.up('KeyW');
  const after = await state(page);
  expect(after.ghost).toEqual(before.ghost);
});
