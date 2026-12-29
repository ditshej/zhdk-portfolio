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
    goal: Pt;
    view: { width: number; height: number };
    overhang: number;
    maxStep: number;
  };
  routeHouse: number | null;
  signpostCount: number;
  houses: { title: string; x: number; z: number; door: Pt; approach: Pt }[];
  entrance: { gate: Pt; start: Pt };
  routes: Pt[][];
  ambient: boolean;
  seated: boolean;
  benches: Pt[];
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
  await expect(page).toHaveURL(/#\/entrance$/);
  const s = await state(page);
  expect(s.room).toBe('entrance');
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
  await page.goto('/#/entrance');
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
  const route = start.routes[3];
  const house = start.houses[3];
  const before = route?.[route.length - 2];
  if (!route || !house || !before) throw new Error('no route');
  // Aim closer to the door than `approach`, so the dead zone stays inside the reach.
  const last = {
    x: house.door.x + 0.6 * (house.approach.x - house.door.x),
    z: house.door.z + 0.6 * (house.approach.z - house.door.z),
  };
  // Start about 1.2 units before the last point, on the way in, so no obstacle lies in between.
  const len = Math.hypot(before.x - last.x, before.z - last.z) || 1;
  const startAt = {
    x: last.x + (1.2 * (before.x - last.x)) / len,
    z: last.z + (1.2 * (before.z - last.z)) / len,
  };
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [startAt.x, startAt.z],
  );
  // Slow time: no frame can carry the ghost far past the target, even under load.
  await page.evaluate(() => window.__game?.setTimeScale(0.25));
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
    // Hold until the ghost moved a little or stands at the door (not a fixed time).
    await expect
      .poll(
        async () => {
          const n = await state(page);
          return n.nearHouse !== null || dist(n.ghost, cur.ghost) > 0.1;
        },
        { timeout: 10_000, intervals: [20] },
      )
      .toBe(true);
    for (const k of keys) await page.keyboard.up(k);
  }
  await page.evaluate(() => window.__game?.setTimeScale(1));
  await expect
    .poll(async () => (await state(page)).nearHouse, { timeout: 5_000 })
    .not.toBeNull();
  const at = await state(page);
  await expect(page.getByTestId('door-hint')).toBeVisible();
  await expect(page.getByTestId('door-hint')).toHaveText(
    'Projekt 4 – Diese Tür bleibt zu. Probier den Steg am Teich.',
  );
  expect(at.room).toBe('entrance');
  await page.keyboard.press('Enter');
  expect((await state(page)).room).toBe('entrance');
  await expect(page).toHaveURL(/#\/entrance$/);

  // Walking away hides the hint.
  await page.keyboard.down('s');
  await page.keyboard.down('d');
  await expect(page.getByTestId('door-hint')).toBeHidden({ timeout: 10_000 });
  await page.keyboard.up('s');
  await page.keyboard.up('d');
  // Without WebGL the app logs one error and shows a notice (headless Firefox in the container).
  if (await hasWebGL(page)) expect(errors).toEqual([]);
});

test('the entrance garden loads without console errors and a tap on the ground moves the ghost', async ({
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
  await page.goto('/#/entrance');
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
  const door = s.houses[3];
  if (!door) throw new Error('no door');
  // House 4 is far from the start: put the ghost a few steps before the door, so the tap lands on screen.
  const lead = s.routes[3]?.at(-5);
  if (!lead) throw new Error('no route');
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [lead.x, lead.z],
  );
  await click(door.approach);
  await expect(page.getByTestId('door-hint')).toHaveText(
    'Project 4 – This door stays shut. Try the jetty at the pond.',
    { timeout: 15_000 },
  );
  expect((await state(page)).room).toBe('entrance');
  // Walk back to the entrance: the hint goes away.
  // Walk back along the path (the start itself is off screen from here).
  await click(s.routes[3]?.at(-12) ?? s.entrance.start);
  await expect(page.getByTestId('door-hint')).toBeHidden({ timeout: 15_000 });
  expect((await state(page)).room).toBe('entrance');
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
  // House 1 opens a room at its door: stop a few steps before the door, where the house already hides the ghost.
  const lead = s.routes[0]?.at(-2);
  if (!lead) throw new Error('no route');
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [lead.x, lead.z],
  );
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
  // Walk back along the path (the start itself is off screen from here).
  await click(s.routes[0]?.at(-12) ?? s.entrance.start);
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

/** Taps a point of the world (`y` = height above the floor). */
async function tapAt(page: Page, isMobile: boolean, p: Pt, y = 0) {
  const at = await page.evaluate(
    ([x, z, h]) =>
      window.__game?.project(x as number, z as number, h as number),
    [p.x, p.z, y],
  );
  if (!at) throw new Error('no projection');
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
}

/** Where a world point is on screen, or null when it is outside the safe area. */
async function onScreen(page: Page, p: Pt, y: number, margin = 12) {
  const size = page.viewportSize();
  const at = await page.evaluate(
    ([x, z, h]) =>
      window.__game?.project(x as number, z as number, h as number),
    [p.x, p.z, y],
  );
  return !!(
    size &&
    at &&
    at.x > margin &&
    at.x < size.width - margin &&
    at.y > margin &&
    at.y < size.height - margin
  );
}

/** Waits until the camera focus has reached its goal (the app reports both). */
async function cameraSettled(page: Page, epsilon = 0.02) {
  await expect
    .poll(
      async () => {
        const c = (await state(page)).camera;
        return dist(c.focus, c.goal) < epsilon;
      },
      { intervals: [150], timeout: 20_000 },
    )
    .toBe(true);
}

const HOUSE_TAP_HEIGHT = 1.3;

/** Waits briefly until a tap has chosen `house`; false when something else took it. */
const picked = (page: Page, house: number) =>
  expect
    .poll(async () => (await state(page)).routeHouse, { timeout: 1_500 })
    .toBe(house)
    .then(
      () => true,
      () => false,
    );

/**
 * Taps the house itself (never its sign). The ghost is first teleported onto a
 * route point in front of the house, so the house is safely on screen.
 */
async function tapHouseBody(
  page: Page,
  isMobile: boolean,
  s: State,
  house: number,
) {
  const h = s.houses[house];
  const route = s.routes[house];
  const before = route?.[Math.max(0, (route?.length ?? 0) - 4)];
  if (!h || !route || !before) throw new Error('no house');
  const door = route.at(-1) ?? h;
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [before.x, before.z],
  );
  await cameraSettled(page);
  // The view is clamped to the park, so a house at the edge may be cut off:
  // tap the visible points of the house, closest to its centre first.
  for (const t of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
    for (const y of [HOUSE_TAP_HEIGHT, 0.9, 1.8, 0.5]) {
      const p = { x: h.x + (door.x - h.x) * t, z: h.z + (door.z - h.z) * t };
      if (!(await onScreen(page, p, y, 4))) continue;
      await tapAt(page, isMobile, p, y);
      if (await picked(page, house)) return;
      // Something in front (a tree, a sign) took the tap: stop its walk, try the next point.
      await page.keyboard.press('Escape');
    }
  }
  throw new Error(`no visible point of house ${house}`);
}

/** Picks a house in the "Projects" overlay. */
async function pickProject(page: Page, house: number) {
  await page.getByTestId('projects-button').click();
  await page.locator(`[data-pick="house:${house}"]`).click();
}

// Houses 1, 2, 3 and 5 (index 0, 1, 2, 4) open a room; see leviathan, hub-optcg, reset and creativity specs.
for (const house of [3]) {
  test(`picking house ${house + 1} in the Projects list walks the ghost along the paths to its door`, async ({
    page,
  }) => {
    test.skip(
      !(await hasWebGL(page)),
      'Browser has no WebGL (headless Firefox in the container)',
    );
    await page.goto('/');
    await pickProject(page, house);
    await expect
      .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
      .toBe(house);
    await fast(page, 25);
    await expect
      .poll(async () => (await state(page)).nearHouse, { timeout: 15_000 })
      .toBe(house);
    // The route ends a few steps later, in front of the door.
    await expect
      .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
      .toBeNull();
  });

  test(`a tap on house ${house + 1} itself walks the ghost to its door`, async ({
    page,
    isMobile,
  }) => {
    test.skip(
      !(await hasWebGL(page)),
      'Browser has no WebGL (headless Firefox in the container)',
    );
    await page.goto('/');
    const s = await state(page);
    // tapHouseBody returns once the tap chose this house (routeHouse polled there);
    // the short route may already be over, so it is not polled a second time.
    await tapHouseBody(page, isMobile, s, house);
    await expect
      .poll(async () => (await state(page)).nearHouse, { timeout: 15_000 })
      .toBe(house);
  });
}

test('a key press stops the walk to a house', async ({ page }) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  const s = await state(page);
  await pickProject(page, 4);
  await fast(page);
  await expect
    .poll(async () => dist((await state(page)).ghost, s.ghost), {
      timeout: 30_000,
    })
    .toBeGreaterThan(1);
  expect((await state(page)).routeHouse).toBe(4);
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect
    .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
    .toBeNull();
  const stopped = (await state(page)).ghost;
  // Exception: a negative check needs real frames to pass, there is no state to poll for.
  await page.waitForTimeout(800);
  expect(dist((await state(page)).ghost, stopped)).toBeLessThan(0.05);
  expect((await state(page)).nearHouse).toBeNull();
});

test('a movement key and a tap on the ground both cancel the route', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  const s = await state(page);
  await pickProject(page, 3);
  await expect
    .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
    .toBe(3);
  if (!isMobile) {
    await page.keyboard.down('d');
    await expect
      .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
      .toBeNull();
    await page.keyboard.up('d');
  }
  await pickProject(page, 3);
  await expect
    .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
    .toBe(3);
  await tapAt(page, isMobile, s.entrance.start);
  await expect
    .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
    .toBeNull();
});

test('the ghost walks over a hill and never sinks into it', async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/#/entrance');
  const s = await state(page);
  // The first hill: a straight walk from the start reaches it.
  const hill = s.hills[0];
  if (!hill) throw new Error('no hill');
  await fast(page, 10);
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
    // Exception (screenshots only): let the scene render a few frames first.
    await page.waitForTimeout(400);
    await page.screenshot({
      path: `${process.env['SHOTS_DIR']}/hill-${testInfo.project.name}.png`,
    });
  }
});

test('ambient motion is on, and off with reduced motion', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/#/entrance');
  expect((await state(page)).ambient).toBe(true);
  const calm = await browser.newContext({
    reducedMotion: 'reduce',
    baseURL: baseURL ?? undefined,
  });
  const quiet = await calm.newPage();
  await quiet.goto('/#/entrance');
  expect((await state(quiet)).ambient).toBe(false);
  await calm.close();
});

test('the ghost sits on a bench when it stands still and gets up on a key', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'keyboard test');
  await page.goto('/#/entrance');
  await fast(page);
  const bench = (await state(page)).benches[0];
  if (!bench) throw new Error('no bench');
  expect((await state(page)).seated).toBe(false);
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [bench.x, bench.z + 0.9],
  );
  await expect.poll(async () => (await state(page)).seated).toBe(true);
  await page.keyboard.down('d');
  await expect.poll(async () => (await state(page)).seated).toBe(false);
  await page.keyboard.up('d');
});

test('there are no signposts in the scene', async ({ page }) => {
  await page.goto('/');
  expect((await state(page)).signpostCount).toBe(0);
});

test('the Projects overlay: pick a house, the ghost walks to its door; Escape and a tap outside close it', async ({
  page,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  // German locale (see beforeEach): the button says "Projekte".
  const button = page.getByTestId('projects-button');
  await expect(button).toHaveText('Projekte');
  await button.click();
  const panel = page.getByTestId('projects-panel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-pick]')).toHaveText([
    'Leviathan',
    'Projekt 2',
    'Reset',
    'Projekt 4',
    'Projekt 5',
  ]);
  // Escape closes without moving the ghost.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  expect((await state(page)).routeHouse).toBeNull();
  // A tap outside the card closes it too.
  await button.click();
  await expect(panel).toBeVisible();
  await page
    .getByTestId('projects-overlay')
    .click({ position: { x: 4, y: 4 } });
  await expect(panel).toBeHidden();
  expect((await state(page)).routeHouse).toBeNull();
  // The close button.
  await button.click();
  await panel.locator('.close').click();
  await expect(panel).toBeHidden();
  // Enter on a focused entry picks it.
  // Start close to the door (test hook), so the walk is short under load.
  const near = (await state(page)).routes[3]?.at(-4);
  if (!near) throw new Error('no route');
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [near.x, near.z],
  );
  await button.click();
  await panel.locator('[data-pick="house:3"]').focus();
  await page.keyboard.press('Enter');
  await expect(panel).toBeHidden();
  await expect
    .poll(async () => (await state(page)).routeHouse, { timeout: 5_000 })
    .toBe(3);
  await fast(page, 25);
  await expect
    .poll(async () => (await state(page)).nearHouse, { timeout: 20_000 })
    .toBe(3);
});

test('keys held while the Projects overlay opens do not keep walking the ghost', async ({
  page,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  await fast(page);
  const start = await state(page);
  await page.keyboard.down('w');
  await expect
    .poll(async () => dist((await state(page)).ghost, start.ghost), {
      timeout: 10_000,
    })
    .toBeGreaterThan(0.5);
  // Open the overlay with W still held, then keep holding W.
  await page.evaluate(() =>
    document
      .querySelector<HTMLElement>('[data-testid="projects-button"]')
      ?.click(),
  );
  await expect(page.getByTestId('projects-panel')).toBeVisible();
  await page.keyboard.down('w');
  // Put the ghost on a free point so it could move if W were still active.
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [start.ghost.x, start.ghost.z],
  );
  // Let several frames pass, then check the ghost has not moved.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let n = 0;
        const tick = () =>
          ++n >= 30 ? resolve() : requestAnimationFrame(tick);
        requestAnimationFrame(tick);
      }),
  );
  const after = (await state(page)).ghost;
  expect(dist(after, start.ghost)).toBeLessThan(0.05);
  await page.keyboard.up('w');
});

test('after Escape the focus returns to the Projects button (real Tab navigation)', async ({
  page,
}) => {
  await page.goto('/');
  const button = page.getByTestId('projects-button');
  // Tab until the Projects button has focus.
  for (let i = 0; i < 10; i++) {
    if (await button.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  const panel = page.getByTestId('projects-panel');
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(button).toBeFocused();
});

test('the Projects overlay is in English with the English locale', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('menu-button').click();
  await page.locator('[data-locale="en"]').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('projects-button')).toHaveText('Projects');
});

test('keys do not move the ghost while the Projects overlay is open', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'keyboard test');
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  const start = (await state(page)).ghost;
  await page.getByTestId('projects-button').click();
  await page.keyboard.down('w');
  // Exception: a negative check needs real frames to pass, there is no state to poll for.
  await page.waitForTimeout(600);
  await page.keyboard.up('w');
  expect(dist((await state(page)).ghost, start)).toBeLessThan(0.01);
});

test('the shadow hint: shown once on a touch device, "On" turns shadows on for good', async ({
  page,
  isMobile,
}) => {
  await page.goto('/');
  const hint = page.getByTestId('shadow-hint');
  if (!isMobile) {
    // Desktop: shadows are on by default, no hint.
    await expect(hint).toBeHidden();
    expect(
      ((await state(page)) as unknown as { shadows: boolean }).shadows,
    ).toBe(true);
    return;
  }
  await expect(hint).toBeVisible();
  await expect(hint).toContainText('Schatten');
  expect(((await state(page)) as unknown as { shadows: boolean }).shadows).toBe(
    false,
  );
  await page.getByTestId('shadow-hint-on').tap();
  await expect(hint).toBeHidden();
  await expect
    .poll(
      async () =>
        ((await state(page)) as unknown as { shadows: boolean }).shadows,
    )
    .toBe(true);
  await page.reload();
  await expect(hint).toBeHidden();
  expect(((await state(page)) as unknown as { shadows: boolean }).shadows).toBe(
    true,
  );
});

test('the shadow hint: "No thanks" keeps shadows off and the hint never returns; a menu choice counts too', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'touch devices only');
  await page.goto('/');
  const hint = page.getByTestId('shadow-hint');
  await expect(hint).toBeVisible();
  await page.getByTestId('shadow-hint-no').tap();
  await expect(hint).toBeHidden();
  await page.reload();
  await expect(hint).toBeHidden();
  expect(((await state(page)) as unknown as { shadows: boolean }).shadows).toBe(
    false,
  );
  // A choice in the menu counts as a choice.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(hint).toBeVisible();
  await page.getByTestId('menu-button').tap();
  await page.getByTestId('shadows-switch').tap();
  await expect(hint).toBeHidden();
  await page.reload();
  await expect(hint).toBeHidden();
});

test('a tap on the ground behind a tree: the ghost walks around the tree and arrives', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  const s = await state(page);
  // A tree with a standing spot on each side (the hook throws where nobody can stand).
  let goal: Pt | null = null;
  for (const t of s.trees) {
    const len = Math.hypot(t.x - s.ghost.x, t.z - s.ghost.z) || 1;
    const dir = { x: (t.x - s.ghost.x) / len, z: (t.z - s.ghost.z) / len };
    const a = { x: t.x - dir.x * 2.2, z: t.z - dir.z * 2.2 };
    const b = { x: t.x + dir.x * 2.2, z: t.z + dir.z * 2.2 };
    const ok = await page.evaluate(
      ([ax, az, bx, bz]) => {
        try {
          window.__game?.teleport(bx as number, bz as number);
          window.__game?.teleport(ax as number, az as number);
          return true;
        } catch {
          return false;
        }
      },
      [a.x, a.z, b.x, b.z],
    );
    if (!ok || !(await onScreen(page, b, 0, 40))) continue;
    await tapAt(page, isMobile, b);
    // A house in front of the spot takes the tap: stop that walk, try the next tree.
    await expect
      .poll(async () => {
        const cur = await state(page);
        return cur.target !== null || cur.routeHouse !== null;
      })
      .toBe(true);
    if ((await state(page)).routeHouse !== null) {
      await page.keyboard.press('Escape');
      continue;
    }
    goal = b;
    break;
  }
  if (!goal) throw new Error('no tree with free spots on both sides');
  await expect
    .poll(async () => dist((await state(page)).ghost, goal as Pt), {
      timeout: 20_000,
    })
    .toBeLessThan(0.3);
});

test('walking past house 4 near its door: the camera moves smoothly', async ({
  page,
  isMobile,
}) => {
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await page.goto('/');
  const s = await state(page);
  const route = s.routes[3];
  if (!route) throw new Error('no route');
  // Start a few steps before the door's reach (4 units) and walk to the door and away again.
  const from = route[Math.max(0, route.length - 8)] as Pt;
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [from.x, from.z],
  );
  await page.evaluate(() => window.__game?.resetCameraStats());
  await pickProject(page, 3);
  await expect
    .poll(async () => (await state(page)).nearHouse, { timeout: 20_000 })
    .toBe(3);
  // Walk away again (a tap on the ground at the start of the branch).
  await tapAt(page, isMobile, from);
  await expect
    .poll(async () => (await state(page)).nearHouse, { timeout: 20_000 })
    .toBeNull();
  // The camera blends out over a moment; let it settle, then read the largest step per 1/60 s.
  await cameraSettled(page, 0.01);
  expect((await state(page)).camera.maxStep).toBeLessThan(0.15);
});
