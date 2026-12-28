import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type Item = { id: string; s: number; visible: boolean } & Pt & { y: number };
type State = {
  room: string;
  angle: number;
  glasses: boolean;
  hat: boolean | undefined;
  ghost: Pt & { y: number };
  nearItem: string | null;
  panel: string | null;
  items: Item[];
  houses: { door: Pt; approach: Pt }[];
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as unknown as State);
const room = (page: Page) => state(page).then((s) => s?.room);
/** Holds a key while the page runs a number of frames (no fixed wait). */
async function hold(page: Page, key: string, frames: number) {
  await page.keyboard.down(key);
  await page.evaluate(async (k) => {
    for (let i = 0; i < k; i++)
      await new Promise((r) => requestAnimationFrame(r));
  }, frames);
  await page.keyboard.up(key);
}
const itemOf = async (page: Page, id: string) => {
  const item = (await state(page)).items.find((i) => i.id === id);
  if (!item) throw new Error(`no item ${id}`);
  return item;
};
const standAt = (page: Page, id: string) =>
  itemOf(page, id).then((item) =>
    page.evaluate((x) => window.__game?.teleport(x, 0), item.s),
  );

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
});

test.describe('creativity room', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/creativity');
    await expect.poll(() => room(page)).toBe('creativity');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
    await page.evaluate(() => window.__game?.setTimeScale(4));
  });

  test('A/D and the arrow keys turn the sphere, the ghost stays', async ({
    page,
  }) => {
    const before = await state(page);
    await hold(page, 'KeyD', 20);
    const mid = await state(page);
    expect(mid.angle).toBeGreaterThan(before.angle);
    expect(mid.ghost.x).toBe(0);
    expect(mid.ghost.z).toBe(0);
    await hold(page, 'ArrowLeft', 10);
    const after = await state(page);
    expect(after.angle).toBeLessThan(mid.angle);
    expect(after.ghost.x).toBe(0);
  });

  for (const side of ['left', 'right'] as const) {
    test(`the ${side} walk button is visible and turns the sphere (touch)`, async ({
      page,
      isMobile,
    }) => {
      test.skip(!isMobile, 'touch devices only');
      await expect(page.getByTestId('walk-left')).toBeVisible();
      const button = page.getByTestId(`walk-${side}`);
      await expect(button).toBeVisible();
      const before = await state(page);
      const box = await button.boundingBox();
      if (!box) throw new Error('no box');
      const point = {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        id: 1,
      };
      // A real touch held down (a plain tap releases before a frame is drawn).
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [point],
      });
      const poll = expect.poll(async () => (await state(page)).angle);
      if (side === 'right') await poll.toBeGreaterThan(before.angle + 0.1);
      else await poll.toBeLessThan(before.angle - 0.1);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    });
  }

  test('the walk buttons are hidden on desktop, the glasses button stays', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'desktop only');
    await expect(page.getByTestId('walk-left')).toBeHidden();
    await expect(page.getByTestId('walk-right')).toBeHidden();
    await expect(page.getByTestId('glasses-toggle')).toBeVisible();
  });

  test('the bottom hint is the room hint, not the entrance one', async ({
    page,
    isMobile,
  }) => {
    const hint = page.locator('.hint');
    if (isMobile) await expect(hint).toContainText('Tap an element');
    else await expect(hint).toContainText('A/D');
    await expect(hint).not.toContainText('floor');
  });

  test('the shadow question is not asked here', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch devices only');
    await expect(page.getByTestId('shadow-hint')).toBeHidden();
  });

  test('interact opens a panel, Escape closes it', async ({ page }) => {
    await standAt(page, 'item1');
    await expect.poll(async () => (await state(page)).nearItem).toBe('item1');
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('item-panel')).toBeVisible();
    await expect(page.getByTestId('item-panel-close')).toBeFocused();
    expect((await state(page)).panel).toBe('item1');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('item-panel')).toBeHidden();
    expect((await state(page)).panel).toBeNull();
  });

  test('tapping an element makes the ghost walk there', async ({ page }) => {
    const target = (await state(page)).items.find(
      (i) => i.visible && i.id !== 'door',
    );
    if (!target) throw new Error('no visible element');
    const p = await page.evaluate(
      ([x, y, z]) => window.__game?.project(x ?? 0, z ?? 0, y),
      [target.x, target.y + 0.4, target.z],
    );
    if (!p) throw new Error('no projection');
    await page.mouse.click(p.x, p.y);
    await expect
      .poll(async () => (await state(page)).nearItem, { timeout: 20_000 })
      .toBe(target.id);
  });

  for (const id of ['door', 'exit']) {
    test(`the ${id === 'door' ? 'bottom' : 'top'} door leads to the entrance at house 5`, async ({
      page,
    }) => {
      await standAt(page, id);
      await expect.poll(async () => (await state(page)).nearItem).toBe(id);
      await page.keyboard.press('Enter');
      await expect.poll(() => room(page)).toBe('entrance');
      expect(page.url()).toContain('#/entrance');
      const s = await state(page);
      const door = s.houses[4]?.approach;
      if (!door) throw new Error('no house 5');
      expect(Math.hypot(s.ghost.x - door.x, s.ghost.z - door.z)).toBeLessThan(
        1.2,
      );
    });
  }

  test('the party hat is worn here, not in the entrance', async ({ page }) => {
    expect((await state(page)).hat).toBe(true);
    await page.keyboard.press('Enter');
    await expect.poll(() => room(page)).toBe('entrance');
    expect((await state(page)).hat).toBeFalsy();
  });

  test('G and the button switch the glasses; they are off after a revisit', async ({
    page,
  }) => {
    expect((await state(page)).glasses).toBe(false);
    await page.keyboard.press('KeyG');
    await expect.poll(async () => (await state(page)).glasses).toBe(true);
    await page.keyboard.press('KeyG');
    await expect.poll(async () => (await state(page)).glasses).toBe(false);
    const button = page.getByTestId('glasses-toggle');
    await expect(button).toBeVisible();
    await button.click();
    await expect.poll(async () => (await state(page)).glasses).toBe(true);
    await page.keyboard.press('KeyE'); // the ghost stands at the bottom door
    await expect.poll(() => room(page)).toBe('entrance');
    await page.goto('/#/creativity');
    await expect.poll(() => room(page)).toBe('creativity');
    expect((await state(page)).glasses).toBe(false);
  });

  test('screenshots (toon and neon)', async ({ page }, info) => {
    // Screenshots only: the sphere needs a moment to settle after the first frames.
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `test-results/shots/creativity-toon-${info.project.name}.png`,
    });
    await page.keyboard.press('KeyG');
    await expect.poll(async () => (await state(page)).glasses).toBe(true);
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `test-results/shots/creativity-neon-${info.project.name}.png`,
    });
  });
});

test('re-entering without a reload: glasses off, hat on, room UI once, none in the entrance', async ({
  page,
}) => {
  await page.goto('/#/creativity');
  await expect.poll(() => room(page)).toBe('creativity');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  await page.evaluate(() => window.__game?.setTimeScale(4));
  await page.keyboard.press('KeyG');
  await expect.poll(async () => (await state(page)).glasses).toBe(true);
  await page.keyboard.press('Enter'); // the ghost stands at the bottom door
  await expect.poll(() => room(page)).toBe('entrance');
  for (const id of ['glasses-toggle', 'walk-left', 'walk-right'])
    await expect(page.getByTestId(id)).toHaveCount(0);
  // Back through house 5, no page.goto.
  const h = (await state(page)).houses[4];
  if (!h) throw new Error('no house 5');
  const at = {
    x: h.door.x + 0.4 * (h.approach.x - h.door.x),
    z: h.door.z + 0.4 * (h.approach.z - h.door.z),
  };
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x ?? 0, z ?? 0),
    [at.x, at.z],
  );
  await expect.poll(() => room(page)).toBe('creativity');
  const s = await state(page);
  expect(s.glasses).toBe(false);
  expect(s.hat).toBe(true);
  await expect(page.getByTestId('glasses-toggle')).toHaveCount(1);
  await expect(page.getByTestId('walk-left')).toHaveCount(1);
  await expect(page.getByTestId('walk-right')).toHaveCount(1);
  await expect(page.getByTestId('item-panel')).toHaveCount(1);
});

test('house 5 in the entrance garden leads to the creativity room', async ({
  page,
}) => {
  await page.goto('/#/entrance');
  await expect.poll(() => room(page)).toBe('entrance');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  const h = (await state(page)).houses[4];
  if (!h) throw new Error('no house 5');
  const at = {
    x: h.door.x + 0.4 * (h.approach.x - h.door.x),
    z: h.door.z + 0.4 * (h.approach.z - h.door.z),
  };
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x ?? 0, z ?? 0),
    [at.x, at.z],
  );
  await expect.poll(() => room(page)).toBe('creativity');
  expect(page.url()).toContain('#/creativity');
});

test('room title is Creativity in English and Kreativität in German', async ({
  browser,
}) => {
  for (const [lang, title] of [
    ['en', 'Creativity'],
    ['de', 'Kreativität'],
  ] as const) {
    const context = await browser.newContext({ locale: lang });
    await context.addInitScript((l) => {
      Object.defineProperty(navigator, 'languages', { get: () => [l] });
    }, lang);
    const page = await context.newPage();
    await page.goto('/#/creativity');
    await expect(page.getByTestId('room-title')).toHaveText(title);
    await context.close();
  }
});
