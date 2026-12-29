import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type State = {
  room: string;
  ghost: Pt;
  onJetty: boolean;
  jettyEnd: Pt;
  jump: { jumping: boolean; dwell: number; armed: boolean; wantJump: boolean };
  houses: { approach: Pt }[];
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as unknown as State);
const room = (page: Page) => state(page).then((s) => s?.room);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const fast = (page: Page, n = 8) =>
  page.evaluate((k) => window.__game?.setTimeScale(k), n);
const teleport = (page: Page, p: Pt) =>
  page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [p.x, p.z],
  );

// Spots in the frame of the entrance garden; the mirror garden has x and z swapped.
const END: Pt = { x: -2.55, z: -5 };
const MID: Pt = { x: -0.5, z: -5 };
const LAND: Pt = { x: 2.6, z: -5 };
const SIGN: Pt = { x: -2.92, z: -5 };
const SIGN_HEIGHT = 1.3;
const swap = (p: Pt): Pt => ({ x: p.z, z: p.x });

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

/** Waits until the camera has caught up with its goal after a teleport. */
async function cameraSettled(page: Page) {
  await expect
    .poll(
      async () => {
        const s = (await page.evaluate(() =>
          window.__game?.state(),
        )) as unknown as { camera: { focus: Pt; goal: Pt } };
        return dist(s.camera.focus, s.camera.goal) < 0.02;
      },
      { intervals: [150], timeout: 20_000 },
    )
    .toBe(true);
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
});

for (const garden of ['entrance', 'mirror-garden'] as const) {
  const mirrored = garden === 'mirror-garden';
  const other = mirrored ? 'entrance' : 'mirror-garden';
  // Maps a spot of the entrance garden to this garden.
  const at = (p: Pt) => (mirrored ? swap(p) : p);

  test.describe(`jetty in the ${garden}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/#/${garden}`);
      await expect.poll(() => room(page)).toBe(garden);
      test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
      await fast(page);
    });

    test('a tap from the land onto the jetty walks over the deck', async ({
      page,
      isMobile,
    }) => {
      // On the mirror side the living room stands near there: start on the grass west of it.
      await teleport(page, mirrored ? { x: -9, z: 1 } : { x: 3.2, z: -2.5 });
      await cameraSettled(page);
      await tapAt(page, isMobile, at(MID));
      await expect
        .poll(async () => dist((await state(page)).ghost, at(MID)), {
          timeout: 15_000,
        })
        .toBeLessThan(0.3);
      expect((await state(page)).onJetty).toBe(true);
      expect(await room(page)).toBe(garden);
    });

    test('a tap on the jetty from inside the living room finds the way out', async ({
      page,
      isMobile,
    }) => {
      test.skip(!mirrored, 'the living room is only in the mirror garden');
      await fast(page, 20);
      // Between shelf and table, the spot that used to end in a corner.
      await teleport(page, { x: -2.5, z: 3.2 });
      await cameraSettled(page);
      await tapAt(page, isMobile, at(MID));
      await expect
        .poll(async () => dist((await state(page)).ghost, at(MID)), {
          timeout: 15_000,
        })
        .toBeLessThan(0.3);
      expect((await state(page)).onJetty).toBe(true);
    });

    test('a tap on the land walks off the jetty', async ({
      page,
      isMobile,
    }) => {
      await teleport(page, at(MID));
      await cameraSettled(page);
      // On the mirror side the living room stands near there: aim at the grass west of it.
      const goal = mirrored ? { x: -9, z: 1 } : { x: 3.2, z: -2.5 };
      await tapAt(page, isMobile, goal);
      await expect
        .poll(async () => dist((await state(page)).ghost, goal), {
          timeout: 15_000,
        })
        .toBeLessThan(0.5);
      expect((await state(page)).onJetty).toBe(false);
    });

    test('standing at the end of the jetty for a moment jumps to the other garden', async ({
      page,
      isMobile,
    }) => {
      await teleport(page, at(MID));
      await cameraSettled(page);
      // Walk to the end with a tap on the deck (the end spot itself).
      await tapAt(page, isMobile, at(END));
      await expect.poll(() => room(page), { timeout: 20_000 }).toBe(other);
      await expect(page).toHaveURL(new RegExp(`#/${other}$`));
      const s = await state(page);
      // The ghost climbs out of the pond at the end of the other jetty, without a new jump.
      expect(s.onJetty).toBe(true);
      expect(dist(s.ghost, mirrored ? END : swap(END))).toBeLessThan(0.1);
      expect(s.jump.armed).toBe(false);
    });

    test('a tap on the Jump sign walks to the end and jumps at once', async ({
      page,
      isMobile,
    }) => {
      // Real time: the jump lasts only a moment at a higher time scale and could pass unseen.
      await fast(page, 1);
      await teleport(page, at(MID));
      await cameraSettled(page);
      await tapAt(page, isMobile, at(SIGN), SIGN_HEIGHT);
      await expect
        .poll(async () => (await state(page)).jump.jumping, {
          timeout: 15_000,
        })
        .toBe(true);
      // Taken at once on arrival, not after the dwell time (it stops counting in the air).
      expect((await state(page)).jump.dwell).toBeLessThan(0.5);
      await expect.poll(() => room(page), { timeout: 20_000 }).toBe(other);
      await expect(page).toHaveURL(new RegExp(`#/${other}$`));
    });

    test('a walk along the land does not jump', async ({ page }) => {
      // Landing in front of the jetty: not at the end, so no jump however long.
      await teleport(page, at(LAND));
      await expect.poll(async () => (await state(page)).jump.dwell).toBe(0);
      expect(await room(page)).toBe(garden);
    });
  });
}

test('the menu entry back from the mirror garden puts the ghost at the end of the entrance jetty', async ({
  page,
}) => {
  await page.goto('/#/mirror-garden');
  await expect.poll(() => room(page)).toBe('mirror-garden');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  await page.getByTestId('menu-button').click();
  await page.getByTestId('menu-exit').click();
  await expect.poll(() => room(page)).toBe('entrance');
  const s = await state(page);
  expect(s.onJetty).toBe(true);
  expect(dist(s.ghost, END)).toBeLessThan(0.1);
});

test('house 4 shows the jetty hint at its door and stays shut; house 3 keeps its notice', async ({
  page,
}) => {
  await page.goto('/#/entrance');
  await expect.poll(() => room(page)).toBe('entrance');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  const s = await state(page);
  const spot = s.houses[3]?.approach;
  if (!spot) throw new Error('no house 4');
  await teleport(page, spot);
  await expect(page.getByTestId('door-hint')).toHaveText(
    'Project 4 – This door stays shut. Try the jetty at the pond.',
  );
  expect(await room(page)).toBe('entrance');
  // House 3 keeps the plain notice.
  const first = s.houses[2]?.approach;
  if (!first) throw new Error('no house 3');
  await teleport(page, first);
  await expect(page.getByTestId('door-hint')).toHaveText(
    'Project 3 – Opening soon',
  );
});

test('the jetty texts are German in German', async ({ page }) => {
  await page.goto('/#/entrance');
  await expect.poll(() => room(page)).toBe('entrance');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  await page.getByTestId('menu-button').click();
  await page.locator('[data-locale="de"]').click();
  await page.keyboard.press('Escape');
  const s = await state(page);
  const spot = s.houses[3]?.approach;
  if (!spot) throw new Error('no house 4');
  await teleport(page, spot);
  await expect(page.getByTestId('door-hint')).toHaveText(
    'Projekt 4 – Diese Tür bleibt zu. Probier den Steg am Teich.',
  );
});

test('no console errors while jumping there, coming back and walking to a house', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/#/entrance');
  await expect.poll(() => room(page)).toBe('entrance');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  await fast(page);
  await teleport(page, MID);
  await page.keyboard.down('KeyA');
  await expect
    .poll(() => room(page), { timeout: 20_000 })
    .toBe('mirror-garden');
  await page.keyboard.up('KeyA');
  await page.getByTestId('menu-button').click();
  await page.getByTestId('menu-exit').click();
  await expect.poll(() => room(page)).toBe('entrance');
  expect((await state(page)).onJetty).toBe(true);
  await page.getByTestId('projects-button').click();
  await page.locator('[data-pick="house:1"]').click();
  await expect.poll(() => room(page), { timeout: 30_000 }).toBe('hub-optcg');
  expect(errors).toEqual([]);
});

// Back from the mirror garden the ghost stands on the deck; the list must lead ashore first.
for (const [house, target] of [
  [1, 'hub-optcg'],
  [4, 'creativity'],
] as const) {
  test(`from the jetty, picking house ${house + 1} in the Projects list reaches ${target}`, async ({
    page,
  }) => {
    await page.goto('/#/mirror-garden');
    await expect.poll(() => room(page)).toBe('mirror-garden');
    test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
    await fast(page);
    await page.getByTestId('menu-button').click();
    await page.getByTestId('menu-exit').click();
    await expect.poll(() => room(page)).toBe('entrance');
    expect((await state(page)).onJetty).toBe(true);
    await page.getByTestId('projects-button').click();
    await page.locator(`[data-pick="house:${house}"]`).click();
    await expect.poll(() => room(page), { timeout: 30_000 }).toBe(target);
  });
}
