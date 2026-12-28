import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type State = {
  room: string;
  angle: number;
  boat: boolean;
  hat: boolean | undefined;
  terrain: string;
  ghost: Pt;
  chase: { distance: number; full: number };
  hut: { door: Pt; radius: number };
  bounds: number;
  houses: { door: Pt; approach: Pt }[];
  interacts: number;
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as unknown as State);
const room = (page: Page) => state(page).then((s) => s?.room);
const firstHouse = async (page: Page) => {
  const house = (await state(page)).houses[0];
  if (!house) throw new Error('no house');
  return house;
};
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const teleport = (page: Page, p: Pt) =>
  page.evaluate(
    ([x, z]) => window.__game?.teleport(x ?? 0, z ?? 0),
    [p.x, p.z],
  );
/** Holds a key while the page runs a number of frames (no fixed wait). */
/** Signed angle difference from `from` to `to`, in (-pi, pi]. */
function turned(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

async function hold(page: Page, key: string, frames: number) {
  await page.keyboard.down(key);
  await page.evaluate(async (k) => {
    for (let i = 0; i < k; i++)
      await new Promise((r) => requestAnimationFrame(r));
  }, frames);
  await page.keyboard.up(key);
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
});

test('direct load: the room opens without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/#/leviathan');
  await expect.poll(() => room(page)).toBe('leviathan');
  const hasGl = await hasWebGL(page);
  if (hasGl)
    await expect.poll(async () => (await state(page)).terrain).toBe('land');
  expect(errors.filter((e) => !/WebGL|GPU stall/i.test(e))).toEqual([]);
});

test.describe('leviathan room', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/leviathan');
    await expect.poll(() => room(page)).toBe('leviathan');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  });

  test('W moves forward, S backward, A/D only turn', async ({ page }) => {
    const a = await state(page);
    // Few frames: a slow browser steps up to 0.1 s per frame, and the angle wraps at pi.
    await hold(page, 'KeyD', 4);
    const b = await state(page);
    expect(turned(a.angle, b.angle)).toBeLessThan(0);
    expect(dist(b.ghost, a.ghost)).toBeLessThan(0.001);
    await hold(page, 'KeyA', 4);
    expect(turned(b.angle, (await state(page)).angle)).toBeGreaterThan(0);

    const c = await state(page);
    await hold(page, 'ArrowUp', 20);
    const d = await state(page);
    const moved = { x: d.ghost.x - c.ghost.x, z: d.ghost.z - c.ghost.z };
    // Forward is the looking direction (sin, cos).
    expect(
      moved.x * Math.sin(c.angle) + moved.z * Math.cos(c.angle),
    ).toBeGreaterThan(0.3);
    await hold(page, 'ArrowDown', 20);
    const e = await state(page);
    expect(
      (e.ghost.x - d.ghost.x) * Math.sin(d.angle) +
        (e.ghost.z - d.ghost.z) * Math.cos(d.angle),
    ).toBeLessThan(-0.1);
  });

  test('the boat appears in the sea and goes away on land', async ({
    page,
  }) => {
    expect((await state(page)).boat).toBe(false);
    await teleport(page, { x: 12, z: 12 });
    await expect.poll(async () => (await state(page)).boat).toBe(true);
    await teleport(page, { x: -12, z: -12 });
    await expect.poll(async () => (await state(page)).boat).toBe(false);
  });

  test('the ghost wears the captain hat, the camera stays behind it', async ({
    page,
  }) => {
    expect((await state(page)).hat).toBe(true);
    const s = await state(page);
    expect(s.chase.distance).toBeLessThanOrEqual(s.chase.full);
  });

  test('the ghost never leaves the room', async ({ page }) => {
    await page.evaluate(() => window.__game?.setTimeScale(10));
    await teleport(page, { x: 20, z: 20 });
    await hold(page, 'KeyW', 120);
    const s = await state(page);
    expect(Math.hypot(s.ghost.x, s.ghost.z)).toBeLessThanOrEqual(s.bounds);
  });

  test('walking into the hut leads back to house no. 1', async ({ page }) => {
    const start = await state(page);
    const entrance = 'entrance';
    // Turn round. The page checks the angle in every frame, so the key is
    // released at once when the angle is reached, however slow the frames are.
    await page.keyboard.down('KeyA');
    await page.evaluate(async () => {
      const target = (-3 * Math.PI) / 4;
      const game = window.__game;
      if (!game) throw new Error('no game hook');
      game.setTimeScale(0.5);
      const off = () => {
        const a = (game.state() as { angle: number }).angle;
        return Math.abs(Math.atan2(Math.sin(target - a), Math.cos(target - a)));
      };
      // Scale 0.5 turns about 0.95 rad/s: at most 0.1 rad per frame.
      while (off() > 0.1) await new Promise((r) => requestAnimationFrame(r));
      // Slow the game to the minimum (the time scale is clamped to 0.1) until the key is released: no more turning.
      game.setTimeScale(0);
    });
    await page.keyboard.up('KeyA');
    await page.evaluate(() => window.__game?.setTimeScale(4));
    await page.keyboard.down('KeyW');
    await expect.poll(() => room(page), { timeout: 15_000 }).toBe(entrance);
    await page.keyboard.up('KeyW');
    await expect(page).toHaveURL(/#\/entrance$/);
    const after = await state(page);
    expect(dist(after.ghost, (await firstHouse(page)).approach)).toBeLessThan(
      0.01,
    );
    expect(start.room).toBe('leviathan');
    expect(after.hat).toBeFalsy();
  });

  test('the menu entry leads back in front of house no. 1', async ({
    page,
  }) => {
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-exit')).toHaveText(
      'Back to the entrance garden',
    );
    await page.getByTestId('menu-exit').click();
    await expect.poll(() => room(page)).toBe('entrance');
    const s = await state(page);
    expect(dist(s.ghost, (await firstHouse(page)).approach)).toBeLessThan(0.01);
    expect(s.hat).toBeFalsy();
  });
});

test.describe('entrance to leviathan', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/entrance');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  });

  test('house no. 1 is called Leviathan; its door opens the room', async ({
    page,
  }) => {
    await page.getByTestId('projects-button').click();
    await expect(
      page.getByTestId('projects-panel').locator('[data-pick="house:0"]'),
    ).toHaveText('Leviathan');
    const house = await firstHouse(page);
    // Stand right at the door (inside its reach).
    await teleport(page, {
      x: house.door.x + 0.4 * (house.approach.x - house.door.x),
      z: house.door.z + 0.4 * (house.approach.z - house.door.z),
    });
    await expect(page).toHaveURL(/#\/leviathan$/);
    await expect.poll(() => room(page)).toBe('leviathan');
  });

  test('the projects list leads into the room', async ({ page }) => {
    await page.evaluate(() => window.__game?.setTimeScale(20));
    await page.getByTestId('projects-button').click();
    await page.locator('[data-pick="house:0"]').click();
    await expect(page).toHaveURL(/#\/leviathan$/, { timeout: 25_000 });
    await expect.poll(() => room(page)).toBe('leviathan');
  });
});

test('German: the room has its title', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'de-CH' });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['de'] });
  });
  const page = await context.newPage();
  await page.goto('/#/leviathan');
  await expect.poll(() => room(page)).toBe('leviathan');
  await page.getByTestId('menu-button').click();
  await expect(page.getByTestId('menu-exit')).toHaveText('Zurück zum Vorraum');
  await context.close();
});

/** Presses a button with a real touch and holds it until `release` is called. */
async function touchDown(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error('no box');
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [point],
  });
  return () =>
    cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test.describe('leviathan phone buttons', () => {
  const ids = [
    'lev-forward',
    'lev-backward',
    'lev-left',
    'lev-right',
    'lev-interact',
  ];

  test('five buttons are visible on a touch device, none on desktop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/#/leviathan');
    await expect.poll(() => room(page)).toBe('leviathan');
    for (const id of ids) {
      if (isMobile) await expect(page.getByTestId(id)).toBeVisible();
      else await expect(page.getByTestId(id)).toBeHidden();
    }
  });

  test('the buttons are not in the entrance garden', async ({ page }) => {
    await page.goto('/');
    await expect.poll(() => room(page)).toBe('entrance');
    for (const id of ids) await expect(page.getByTestId(id)).toHaveCount(0);
  });

  test('holding a button moves or turns the figure', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch devices only');
    await page.goto('/#/leviathan');
    await expect.poll(() => room(page)).toBe('leviathan');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');

    const a = await state(page);
    let release = await touchDown(page, 'lev-right');
    await expect
      .poll(async () => turned(a.angle, (await state(page)).angle))
      .toBeLessThan(-0.1);
    await release();
    const b = await state(page);
    release = await touchDown(page, 'lev-left');
    await expect
      .poll(async () => turned(b.angle, (await state(page)).angle))
      .toBeGreaterThan(0.1);
    await release();

    const c = await state(page);
    release = await touchDown(page, 'lev-forward');
    await expect
      .poll(async () => dist((await state(page)).ghost, c.ghost))
      .toBeGreaterThan(0.3);
    await release();
    const d = await state(page);
    release = await touchDown(page, 'lev-backward');
    await expect
      .poll(async () => {
        const e = await state(page);
        return (
          (e.ghost.x - d.ghost.x) * Math.sin(d.angle) +
          (e.ghost.z - d.ghost.z) * Math.cos(d.angle)
        );
      })
      .toBeLessThan(-0.05);
    await release();
  });

  test('the interact button sets the interact action', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch devices only');
    await page.goto('/#/leviathan');
    await expect.poll(() => room(page)).toBe('leviathan');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
    const before = (await state(page)).interacts;
    // One-shot: a short real tap counts once.
    const box = await page.getByTestId('lev-interact').boundingBox();
    if (!box) throw new Error('no box');
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect
      .poll(async () => (await state(page)).interacts)
      .toBe(before + 1);
  });

  test('a tap on the ground does not move the figure', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch devices only');
    await page.goto('/#/leviathan');
    await expect.poll(() => room(page)).toBe('leviathan');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
    const before = await state(page);
    const size = page.viewportSize();
    if (!size) throw new Error('no viewport');
    await page.touchscreen.tap(size.width / 2, size.height * 0.35);
    // A few frames, then compare (no fixed wait).
    await page.evaluate(async () => {
      for (let i = 0; i < 20; i++)
        await new Promise((r) => requestAnimationFrame(r));
    });
    const after = await state(page);
    expect(dist(after.ghost, before.ghost)).toBeLessThan(0.001);
  });
});
