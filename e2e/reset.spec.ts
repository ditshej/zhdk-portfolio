import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type Circle = Pt & { r: number };
type State = {
  room: string;
  ghost: Pt;
  disc: { radius: number; ghostRadius: number };
  companions: ({ id: string } & Circle)[];
  spots: Record<string, Circle>;
  torches: { present: boolean }[];
  houses: { door: Pt; approach: Pt; targetRoom: string | null }[];
  routes: Pt[][];
  camera: { focus: Pt; kind: string; goal?: unknown; maxStep?: number };
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as State);
const fast = (page: Page, n = 8) =>
  page.evaluate((k) => window.__game?.setTimeScale(k), n);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const teleport = (page: Page, p: Pt) =>
  page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [p.x, p.z],
  );
const atDoor = (h: { door: Pt; approach: Pt }): Pt => ({
  x: h.door.x + 0.4 * (h.approach.x - h.door.x),
  z: h.door.z + 0.4 * (h.approach.z - h.door.z),
});

test.beforeEach(async ({ context, page }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
});

test('house 3 opens the room; coming back the ghost stands in front of it', async ({
  page,
}) => {
  await page.goto('/#/entrance');
  const s = await state(page);
  const house = s.houses[2];
  if (!house) throw new Error('no house');
  expect(house.targetRoom).toBe('reset');
  await teleport(page, atDoor(house));
  await expect(page).toHaveURL(/#\/reset$/);
  await expect.poll(async () => (await state(page)).room).toBe('reset');
  await page.getByTestId('menu-button').click();
  await expect(page.getByTestId('menu-exit')).toHaveText(
    'Back to the entrance garden',
  );
  await page.getByTestId('menu-exit').click();
  await expect(page).toHaveURL(/#\/entrance$/);
  await expect.poll(async () => (await state(page)).room).toBe('entrance');
  expect(
    dist(
      (await state(page)).houses[2]?.approach as Pt,
      (await state(page)).ghost as Pt,
    ),
  ).toBeLessThan(0.01);
});

test('the camera debug state only holds values of the active camera', async ({
  page,
}) => {
  await page.goto('/#/reset');
  await expect.poll(async () => (await state(page)).room).toBe('reset');
  const cam = (await state(page)).camera;
  expect(cam.kind).toBe('pose');
  expect(cam.focus).toBeDefined();
  expect(cam.goal).toBeUndefined();
  expect(cam.maxStep).toBeUndefined();
});

test('the projects list leads the ghost to house 3 and into the room', async ({
  page,
}) => {
  await page.goto('/#/entrance');
  // Start a few steps from the door (test hook) so the walk is short under load, and walk in
  // real time: with big fast-forward steps the ghost can stop just short of the door.
  const route = (await state(page)).routes[2];
  const near = route?.at(-5);
  if (!near) throw new Error('no route');
  await teleport(page, near);
  await page.getByTestId('projects-button').click();
  await expect(page.locator('[data-pick="house:2"]')).toHaveText('Reset');
  await page.locator('[data-pick="house:2"]').click();
  await expect(page).toHaveURL(/#\/reset$/, { timeout: 22_000 });
  await expect.poll(async () => (await state(page)).room).toBe('reset');
});

test.describe('in the room', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/#/reset');
    await expect.poll(async () => (await state(page)).room).toBe('reset');
    await fast(page, 8);
  });

  test('has the round room with 7 torches and three companions', async ({
    page,
  }) => {
    const s = await state(page);
    expect(s.torches.filter((t) => t.present)).toHaveLength(7);
    expect(s.torches).toHaveLength(8);
    expect(s.companions.map((c) => c.id).sort()).toEqual([
      'aldir',
      'dwarf',
      'halfling',
    ]);
  });

  test('a held arrow key moves the figure and keeps it inside the circle', async ({
    page,
  }) => {
    const start = (await state(page)).ghost;
    await page.keyboard.down('ArrowDown');
    await expect
      .poll(async () => (await state(page)).ghost.z)
      .toBeGreaterThan(start.z + 2);
    // Hold on for long: the figure reaches the wall and slides along it.
    await teleport(page, { x: 0, z: 9 });
    await page.keyboard.down('d');
    for (let i = 0; i < 6; i++) {
      await expect
        .poll(async () => {
          const g = (await state(page)).ghost;
          return Math.hypot(g.x, g.z);
        })
        .toBeLessThanOrEqual(12 - 0.45 + 1e-3);
    }
    await page.keyboard.up('ArrowDown');
    await page.keyboard.up('d');
    const end = (await state(page)).ghost;
    expect(end.x).toBeGreaterThan(3);
  });

  test('a tap behind a companion walks around it', async ({ page }) => {
    const s = await state(page);
    const dwarf = s.companions.find((c) => c.id === 'dwarf') as Circle;
    // Stand on the left of the dwarf, tap on the right of it.
    const from = { x: dwarf.x - 3, z: dwarf.z };
    await teleport(page, from);
    const goal = { x: dwarf.x + 3, z: dwarf.z };
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [goal.x, goal.z],
    );
    if (!at) throw new Error('no projection');
    await page.mouse.click(at.x, at.y);
    let minGap = Infinity;
    await expect
      .poll(async () => {
        const g = (await state(page)).ghost;
        for (const c of s.companions)
          minGap = Math.min(minGap, dist(g, c) - c.r - s.disc.ghostRadius);
        return dist(g, goal);
      })
      .toBeLessThan(0.3);
    expect(minGap).toBeGreaterThanOrEqual(-0.02);
  });

  test('the big passage leads back to house 3', async ({ page }) => {
    const passage = (await state(page)).spots['passage'] as Circle;
    await teleport(page, { x: 0, z: passage.z + 2.5 });
    await page.keyboard.down('w');
    await expect(page).toHaveURL(/#\/entrance$/, { timeout: 15_000 });
    await page.keyboard.up('w');
    await expect.poll(async () => (await state(page)).room).toBe('entrance');
    const cur = await state(page);
    expect(dist(cur.ghost, cur.houses[2]?.approach as Pt)).toBeLessThan(0.01);
  });

  test('Escape does not leave the room', async ({ page }) => {
    await page.keyboard.press('Escape');
    await page.keyboard.press('e');
    expect((await state(page)).room).toBe('reset');
    await expect(page).toHaveURL(/#\/reset$/);
  });

  test('screenshots of the room', async ({ page }, info) => {
    // Screenshots only: a fixed wait for the painted light to settle is fine here.
    await page.waitForTimeout(300);
    await page.screenshot({ path: info.outputPath('reset.png') });
    await info.attach('reset', {
      path: info.outputPath('reset.png'),
      contentType: 'image/png',
    });
  });
});

test.describe('language', () => {
  test('room title and house name in German', async ({ browser }) => {
    const context = await browser.newContext({ locale: 'de-CH' });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'languages', { get: () => ['de'] });
    });
    const page = await context.newPage();
    test.skip(!(await hasWebGL(page)), 'Browser has no WebGL');
    await page.goto('/#/reset');
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-exit')).toHaveText(
      'Zurück zum Vorraum',
    );
    await expect(page.getByTestId('menu-panel')).toContainText('Reset');
    await context.close();
  });
});
