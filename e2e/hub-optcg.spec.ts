import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type State = {
  room: string;
  ghost: Pt;
  facing: string;
  grid: { cols: number; rows: number };
  obstacles: { c: number; r: number }[];
  target: Pt | null;
  nearHouse: number | null;
  houses: { door: Pt; approach: Pt; targetRoom: string | null }[];
  camera: { focus: Pt };
  people: {
    id: string;
    tile: { c: number; r: number };
    tiles: { c: number; r: number }[];
    textKey: string;
  }[];
  dialog: { key: string; text: string } | null;
  card: { id: string; title: string; link: string | null } | null;
  spots: { id: string; tile: { c: number; r: number }; color: string }[];
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as State);
const fast = (page: Page, n = 8) =>
  page.evaluate((k) => window.__game?.setTimeScale(k), n);
/** Waits for `n` rendered frames (the game loop runs at least once per frame). */
const frames = (page: Page, n = 10) =>
  page.evaluate(async (k) => {
    for (let i = 0; i < k; i++)
      await new Promise((r) => requestAnimationFrame(r));
  }, n);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const teleport = (page: Page, p: Pt) =>
  page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [p.x, p.z],
  );
/** A spot just in front of a door, close enough to open it (less than 0.6) and standable. */
const atDoor = (h: { door: Pt; approach: Pt }): Pt => ({
  x: h.door.x + 0.4 * (h.approach.x - h.door.x),
  z: h.door.z + 0.4 * (h.approach.z - h.door.z),
});

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', {
      get: () => ['en'],
    });
  });
});

test.describe('door of house no. 2', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(
      !(await hasWebGL(page)),
      'Browser has no WebGL (headless Firefox in the container)',
    );
  });

  test('opens the room; the other doors stay closed', async ({ page }) => {
    await page.goto('/#/entrance');
    const s = await state(page);
    expect(s.houses.map((h) => h.targetRoom)).toEqual([
      'leviathan',
      'hub-optcg',
      'reset',
      null,
      'creativity',
    ]);
    // Door no. 1: the hint says "Opening soon" and the room stays.
    const closed = s.houses[0];
    if (!closed) throw new Error('no house');
    await teleport(page, atDoor(closed));
    await expect(page.getByTestId('door-hint')).toHaveText(
      'Project 1 – Opening soon',
    );
    expect((await state(page)).room).toBe('entrance');
    await expect(page).toHaveURL(/#\/entrance$/);
    // Door no. 2 opens.
    const open = s.houses[1];
    if (!open) throw new Error('no house');
    await teleport(page, atDoor(open));
    await expect(page).toHaveURL(/#\/hub-optcg$/);
    await expect.poll(async () => (await state(page)).room).toBe('hub-optcg');
  });

  test('the projects list leads the ghost to the door and into the room', async ({
    page,
  }) => {
    await page.goto('/#/entrance');
    await fast(page, 25);
    await page.getByTestId('projects-button').click();
    await page.locator('[data-pick="house:1"]').click();
    await expect(page).toHaveURL(/#\/hub-optcg$/, { timeout: 25_000 });
    await expect.poll(async () => (await state(page)).room).toBe('hub-optcg');
  });

  test('the exit door and the menu entry lead back to house no. 2', async ({
    page,
  }) => {
    await page.goto('/#/entrance');
    const s = await state(page);
    const house = s.houses[1];
    if (!house) throw new Error('no house');
    const standsInFront = async () => {
      const cur = await state(page);
      expect(cur.room).toBe('entrance');
      expect(dist(cur.ghost, house.approach)).toBeLessThan(0.01);
      // Not standing in the door's reach: the room does not open again.
      await expect(page).toHaveURL(/#\/entrance$/);
    };

    // Menu entry.
    await teleport(page, atDoor(house));
    await expect(page).toHaveURL(/#\/hub-optcg$/);
    await page.getByTestId('menu-button').click();
    await expect(page.getByTestId('menu-exit')).toHaveText(
      'Back to the entrance garden',
    );
    await page.getByTestId('menu-exit').click();
    await expect(page).toHaveURL(/#\/entrance$/);
    await expect.poll(async () => (await state(page)).room).toBe('entrance');
    await standsInFront();

    // Exit door: walk down.
    await teleport(page, atDoor(house));
    await expect(page).toHaveURL(/#\/hub-optcg$/);
    await expect.poll(async () => (await state(page)).room).toBe('hub-optcg');
    await fast(page, 8);
    const room = await state(page);
    await teleport(page, { x: 7, z: room.grid.rows - 2.5 });
    await page.keyboard.down('s');
    await expect(page).toHaveURL(/#\/entrance$/, { timeout: 15_000 });
    await expect.poll(async () => (await state(page)).room).toBe('entrance');
    // The key is still held: the ghost must not walk on in the entrance garden.
    await frames(page, 15);
    await standsInFront();
    await page.keyboard.up('s');
    await frames(page, 3);
    await standsInFront();
    // The room does not open again by itself.
    await expect(page).toHaveURL(/#\/entrance$/);
  });
});

test.describe('the room', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(
      !(await hasWebGL(page)),
      'Browser has no WebGL (headless Firefox in the container)',
    );
  });

  test('WASD moves the figure in four directions; Escape stays', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto('/#/hub-optcg');
    await fast(page, 4);
    await teleport(page, { x: 7, z: 4.5 });
    const hold = async (key: string, move: (d: Pt) => boolean) => {
      const before = (await state(page)).ghost;
      await page.keyboard.down(key);
      await expect
        .poll(async () => move(sub((await state(page)).ghost, before)), {
          timeout: 10_000,
        })
        .toBe(true);
      await page.keyboard.up(key);
    };
    const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, z: a.z - b.z });
    await hold('d', (d) => d.x > 0.5 && Math.abs(d.z) < 1e-6);
    await hold('a', (d) => d.x < -0.5 && Math.abs(d.z) < 1e-6);
    await hold('w', (d) => d.z < -0.5 && Math.abs(d.x) < 1e-6);
    await hold('s', (d) => d.z > 0.5 && Math.abs(d.x) < 1e-6);
    // Escape does not leave the room.
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/hub-optcg$/);
    expect((await state(page)).room).toBe('hub-optcg');
    expect(errors).toEqual([]);
  });

  test('a tap on the floor walks around an obstacle; walls stop the figure', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/#/hub-optcg');
    await fast(page, 4);
    const s = await state(page);
    // Behind the first table (row 5, columns 2-3, players left and right of it).
    await teleport(page, { x: 3.5, z: 6.5 });
    const to = { x: 3.5, z: 4.5 };
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [to.x, to.z],
    );
    if (!at) throw new Error('no projection');
    if (isMobile) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    await expect
      .poll(async () => dist((await state(page)).ghost, to), {
        timeout: 15_000,
      })
      .toBeLessThan(0.15);
    expect(s.obstacles.some((o) => o.c === 3 && o.r === 5)).toBe(true);
    // Tap on an obstacle: the figure ends on a free tile next to it.
    const block = { x: 10.5, z: 5.5 };
    await teleport(page, { x: 7.5, z: 4.5 });
    const onBlock = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [block.x, block.z],
    );
    if (!onBlock) throw new Error('no projection');
    if (isMobile) await page.touchscreen.tap(onBlock.x, onBlock.y);
    else await page.mouse.click(onBlock.x, onBlock.y);
    // The route ends next to the obstacle (the nearest reachable tile), not on it.
    await expect
      .poll(
        async () => {
          const cur = await state(page);
          return cur.target === null ? dist(cur.ghost, block) : 99;
        },
        { timeout: 15_000 },
      )
      .toBeLessThan(1.6);
    expect(dist((await state(page)).ghost, block)).toBeGreaterThan(0.4);
  });

  test('direct load and reload work; the picture is a whole multiple of 160×144 and sharp', async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto('/#/hub-optcg');
    await expect.poll(async () => (await state(page)).room).toBe('hub-optcg');
    await expect(page.getByTestId('room-title')).toHaveText('hub.optcg.ch');
    const measure = () =>
      page.evaluate(() => {
        const c = document.querySelector('canvas');
        if (!c) return null;
        const r = c.getBoundingClientRect();
        return {
          w: r.width,
          h: r.height,
          bufW: c.width,
          bufH: c.height,
          rendering: getComputedStyle(c).imageRendering,
          vw: window.innerWidth,
          vh: window.innerHeight,
        };
      });
    const m = await measure();
    if (!m) throw new Error('no canvas');
    expect(m.bufW).toBe(160);
    expect(m.bufH).toBe(144);
    expect(m.w % 160).toBe(0);
    expect(m.h % 144).toBe(0);
    expect(m.w / 160).toBe(m.h / 144);
    expect(m.w / 160).toBeGreaterThanOrEqual(1);
    expect(['pixelated', 'crisp-edges']).toContain(m.rendering);
    expect(m.w).toBeLessThanOrEqual(m.vw);
    expect(m.h).toBeLessThanOrEqual(m.vh);
    if (process.env['SHOTS_DIR']) {
      // Exception (screenshots only): let the scene render a few frames first.
      await page.waitForTimeout(500);
      await page.screenshot({
        path: `${process.env['SHOTS_DIR']}/hub-${testInfo.project.name}.png`,
      });
    }
    await page.reload();
    await expect.poll(async () => (await state(page)).room).toBe('hub-optcg');
    await expect(page).toHaveURL(/#\/hub-optcg$/);
    // The camera keeps the 10×9 view inside the room at every corner.
    const { grid } = await state(page);
    for (const p of [
      { x: 3.5, z: 3.5 },
      { x: grid.cols - 1.5, z: grid.rows - 2.5 },
    ]) {
      await teleport(page, p);
      const cam = (await state(page)).camera.focus;
      expect(cam.x - 5).toBeGreaterThanOrEqual(0);
      expect(cam.z - 4.5).toBeGreaterThanOrEqual(0);
      expect(cam.x + 5).toBeLessThanOrEqual(grid.cols);
      expect(cam.z + 4.5).toBeLessThanOrEqual(grid.rows);
    }
    expect(errors).toEqual([]);
  });

  test('German texts: menu entry and room title', async ({ page }) => {
    await page.goto('/#/hub-optcg');
    await page.getByTestId('menu-button').click();
    await page.locator('[data-locale="de"]').click();
    await expect(page.getByTestId('menu-exit')).toHaveText(
      'Zurück zum Vorraum',
    );
  });
});

test.describe('people and the text box', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(
      !(await hasWebGL(page)),
      'Browser has no WebGL (headless Firefox in the container)',
    );
  });

  const openBox = async (page: Page, at: Pt, key: string) => {
    await page.goto('/#/hub-optcg');
    await fast(page, 4);
    await teleport(page, at);
    await page.keyboard.down(key);
    await expect
      .poll(async () => (await state(page)).facing)
      .toBe({ w: 'up', s: 'down', a: 'left', d: 'right' }[key] ?? 'never');
    await page.keyboard.up(key);
    await page.keyboard.press('e');
  };

  test('E in front of a player and of the barkeeper opens the text box with their sentence; Escape closes it', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const box = page.getByTestId('textbox');
    // Player 4 sits at tile (1, 8); stand below and look up.
    await openBox(page, { x: 1.5, z: 9.5 }, 'w');
    await expect(box).toBeVisible();
    await expect(box).toHaveText('Nice room, right? Cards all night.');
    expect((await state(page)).dialog?.key).toBe('hub.talk.player4');
    await page.keyboard.press('Escape');
    await expect(box).toBeHidden();
    expect((await state(page)).dialog).toBeNull();
    // Looking at an empty tile: nothing opens.
    await page.keyboard.down('d');
    await expect.poll(async () => (await state(page)).facing).toBe('right');
    await page.keyboard.up('d');
    await page.keyboard.press('e');
    await frames(page, 5);
    await expect(box).toBeHidden();
    // The barkeeper, across the counter.
    await teleport(page, { x: 10.5, z: 3.5 });
    await page.keyboard.down('w');
    await expect.poll(async () => (await state(page)).facing).toBe('up');
    await page.keyboard.up('w');
    await page.keyboard.press('Enter');
    await expect(box).toHaveText('Welcome! Take a seat, I bring a drink.');
    await page.keyboard.press('c');
    await expect(box).toBeHidden();
    // The room stays: Escape closed the box only.
    await expect(page).toHaveURL(/#\/hub-optcg$/);
    expect(errors).toEqual([]);
  });

  test('while the text box is open WASD does not move the figure; after closing it does', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    await openBox(page, { x: 1.5, z: 9.5 }, 'w');
    await expect(page.getByTestId('textbox')).toBeVisible();
    const before = (await state(page)).ghost;
    for (const key of ['d', 'a', 's']) {
      await page.keyboard.down(key);
      await frames(page, 10);
      await page.keyboard.up(key);
    }
    expect(dist((await state(page)).ghost, before)).toBeLessThan(1e-6);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('textbox')).toBeHidden();
    await page.keyboard.down('d');
    await expect
      .poll(async () => dist((await state(page)).ghost, before))
      .toBeGreaterThan(0.5);
    await page.keyboard.up('d');
  });

  test('switching the language changes the open text box', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    await openBox(page, { x: 1.5, z: 9.5 }, 'w');
    const box = page.getByTestId('textbox');
    await expect(box).toHaveText('Nice room, right? Cards all night.');
    await page.getByTestId('menu-button').click();
    await page.locator('[data-locale="de"]').click();
    await expect(box).toHaveText('Schöner Raum, oder? Karten bis spät.');
    await page.locator('[data-locale="en"]').click();
    await expect(box).toHaveText('Nice room, right? Cards all night.');
  });

  test('a tap on a person walks there and opens the text box; a tap on the box closes it', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/#/hub-optcg');
    await fast(page, 8);
    const s = await state(page);
    for (const id of ['player6', 'barkeeper']) {
      const person = s.people.find((p) => p.id === id);
      if (!person) throw new Error(`no person ${id}`);
      // From here the whole room (rows 0-9) is in view.
      await teleport(page, { x: 7, z: 4.5 });
      const at = await page.evaluate(
        ([x, z]) => window.__game?.project(x as number, z as number),
        [person.tile.c + 0.5, person.tile.r + 0.5],
      );
      if (!at) throw new Error('no projection');
      if (isMobile) await page.touchscreen.tap(at.x, at.y);
      else await page.mouse.click(at.x, at.y);
      await expect
        .poll(async () => (await state(page)).dialog?.key, {
          timeout: 15_000,
        })
        .toBe(person.textKey);
      await expect(page.getByTestId('textbox')).toBeVisible();
      // The figure stands next to one of the person's tiles (the counter counts for the barkeeper).
      const ghost = (await state(page)).ghost;
      expect(
        Math.min(
          ...person.tiles.map((t) =>
            dist(ghost, { x: t.c + 0.5, z: t.r + 0.5 }),
          ),
        ),
      ).toBeLessThan(1.2);
      const box = page.getByTestId('textbox');
      if (isMobile) await box.tap();
      else await box.click();
      await expect(box).toBeHidden();
    }
  });

  test('with the text box open the whole room stays visible (no dark block over the canvas)', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'desktop compositing');
    // Regression: Chromium painted a mirrored dark block over the upper room under the text box.
    await openBox(page, { x: 10.5, z: 3.5 }, 'w');
    await expect(page.getByTestId('textbox')).toBeVisible();
    await frames(page, 10);
    const png = (await page.screenshot()).toString('base64');
    const bright = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (!ctx) return 0;
      ctx.drawImage(img, 0, 0);
      const r = document.querySelector('canvas')?.getBoundingClientRect();
      if (!r) return 0;
      // Light floor tiles in the upper left of the room; the artifact was near black.
      // The screenshot may have more pixels than the page has CSS pixels (device pixel ratio).
      const k = img.width / window.innerWidth;
      let max = 0;
      for (let dy = 0.2; dy < 0.36; dy += 0.02) {
        const d = ctx.getImageData(
          Math.round((r.left + r.width * 0.3) * k),
          Math.round((r.top + r.height * dy) * k),
          1,
          1,
        ).data;
        max = Math.max(max, d[0] ?? 0);
      }
      return max;
    }, png);
    expect(bright).toBeGreaterThan(150);
  });

  test('the shadow question is not asked in the room, only in the entrance garden', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'touch devices only');
    const hint = page.getByTestId('shadow-hint');
    await page.goto('/#/hub-optcg');
    await expect.poll(async () => (await state(page)).room).toBe('hub-optcg');
    await expect(hint).toBeHidden();
    await page.evaluate(() => (window.location.hash = '#/entrance'));
    await expect.poll(async () => (await state(page)).room).toBe('entrance');
    await expect(hint).toBeVisible();
  });

  test('screenshots: room with the text box', async ({ page }, testInfo) => {
    test.skip(!process.env['SHOTS_DIR'], 'screenshots only');
    await openBox(page, { x: 10.5, z: 3.5 }, 'w');
    await expect(page.getByTestId('textbox')).toBeVisible();
    // Exception (screenshots only): let the scene render a few frames first.
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${process.env['SHOTS_DIR']}/hub-talk-${testInfo.project.name}.png`,
    });
    await page.keyboard.press('Escape');
    await teleport(page, { x: 7, z: 6.5 });
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `${process.env['SHOTS_DIR']}/hub-middle-${testInfo.project.name}.png`,
    });
  });
});

test.describe('coloured spots, text box and card', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(
      !(await hasWebGL(page)),
      'Browser has no WebGL (headless Firefox in the container)',
    );
  });

  /** Where to stand and which key turns the figure to the spot. */
  const SPOTS = [
    {
      id: 'board',
      at: { x: 3.5, z: 1.5 },
      key: 'w',
      en: 'Project',
      de: 'Projekt',
    },
    {
      id: 'terminal',
      at: { x: 12.5, z: 3.5 },
      key: 'w',
      en: 'Features',
      de: 'Funktionen',
    },
    {
      id: 'chest',
      at: { x: 9.5, z: 9.5 },
      key: 's',
      en: 'Live link',
      de: 'Live-Link',
    },
  ] as const;
  const FACING = { w: 'up', s: 'down' } as const;

  const faceSpot = async (page: Page, spot: (typeof SPOTS)[number]) => {
    await page.goto('/#/hub-optcg');
    await fast(page, 4);
    await teleport(page, spot.at);
    await page.keyboard.down(spot.key);
    await expect
      .poll(async () => (await state(page)).facing)
      .toBe(FACING[spot.key]);
    await page.keyboard.up(spot.key);
  };

  test('each spot shows the text box, then the card; Escape closes the card; the blue card links to hub.optcg.ch', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const box = page.getByTestId('textbox');
    const card = page.getByTestId('card');
    for (const spot of SPOTS) {
      await faceSpot(page, spot);
      await page.keyboard.press('e');
      await expect(box).toBeVisible();
      await expect(card).toBeHidden();
      expect((await state(page)).dialog?.key).toBe(`hub.spot.${spot.id}.say`);
      await page.keyboard.press('e');
      await expect(box).toBeHidden();
      await expect(card).toBeVisible();
      await expect(page.getByTestId('card-title')).toHaveText(spot.en);
      expect((await state(page)).card?.id).toBe(spot.id);
      const link = page.getByTestId('card-link');
      if (spot.id === 'chest') {
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', 'https://hub.optcg.ch');
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener');
      } else await expect(link).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(card).toBeHidden();
      expect((await state(page)).card).toBeNull();
      await expect(page).toHaveURL(/#\/hub-optcg$/);
    }
    expect(errors).toEqual([]);
  });

  test('while the box or the card is open WASD does not move the figure', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    const spot = SPOTS[2];
    await faceSpot(page, spot);
    const before = (await state(page)).ghost;
    await page.keyboard.press('e');
    const stage = async (shown: 'textbox' | 'card') => {
      await expect(page.getByTestId(shown)).toBeVisible();
      for (const key of ['d', 'a', 'w']) {
        await page.keyboard.down(key);
        await frames(page, 10);
        await page.keyboard.up(key);
      }
      expect(dist((await state(page)).ghost, before)).toBeLessThan(1e-6);
    };
    await stage('textbox');
    await page.keyboard.press('Enter');
    await stage('card');
    await page.keyboard.press('c');
    await expect(page.getByTestId('card')).toBeHidden();
    await page.keyboard.down('a');
    await expect
      .poll(async () => dist((await state(page)).ghost, before))
      .toBeGreaterThan(0.5);
    await page.keyboard.up('a');
  });

  test('the card traps Tab and gives focus back when it closes', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const card = page.getByTestId('card');
    const inCard = () =>
      page.evaluate(
        () => !!document.activeElement?.closest('[data-testid="card"]'),
      );
    await faceSpot(page, SPOTS[2]);
    await page.keyboard.press('e');
    await expect(page.getByTestId('textbox')).toBeVisible();
    await page.keyboard.press('e');
    await expect(card).toBeVisible();
    for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Tab']) {
      await page.keyboard.press(key);
      expect(await inCard()).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    expect(await inCard()).toBe(false);
    // Open again, close by the X button.
    await page.keyboard.press('e');
    await expect(page.getByTestId('textbox')).toBeVisible();
    await page.keyboard.press('e');
    await expect(card).toBeVisible();
    await page.getByTestId('card-close').click();
    await expect(card).toBeHidden();
    expect(await inCard()).toBe(false);
    expect(errors).toEqual([]);
  });

  test('switching the language changes the text box and the card', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    await faceSpot(page, SPOTS[2]);
    // The card backdrop covers the menu, so click the language buttons by script.
    const locale = (l: 'de' | 'en') =>
      page.evaluate((v) => {
        document.querySelector<HTMLElement>(`[data-locale="${v}"]`)?.click();
      }, l);
    await page.keyboard.press('e');
    const box = page.getByTestId('textbox');
    await expect(box).toHaveText('A chest. A glowing link lies inside.');
    await locale('de');
    await expect(box).toHaveText(
      'Eine Truhe. Drin liegt ein leuchtender Link.',
    );
    await page.keyboard.press('e');
    const title = page.getByTestId('card-title');
    await expect(title).toHaveText('Live-Link');
    await expect(page.getByTestId('card-text')).toHaveText(
      'Das Projekt ist online. Öffne es in einem neuen Tab.',
    );
    await locale('en');
    await expect(title).toHaveText('Live link');
    await expect(page.getByTestId('card-text')).toHaveText(
      'The project is online. Open it in a new tab.',
    );
  });

  test('a tap on the chest walks there; the box goes on to the card on a tap; a tap next to the card or on the button closes it', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/#/hub-optcg');
    await fast(page, 8);
    await teleport(page, { x: 7.5, z: 8.5 });
    const chest = (await state(page)).spots.find((s) => s.id === 'chest');
    if (!chest) throw new Error('no chest');
    const at = await page.evaluate(
      ([x, z]) => window.__game?.project(x as number, z as number),
      [chest.tile.c + 0.5, chest.tile.r + 0.5],
    );
    if (!at) throw new Error('no projection');
    const tap = async (x: number, y: number) =>
      isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    await tap(at.x, at.y);
    const box = page.getByTestId('textbox');
    await expect(box).toBeVisible({ timeout: 15_000 });
    expect((await state(page)).dialog?.key).toBe('hub.spot.chest.say');
    if (isMobile) await box.tap();
    else await box.click();
    const card = page.getByTestId('card');
    await expect(card).toBeVisible();
    // A tap next to the card (the backdrop corner) closes it.
    await tap(3, 3);
    await expect(card).toBeHidden();
    // Open again, close by the button.
    const ghost = (await state(page)).ghost;
    expect(
      dist(ghost, { x: chest.tile.c + 0.5, z: chest.tile.r + 0.5 }),
    ).toBeLessThan(1.2);
    await page.keyboard.press('e');
    await expect(box).toBeVisible();
    await page.keyboard.press('e');
    await expect(card).toBeVisible();
    const close = page.getByTestId('card-close');
    if (isMobile) await close.tap();
    else await close.click();
    await expect(card).toBeHidden();
  });

  test('screenshots: the three cards', async ({ page }, testInfo) => {
    test.skip(!process.env['SHOTS_DIR'], 'screenshots only');
    for (const spot of SPOTS) {
      await faceSpot(page, spot);
      await page.keyboard.press('e');
      await page.waitForTimeout(300); // screenshots only: let the scene render
      if (spot.id === 'chest')
        await page.screenshot({
          path: `${process.env['SHOTS_DIR']}/hub-spot-box-${testInfo.project.name}.png`,
        });
      await page.keyboard.press('e');
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${process.env['SHOTS_DIR']}/hub-card-${spot.id}-${testInfo.project.name}.png`,
      });
      await page.keyboard.press('Escape');
    }
  });
});
