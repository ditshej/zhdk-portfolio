import { expect, test, type Page } from '@playwright/test';

type Item = {
  id: string;
  s: number;
  visible: boolean;
  x: number;
  y: number;
  z: number;
};
type State = {
  room: string;
  angle: number;
  ghost: { x: number; y: number; z: number };
  nearItem: string | null;
  panel: string | null;
  walkTarget: string | null;
  items: Item[];
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as State);
/** Holds a key for a while: the sphere turns while it is down. */
async function hold(page: Page, key: string, ms: number) {
  await page.keyboard.down(key);
  // A fixed wait is the point here: the key stays down for this long.
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

for (const n of [1, 2, 3, 4, 5]) {
  const id = `creativity-s${n}`;
  test.describe(id, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/#/${id}`);
      await expect.poll(() => state(page).then((s) => s?.room)).toBe(id);
      test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
      await page.evaluate(() => window.__game?.setTimeScale(4));
    });

    test('A and D turn the sphere, the ghost stays', async ({ page }) => {
      const before = await state(page);
      await hold(page, 'KeyD', 400);
      const mid = await state(page);
      expect(mid.angle).not.toBeCloseTo(before.angle, 3);
      expect(mid.ghost.x).toBe(0);
      expect(mid.ghost.z).toBe(0);
      await hold(page, 'ArrowLeft', 400);
      const after = await state(page);
      expect(after.angle).not.toBeCloseTo(mid.angle, 3);
      expect(after.ghost.x).toBe(0);
    });

    test('the walk buttons turn the sphere', async ({ page }) => {
      const before = await state(page);
      const button = page.getByTestId('walk-right');
      await expect(button).toBeVisible();
      const box = await button.boundingBox();
      if (!box) throw new Error('no box');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(400); // the button stays pressed for this long
      await page.mouse.up();
      expect((await state(page)).angle).not.toBeCloseTo(before.angle, 3);
    });

    test('interact opens a panel, Escape closes it', async ({ page }) => {
      // Walk with D, then stand exactly at the first panel element.
      await hold(page, 'KeyD', 300);
      const first = (await state(page)).items.find((i) => i.id === 'item1');
      if (!first) throw new Error('no item1');
      await page.evaluate((x) => window.__game?.teleport(x, 0), first.s);
      await expect.poll(async () => (await state(page)).nearItem).toBe('item1');
      await page.keyboard.press('KeyE');
      await expect(page.getByTestId('item-panel')).toBeVisible();
      expect((await state(page)).panel).toMatch(/^item/);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('item-panel')).toBeHidden();
      expect((await state(page)).panel).toBeNull();
    });

    test('the door at the bottom leads back to the entrance garden', async ({
      page,
    }) => {
      expect((await state(page)).nearItem).toBe('door');
      await page.keyboard.press('Enter');
      await expect.poll(() => state(page).then((s) => s.room)).toBe('entrance');
      expect(page.url()).toContain('#/entrance');
    });

    test('the door at the top of the spiral leads back too', async ({
      page,
    }) => {
      const exit = (await state(page)).items.find((i) => i.id === 'exit');
      if (!exit) throw new Error('no exit door');
      await page.evaluate((x) => window.__game?.teleport(x, 0), exit.s);
      await expect.poll(async () => (await state(page)).nearItem).toBe('exit');
      await page.keyboard.press('Enter');
      await expect.poll(() => state(page).then((s) => s.room)).toBe('entrance');
    });

    test('screenshot', async ({ page }, info) => {
      // The sphere needs a moment to settle after the first frames (screenshot only).
      await page.waitForTimeout(500);
      await page.screenshot({
        path: `test-results/shots/${id}-${info.project.name}.png`,
      });
    });
  });
}

test('tapping an element makes the ghost walk there', async ({ page }) => {
  await page.goto('/#/creativity-s1');
  await expect
    .poll(() => state(page).then((s) => s?.room))
    .toBe('creativity-s1');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  await page.evaluate(() => window.__game?.setTimeScale(4));
  const items = (await state(page)).items;
  const target = items.find((i) => i.visible && i.id !== 'door');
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

test('house 5 in the entrance garden leads to style 1 and the door back to house 5', async ({
  page,
}) => {
  await page.goto('/#/entrance');
  await expect.poll(() => state(page).then((s) => s?.room)).toBe('entrance');
  test.skip(!(await hasWebGL(page)), 'no WebGL in this browser');
  const houses = await page.evaluate(
    () =>
      (
        window.__game?.state() as unknown as {
          houses: { approach: { x: number; z: number } }[];
        }
      ).houses,
  );
  const door = houses[4]?.approach;
  if (!door) throw new Error('no house 5');
  await page.evaluate(
    ([x, z]) => window.__game?.teleport(x ?? 0, z ?? 0),
    [door.x, door.z],
  );
  await page.keyboard.press('KeyE');
  await expect
    .poll(() => state(page).then((s) => s.room))
    .toBe('creativity-s1');
  await page.keyboard.press('KeyE');
  await expect.poll(() => state(page).then((s) => s.room)).toBe('entrance');
  const ghost = await page.evaluate(
    () =>
      (window.__game?.state() as unknown as { ghost: { x: number; z: number } })
        .ghost,
  );
  expect(Math.hypot(ghost.x - door.x, ghost.z - door.z)).toBeLessThan(1.2);
});
