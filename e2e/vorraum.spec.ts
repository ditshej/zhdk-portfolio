import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type State = {
  room: string;
  ghost: Pt;
  ghostY: number;
  groundY: number;
  hills: (Pt & { r: number })[];
  target: Pt | null;
  nearHouse: number | null;
  houseOpacity: number[];
  treeOpacity: number[];
  treeHideSpots: Pt[];
  trees: Pt[];
  shadow: { x: number; y: number; z: number };
  camera: {
    focus: Pt;
    view: { width: number; height: number };
    overhang: number;
  };
  houses: { title: string; door: Pt; approach: Pt }[];
  entrance: { gate: Pt; start: Pt };
  routes: Pt[][];
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as State);
/** Runs the simulation faster (e2e build only), so long walks stay short in slow software WebGL. */
const fast = (page: Page, n = 8) =>
  page.evaluate((k) => window.__game?.setTimeScale(k), n);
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
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/#/vorraum');
  const start = await state(page);
  // A key moves the ghost. Hold it until the ghost moved; under load, frames are slow.
  await page.keyboard.down('w');
  await expect
    .poll(async () => dist((await state(page)).ghost, start.ghost), {
      timeout: 10_000,
    })
    .toBeGreaterThan(1);
  await page.keyboard.up('w');
  await expect(page.getByTestId('door-hint')).toBeHidden();

  // The test hook takes the ghost to the path before the door; the last steps use the keyboard.
  const route = start.routes[0];
  const house = start.houses[0];
  const before = route?.[route.length - 2];
  if (!route || !house || !before) throw new Error('no route');
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [before.x, before.z],
  );
  // Aim closer to the door than `approach`, so the dead zone stays inside the reach.
  const last = {
    x: house.door.x + 0.6 * (house.approach.x - house.door.x),
    z: house.door.z + 0.6 * (house.approach.z - house.door.z),
  };
  for (let i = 0; i < 60; i++) {
    const cur = await state(page);
    const dx = last.x - cur.ghost.x;
    const dz = last.z - cur.ghost.z;
    if (Math.hypot(dx, dz) < 0.25 || cur.nearHouse !== null) break;
    // Screen right = (+x, -z); screen up = (-x, -z).
    const right = (dx - dz) / Math.SQRT2;
    const up = (-dx - dz) / Math.SQRT2;
    const keys = [
      Math.abs(right) > 0.15 ? (right > 0 ? 'd' : 'a') : null,
      Math.abs(up) > 0.15 ? (up > 0 ? 'w' : 's') : null,
    ].filter((k): k is string => k !== null);
    for (const k of keys) await page.keyboard.down(k);
    // Hold until the ghost moved a little (not a fixed time).
    await expect
      .poll(async () => dist((await state(page)).ghost, cur.ghost), {
        timeout: 5_000,
      })
      .toBeGreaterThan(0.15);
    for (const k of keys) await page.keyboard.up(k);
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
  await expect(page.getByTestId('door-hint')).toBeHidden({ timeout: 10_000 });
  await page.keyboard.up('s');
  await page.keyboard.up('d');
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
  await fast(page);
  const s = await state(page);
  const to = s.routes[0]?.[2];
  if (!to) throw new Error('no route');
  const at = await page.evaluate(
    ([x, z]) => window.__game?.project(x as number, z as number),
    [to.x, to.z],
  );
  if (!at) throw new Error('no projection');
  if (process.env['SHOTS_DIR']) {
    // Exception (screenshots only): let the scene render a few frames first.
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
  await fast(page);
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
  await fast(page);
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
  // Exception (screenshot only): wait for the fade to settle visually.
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

test('the camera shows at most a narrow edge outside the park, at the start and while walking', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  await fast(page, 25);
  const s = await state(page);
  expect(s.camera.overhang).toBeLessThanOrEqual(0.1);
  // The ghost is on screen at the start.
  const at = await page.evaluate(
    ([x, z]) => window.__game?.project(x as number, z as number),
    [s.ghost.x, s.ghost.z],
  );
  const size = page.viewportSize();
  if (!at || !size) throw new Error('no projection');
  expect(at.x).toBeGreaterThan(0);
  expect(at.x).toBeLessThan(size.width);
  expect(at.y).toBeGreaterThan(0);
  expect(at.y).toBeLessThan(size.height);
  // Walk along the main path; the view stays inside the limit.
  const route = s.routes[1] ?? [];
  // The route has many close points; every fourth one (and the last) is enough to cover the walk.
  const stops = route.filter(
    (_, i) => i > 0 && (i % 4 === 0 || i === route.length - 1),
  );
  for (const p of stops) {
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [p.x, p.z],
    );
    if (!at) throw new Error('no projection');
    if (isMobile) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    // Sample the overhang on every poll, so it is also checked while walking.
    let maxOverhang = 0;
    await expect
      .poll(
        async () => {
          const cur = await state(page);
          maxOverhang = Math.max(maxOverhang, cur.camera.overhang);
          return cur.target;
        },
        { timeout: 15_000 },
      )
      .toBeNull();
    expect(maxOverhang).toBeLessThanOrEqual(0.1);
  }
});

test('a tree that hides the ghost turns transparent', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  await fast(page);
  const s = await state(page);
  expect(s.treeOpacity.every((o) => o === 1)).toBe(true);
  // The ghost walks in straight lines and does not path-find: take a spot
  // that no other tree blocks on the line from the start.
  const clear = (p: Pt) =>
    s.trees.every((t) => {
      const dx = p.x - s.ghost.x;
      const dz = p.z - s.ghost.z;
      const u = Math.max(
        0,
        Math.min(
          1,
          ((t.x - s.ghost.x) * dx + (t.z - s.ghost.z) * dz) /
            (dx * dx + dz * dz),
        ),
      );
      return (
        Math.hypot(s.ghost.x + u * dx - t.x, s.ghost.z + u * dz - t.z) > 1.4 ||
        dist(t, p) < 2
      );
    });
  const spot = [...s.treeHideSpots]
    .filter(clear)
    .sort((a, b) => dist(a, s.ghost) - dist(b, s.ghost))[0];
  if (!spot) throw new Error('no spot behind a tree');
  const click = async (p: Pt) => {
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [p.x, p.z],
    );
    if (!at) throw new Error('no projection');
    if (isMobile) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
  };
  await click(spot);
  await expect
    .poll(async () => Math.min(...(await state(page)).treeOpacity), {
      timeout: 30_000,
    })
    .toBeLessThan(1);
  // Fading back in uses the same code as the houses (see the house test above).
});

test('the shadow follows the ghost at a fixed height', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  await fast(page);
  const s = await state(page);
  expect(dist(s.shadow, s.ghost)).toBeLessThan(0.01);
  const to = s.routes[0]?.[2];
  if (!to) throw new Error('no route');
  const at = await page.evaluate(
    ([x, z]) => window.__game?.project(x as number, z as number),
    [to.x, to.z],
  );
  if (!at) throw new Error('no projection');
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  await expect
    .poll(async () => dist((await state(page)).ghost, s.ghost), {
      timeout: 15_000,
    })
    .toBeGreaterThan(1);
  const moved = await state(page);
  expect(dist(moved.shadow, moved.ghost)).toBeLessThan(0.5);
  await expect
    .poll(
      async () => {
        const n = await state(page);
        return n.target === null && dist(n.shadow, n.ghost) < 0.05;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  const later = await state(page);
  expect(dist(later.shadow, later.ghost)).toBeLessThan(0.05);
  expect(later.shadow.y).toBe(s.shadow.y);
});

test('the hint shows only the tap text on touch devices and the keys on desktop', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  const hint = page.locator('.hint');
  if (isMobile) {
    await expect(hint).toHaveText('Tippe auf den Boden, um zu laufen');
    const box = await hint.boundingBox();
    expect(box?.height ?? 99).toBeLessThan(40); // one line
  } else {
    await expect(hint).toContainText('WASD');
  }
});

test('the ghost walks over a hill and never sinks into it', async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/#/vorraum');
  const s = await state(page);
  // The first hill: a straight walk from the start reaches it.
  const hill = s.hills[0];
  if (!hill) throw new Error('no hill');
  test.setTimeout(90_000);
  const click = async (p: Pt) => {
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [p.x, p.z],
    );
    if (!at) throw new Error('no projection');
    if (isMobile) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
  };
  let sawSlope = false;
  await expect
    .poll(
      async () => {
        const cur = await state(page);
        if (cur.target === null) {
          // The hill is off screen: tap in hops of at most 6 units towards it.
          const d = dist(cur.ghost, hill);
          const k = Math.min(1, 6 / Math.max(d, 1e-6));
          await click({
            x: cur.ghost.x + (hill.x - cur.ghost.x) * k,
            z: cur.ghost.z + (hill.z - cur.ghost.z) * k,
          });
        }
        // Never below the ground (the ghost hovers above the surface).
        expect(cur.ghostY).toBeGreaterThanOrEqual(cur.groundY);
        if (cur.groundY > 0.3) sawSlope = true;
        return sawSlope && dist(cur.ghost, hill) < 1.5;
      },
      { timeout: 60_000, intervals: [50] },
    )
    .toBe(true);
  if (process.env['SHOTS_DIR']) {
    await page.waitForTimeout(400);
    await page.screenshot({
      path: `${process.env['SHOTS_DIR']}/hill-${testInfo.project.name}.png`,
    });
  }
});
