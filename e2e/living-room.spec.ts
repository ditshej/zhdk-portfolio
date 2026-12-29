import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; z: number };
type Info = {
  id: string;
  kind: 'furniture' | 'sign';
  x: number;
  z: number;
  approach: Pt | null;
};
type State = {
  room: string;
  ghost: Pt;
  heading: number;
  infoPoints: Info[];
  dialog: { key: string; text: string } | null;
  card: { id: string; title: string; text: string } | null;
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as unknown as State);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
const teleport = (page: Page, p: Pt) =>
  page.evaluate(
    ([x, z]) => window.__game?.teleport(x as number, z as number),
    [p.x, p.z],
  );

/** Height (world units) of a good spot to tap on each info point. */
const TAP_HEIGHT: Record<string, number> = {
  tv: 0.9,
  shelf: 0.9,
  table: 0.45,
  sofa: 0.5,
  lamp: 1.6,
  beanbag: 0.5,
  welcome: 1.1,
};

async function tapInfo(page: Page, isMobile: boolean, info: Info) {
  const h = TAP_HEIGHT[info.id] ?? 1.1;
  const at = await page.evaluate(
    ([x, z, y]) =>
      window.__game?.project(x as number, z as number, y as number),
    [info.x, info.z, h],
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

const FURNITURE = ['tv', 'shelf', 'table', 'sofa', 'lamp', 'beanbag'];

async function open(page: Page) {
  await page.goto('/#/mirror-garden');
  await expect
    .poll(() => state(page).then((s) => s?.room))
    .toBe('mirror-garden');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  // On touch devices the shadow question covers the top of the picture: answer it first.
  const hint = page.getByTestId('shadow-hint');
  if (await hint.isVisible()) await page.getByTestId('shadow-hint-no').click();
  await page.evaluate(() => window.__game?.setTimeScale(12));
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
});

test.describe('living room', () => {
  test('has six pieces of furniture, the welcome sign and a sign at every house', async ({
    page,
  }) => {
    await open(page);
    const s = await state(page);
    const furniture = s.infoPoints.filter((i) => i.kind === 'furniture');
    expect(furniture.map((i) => i.id).sort()).toEqual([...FURNITURE].sort());
    const signs = s.infoPoints.filter((i) => i.kind === 'sign');
    expect(signs.some((i) => i.id === 'welcome')).toBe(true);
    expect(signs.length).toBe(1 + 5);
    // Every info point has a free spot in front of it.
    expect(s.infoPoints.every((i) => i.approach !== null)).toBe(true);
  });

  for (const id of FURNITURE) {
    test(`${id}: a tap walks there and opens the card; Escape closes it; E in front opens it again`, async ({
      page,
      isMobile,
    }) => {
      await open(page);
      const info = (await state(page)).infoPoints.find((i) => i.id === id);
      if (!info) throw new Error(`no info point ${id}`);
      await teleport(page, { x: -2.4, z: 2.4 });
      await cameraSettled(page);
      await tapInfo(page, isMobile, info);
      await expect
        .poll(async () => (await state(page)).card?.id, { timeout: 20_000 })
        .toBe(id);
      const card = (await state(page)).card;
      expect(card?.title.length).toBeGreaterThan(0);
      await expect(page.getByTestId('card-title')).toHaveText(
        card?.title ?? '',
      );

      // The ghost does not move while the card is open, whatever is pressed.
      const before = (await state(page)).ghost;
      await page.keyboard.down('ArrowRight');
      await page.keyboard.down('KeyD');
      await page.waitForTimeout(300); // nothing to poll: the ghost must stay put
      await page.keyboard.up('ArrowRight');
      await page.keyboard.up('KeyD');
      expect(dist((await state(page)).ghost, before)).toBeLessThan(0.001);

      await page.keyboard.press('Escape');
      await expect(page.getByTestId('card')).toBeHidden();
      expect((await state(page)).card).toBeNull();

      // Standing in front of it (the tap turned the ghost to it): E opens it again.
      await expect
        .poll(async () => {
          await page.keyboard.press('KeyE');
          return (await state(page)).card?.id;
        })
        .toBe(id);
      await page.keyboard.press('Escape');
      await expect.poll(async () => (await state(page)).card).toBeNull();
    });
  }

  test('the X button closes the card, and so does a tap next to it', async ({
    page,
    isMobile,
  }) => {
    await open(page);
    const beanbag = (await state(page)).infoPoints.find(
      (i) => i.id === 'beanbag',
    );
    if (!beanbag) throw new Error('no beanbag');
    await teleport(page, { x: -2.5, z: 4.6 });
    await cameraSettled(page);
    await tapInfo(page, isMobile, beanbag);
    await expect
      .poll(async () => (await state(page)).card?.id, { timeout: 20_000 })
      .toBe('beanbag');
    await page.getByTestId('card-close').click();
    await expect.poll(async () => (await state(page)).card).toBeNull();
    await expect(page.getByTestId('card')).toBeHidden();
    // Open again with E (the ghost still looks at it), close with a tap on the dark area.
    await page.keyboard.press('KeyE');
    await expect.poll(async () => (await state(page)).card?.id).toBe('beanbag');
    await page.getByTestId('card').click({ position: { x: 4, y: 4 } });
    await expect.poll(async () => (await state(page)).card).toBeNull();
  });

  test('E opens nothing when no info point is in front of the ghost', async ({
    page,
  }) => {
    await open(page);
    // On the grass by the jetty: the nearest piece is further than an arm's length.
    await teleport(page, { x: -5, z: 1.3 });
    await page.keyboard.press('KeyE');
    // Nothing to poll: the press must have no effect, so give the frame loop a moment.
    await page.waitForTimeout(300);
    const s = await state(page);
    expect(s.card).toBeNull();
    expect(s.dialog).toBeNull();
  });

  test('walking into a piece of furniture turns the ghost to it; E opens its card', async ({
    page,
  }) => {
    await open(page);
    const shelf = (await state(page)).infoPoints.find((i) => i.id === 'shelf');
    if (!shelf) throw new Error('no shelf');
    // Real time: with a fast clock one frame carries the ghost further than the key is held.
    await page.evaluate(() => window.__game?.setTimeScale(1));
    // East of the shelf, level with its middle; up + left (keys) runs along -x, straight at it.
    await teleport(page, { x: shelf.x + 1.2, z: shelf.z });
    await page.keyboard.down('ArrowUp');
    await page.keyboard.down('ArrowLeft');
    await expect
      .poll(async () => (await state(page)).ghost.x < shelf.x + 0.9, {
        timeout: 20_000,
      })
      .toBe(true);
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('ArrowLeft');
    // A press that lands in a frame where the key is still held is lost: press until it opens.
    await expect
      .poll(async () => {
        await page.keyboard.press('KeyE');
        return (await state(page)).card?.id;
      })
      .toBe('shelf');
  });
});

test.describe('signs', () => {
  test('the welcome sign: a tap shows its sentence in the text box; C closes it; E shows it again', async ({
    page,
    isMobile,
  }) => {
    await open(page);
    const info = (await state(page)).infoPoints.find((i) => i.id === 'welcome');
    if (!info) throw new Error('no welcome sign');
    await tapInfo(page, isMobile, info);
    await expect
      .poll(async () => (await state(page)).dialog?.key, { timeout: 20_000 })
      .toBe('mirror.sign.welcome');
    await expect(page.getByTestId('textbox')).toHaveText(
      'This is the other side. Here the garden explains itself.',
    );
    // The ghost stands still while the box is open.
    const before = (await state(page)).ghost;
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(300); // nothing to poll: the ghost must stay put
    await page.keyboard.up('ArrowDown');
    expect(dist((await state(page)).ghost, before)).toBeLessThan(0.001);
    await page.keyboard.press('KeyC');
    await expect(page.getByTestId('textbox')).toBeHidden();
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('textbox')).toBeVisible();
    // E closes it as well (a tap on the box does too).
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('textbox')).toBeHidden();
  });

  test('a house sign shows what the house is, E in front of it', async ({
    page,
    isMobile,
  }) => {
    await open(page);
    const info = (await state(page)).infoPoints.find((i) => i.id === 'house-3');
    if (!info?.approach) throw new Error('no house sign');
    // The sign must be in the picture to be tapped: start a few steps from it.
    await teleport(page, { x: info.approach.x + 2, z: info.approach.z + 2 });
    await cameraSettled(page);
    await tapInfo(page, isMobile, info);
    await expect
      .poll(async () => (await state(page)).dialog?.key, { timeout: 30_000 })
      .toBe('mirror.sign.house4');
    await page.keyboard.press('KeyC');
    await expect(page.getByTestId('textbox')).toBeHidden();
    await page.keyboard.press('KeyE');
    await expect(page.getByTestId('textbox')).toContainText('jetty');
    await page.keyboard.press('KeyC');
  });
});

test.describe('German', () => {
  test('sign and card texts are German', async ({ page, isMobile }) => {
    await open(page);
    await page.getByTestId('menu-button').click();
    await page.locator('[data-locale="de"]').click();
    await page.keyboard.press('Escape');
    const infos = (await state(page)).infoPoints;
    const welcome = infos.find((i) => i.id === 'welcome');
    const sofa = infos.find((i) => i.id === 'sofa');
    if (!welcome || !sofa) throw new Error('missing info points');
    await tapInfo(page, isMobile, welcome);
    await expect(page.getByTestId('textbox')).toHaveText(
      'Das ist die andere Seite. Hier erklärt sich der Garten selbst.',
      { timeout: 20_000 },
    );
    await page.keyboard.press('KeyC');
    await expect(page.getByTestId('textbox')).toBeHidden();
    await tapInfo(page, isMobile, sofa);
    await expect(page.getByTestId('card-title')).toHaveText('Über mich', {
      timeout: 20_000,
    });
    await page.keyboard.press('Escape');
  });
});

test.describe('language switch with something open', () => {
  test('an open card changes to German', async ({ page, isMobile }) => {
    await open(page);
    const sofa = (await state(page)).infoPoints.find((i) => i.id === 'sofa');
    if (!sofa) throw new Error('no sofa');
    await teleport(page, { x: -2.4, z: 2.4 });
    await cameraSettled(page);
    await tapInfo(page, isMobile, sofa);
    await expect(page.getByTestId('card-title')).toHaveText('About me', {
      timeout: 20_000,
    });
    await switchLocale(page, 'de');
    await expect(page.getByTestId('card-title')).toHaveText('Über mich');
    expect((await state(page)).card?.title).toBe('Über mich');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).card).toBeNull();
  });

  test('an open text box changes to German', async ({ page, isMobile }) => {
    await open(page);
    const welcome = (await state(page)).infoPoints.find(
      (i) => i.id === 'welcome',
    );
    if (!welcome) throw new Error('no welcome sign');
    await tapInfo(page, isMobile, welcome);
    await expect(page.getByTestId('textbox')).toHaveText(
      'This is the other side. Here the garden explains itself.',
      { timeout: 20_000 },
    );
    await switchLocale(page, 'de');
    await expect(page.getByTestId('textbox')).toHaveText(
      'Das ist die andere Seite. Hier erklärt sich der Garten selbst.',
    );
    await page.keyboard.press('KeyC');
    await expect(page.getByTestId('textbox')).toBeHidden();
  });
});

test.describe('leaving with something open', () => {
  for (const what of ['card', 'text box'] as const) {
    test(`a ${what} left open is cleaned up on leaving; coming back everything works`, async ({
      page,
      isMobile,
    }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await open(page);
      const id = what === 'card' ? 'sofa' : 'welcome';
      const info = (await state(page)).infoPoints.find((i) => i.id === id);
      if (!info) throw new Error(`no ${id}`);
      if (what === 'card') {
        await teleport(page, { x: -2.4, z: 2.4 });
        await cameraSettled(page);
      }
      await tapInfo(page, isMobile, info);
      await expect
        .poll(
          async () => {
            const s = await state(page);
            return what === 'card' ? s.card?.id : s.dialog?.key;
          },
          { timeout: 20_000 },
        )
        .toBeTruthy();

      // Leave through the menu entry out of the room.
      // An open card covers the menu button, so click the entry in the DOM directly.
      await page.getByTestId('menu-exit').dispatchEvent('click');
      await expect.poll(() => state(page).then((s) => s.room)).toBe('entrance');
      await expect(page.getByTestId('card')).toBeHidden();
      await expect(page.getByTestId('textbox')).toBeHidden();

      // A language switch in the other room opens nothing and throws nothing.
      await switchLocale(page, 'de');
      await expect(page.getByTestId('card')).toBeHidden();
      await expect(page.getByTestId('textbox')).toBeHidden();

      // Back in the mirror garden: nothing open, the ghost moves again.
      await page.evaluate(() => {
        location.hash = '#/mirror-garden';
      });
      await expect
        .poll(() => state(page).then((s) => s.room))
        .toBe('mirror-garden');
      let s = await state(page);
      expect(s.card).toBeNull();
      expect(s.dialog).toBeNull();
      await expect(page.getByTestId('card')).toBeHidden();
      await expect(page.getByTestId('textbox')).toBeHidden();
      await teleport(page, { x: -5, z: 1.3 });
      const before = (await state(page)).ghost;
      await page.keyboard.down('ArrowDown');
      await expect
        .poll(async () => dist((await state(page)).ghost, before), {
          timeout: 20_000,
        })
        .toBeGreaterThan(0.3);
      await page.keyboard.up('ArrowDown');

      // And a language switch here opens nothing.
      await switchLocale(page, 'en');
      s = await state(page);
      expect(s.card).toBeNull();
      expect(s.dialog).toBeNull();
      await expect(page.getByTestId('card')).toBeHidden();
      await expect(page.getByTestId('textbox')).toBeHidden();
      expect(errors).toEqual([]);
    });
  }
});

async function switchLocale(page: Page, locale: 'en' | 'de') {
  // An open card covers the menu button, so click the language button in the DOM directly.
  await page.locator(`[data-locale="${locale}"]`).dispatchEvent('click');
}
