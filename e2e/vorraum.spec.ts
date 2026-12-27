import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type State = {
  room: string;
  ghost: Pt;
  target: Pt | null;
  nearHouse: number | null;
  houseOpacity: number[];
  houses: { title: string; door: Pt; approach: Pt }[];
  entrance: { gate: Pt; start: Pt };
  routes: Pt[][];
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as State);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', {
      get: () => ['de-CH', 'de'],
    });
  });
});

test('the garden is the start room and the ghost starts behind the glass door', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/#\/vorraum$/);
  const s = await state(page);
  expect(s.room).toBe('vorraum');
  expect(s.houses).toHaveLength(5);
  // On the entrance path, just inside the glass door (same angle, smaller radius).
  expect(dist(s.ghost, s.entrance.start)).toBeLessThan(0.01);
  expect(dist(s.ghost, s.entrance.gate)).toBeLessThan(2);
  expect(s.ghost.x).toBeCloseTo(s.ghost.z);
  await expect(page.getByTestId('door-hint')).toBeHidden();
  // Test rooms never show up for visitors in the menu of a production build; here they exist.
  await expect(page.getByTestId('menu-button')).toBeVisible();
});

test('keyboard: the ghost walks to a door, the hint shows and the door stays closed', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'keyboard test');
  // Software WebGL under many parallel workers is slow; give the steering loop room.
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/#/vorraum');
  const start = await state(page);
  // Hold a key until the ghost moved; under load, frames are slow and a fixed time is flaky.
  await page.keyboard.down('w');
  await expect
    .poll(async () => dist((await state(page)).ghost, start.ghost), {
      timeout: 10_000,
    })
    .toBeGreaterThan(1);
  await page.keyboard.up('w');
  await expect(page.getByTestId('door-hint')).toBeHidden();

  // Follow the route of house 0 along the paths with simple steering from the test state.
  const route = start.routes[0];
  const house = start.houses[0];
  if (!route || !house) throw new Error('no route');
  // Aim closer to the door than `approach`, so the dead zone stays inside the reach.
  const last = {
    x: house.door.x + 0.6 * (house.approach.x - house.door.x),
    z: house.door.z + 0.6 * (house.approach.z - house.door.z),
  };
  const goals = [...route.slice(1, -1), last];
  for (const goal of goals) {
    // Waypoints need only a rough hit; the last one must be close enough for the door reach.
    const tolerance = goal === last ? 0.25 : 0.6;
    for (let i = 0; i < 200; i++) {
      const cur = await state(page);
      const dx = goal.x - cur.ghost.x;
      const dz = goal.z - cur.ghost.z;
      if (Math.hypot(dx, dz) < tolerance || cur.nearHouse !== null) break;
      // Screen right = (+x, -z); screen up = (-x, -z).
      const right = (dx - dz) / Math.SQRT2;
      const up = (-dx - dz) / Math.SQRT2;
      const keys = [
        Math.abs(right) > 0.15 ? (right > 0 ? 'd' : 'a') : null,
        Math.abs(up) > 0.15 ? (up > 0 ? 'w' : 's') : null,
      ].filter((k): k is string => k !== null);
      for (const k of keys) await page.keyboard.down(k);
      await page.waitForTimeout(100);
      for (const k of keys) await page.keyboard.up(k);
    }
    if ((await state(page)).nearHouse !== null) break;
  }
  await expect
    .poll(async () => (await state(page)).nearHouse, { timeout: 5_000 })
    .not.toBeNull();
  const at = await state(page);
  await expect(page.getByTestId('door-hint')).toBeVisible();
  await expect(page.getByTestId('door-hint')).toHaveText(
    `Projekt ${(at.nearHouse ?? 0) + 1} – Bald geöffnet`,
  );
  expect(at.room).toBe('vorraum');
  await page.keyboard.press('Enter');
  expect((await state(page)).room).toBe('vorraum');
  await expect(page).toHaveURL(/#\/vorraum$/);

  // Walking away hides the hint.
  await page.keyboard.down('s');
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('s');
  await page.keyboard.up('d');
  await expect(page.getByTestId('door-hint')).toBeHidden();
  // Without WebGL the app logs one error and shows a notice (headless Firefox in the container).
  if (await hasWebGL(page)) expect(errors).toEqual([]);
});

test('the Vorraum loads without console errors and a tap on the ground moves the ghost', async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/#/vorraum');
  const s = await state(page);
  const to = s.routes[0]?.[2];
  if (!to) throw new Error('no route');
  const at = await page.evaluate(
    ([x, z]) => window.__game?.project(x as number, z as number),
    [to.x, to.z],
  );
  if (!at) throw new Error('no projection');
  if (process.env['SHOTS_DIR']) {
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${process.env['SHOTS_DIR']}/start-${testInfo.project.name}.png`,
    });
  }
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  await expect
    .poll(async () => dist((await state(page)).ghost, s.ghost), {
      timeout: 15_000,
    })
    .toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('click/tap: the ghost walks to a door, the hint shows in English, then goes away', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  await page.locator('[data-locale="en"]').click();
  await page.keyboard.press('Escape');
  const click = async (p: Pt) => {
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [p.x, p.z],
    );
    if (!at) throw new Error('no projection');
    if (isMobile) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
  };
  const s = await state(page);
  const door = s.houses[1];
  if (!door) throw new Error('no door');
  await click(door.approach);
  await expect(page.getByTestId('door-hint')).toHaveText(
    'Project 2 – Opening soon',
    { timeout: 15_000 },
  );
  expect((await state(page)).room).toBe('vorraum');
  // Walk back to the entrance: the hint goes away.
  await click(s.entrance.start);
  await expect(page.getByTestId('door-hint')).toBeHidden({ timeout: 15_000 });
  expect((await state(page)).room).toBe('vorraum');
});

test('a house that hides the ghost turns transparent and solid again', async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  const click = async (p: Pt) => {
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [p.x, p.z],
    );
    if (!at) throw new Error('no projection');
    if (isMobile) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
  };
  const s = await state(page);
  expect(s.houseOpacity.every((o) => o === 1)).toBe(true);
  const door = s.houses[0];
  if (!door) throw new Error('no door');
  await click(door.approach);
  await expect
    .poll(async () => (await state(page)).houseOpacity[0], {
      timeout: 15_000,
    })
    .toBeLessThan(0.5);
  await page.waitForTimeout(400);
  await page.screenshot({
    path: testInfo.outputPath(`door-project-1-${testInfo.project.name}.png`),
  });
  await click(s.entrance.start);
  await expect
    .poll(async () => (await state(page)).houseOpacity[0], {
      timeout: 15_000,
    })
    .toBe(1);
});
