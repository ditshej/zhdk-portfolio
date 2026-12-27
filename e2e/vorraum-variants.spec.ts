import { expect, test } from '@playwright/test';

type Pt = { x: number; z: number };
type State = {
  room: string;
  ghost: Pt;
  nearHouse: number | null;
  route: Pt[];
  houses: { door: Pt; approach: Pt }[];
};

const state = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__game?.state() as State);

const VARIANTS = ['a', 'b', 'c', 'd', 'e'].map((x) => `vorraum-${x}`);

for (const id of VARIANTS) {
  test(`${id}: loads without console errors; the ghost walks to a door`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'keyboard test');
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto(`/#/${id}`);
    await expect
      .poll(async () => (await state(page))?.room, { timeout: 15_000 })
      .toBe(id);
    if (process.env['SHOTS_DIR']) {
      await page.waitForTimeout(500);
      await page.screenshot({
        path: `${process.env['SHOTS_DIR']}/${id}-start.png`,
      });
    }
    const s = await state(page);
    // Aim closer to the door than `approach`, so the dead zone stays inside the reach.
    const h0 = s.houses[0];
    if (!h0) throw new Error('no house');
    const last = {
      x: h0.door.x + 0.6 * (h0.approach.x - h0.door.x),
      z: h0.door.z + 0.6 * (h0.approach.z - h0.door.z),
    };
    for (const goal of [...s.route.slice(1, -1), last]) {
      for (let i = 0; i < 150; i++) {
        const cur = await state(page);
        const dx = goal.x - cur.ghost.x;
        const dz = goal.z - cur.ghost.z;
        if (Math.hypot(dx, dz) < 0.5 || cur.nearHouse !== null) break;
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
    }
    // Let the ghost settle at the door, then the hint must show.
    await expect
      .poll(async () => (await state(page)).nearHouse, { timeout: 5_000 })
      .not.toBeNull();
    await expect(page.getByTestId('door-hint')).toBeVisible();
    if (process.env['SHOTS_DIR']) {
      await page.screenshot({
        path: `${process.env['SHOTS_DIR']}/${id}-door.png`,
      });
    }
    expect(errors).toEqual([]);
  });
}
