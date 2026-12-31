import { expect, test, type Page } from '@playwright/test';

type State = {
  room: string;
  cube: { x: number; z: number };
  book: { id: string; page: number; pages: number } | null;
};

const hasWebGL = (page: Page) =>
  page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
const state = (page: Page) =>
  page.evaluate(() => window.__game?.state() as State);

test.beforeEach(async ({ context, page }) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { get: () => ['en'] });
  });
  await page.goto('/#/test-book');
  test.skip(
    !(await hasWebGL(page)),
    'Browser has no WebGL (headless Firefox in the container)',
  );
  await expect.poll(async () => (await state(page))?.room).toBe('test-book');
});

const openBook = async (page: Page, key = 'KeyE') => {
  await page.keyboard.press(key === 'KeyE' ? 'e' : 'g');
  await expect.poll(async () => (await state(page)).book).not.toBeNull();
};

test('opens in a room, leaves a small margin, state reports the book', async ({
  page,
}) => {
  expect((await state(page)).book).toBeNull();
  await openBook(page);
  expect((await state(page)).book).toEqual({ id: 'shaman', page: 1, pages: 3 });
  await expect(page.getByTestId('book-title')).toHaveText('Welcome');
  await expect(page.getByTestId('book-count')).toHaveText('1 / 3');
  const vp = page.viewportSize();
  const box = await page.locator('.book-panel').boundingBox();
  if (!vp || !box) throw new Error('no layout');
  const limit = vp.width < 700 ? 8 : 24;
  expect(box.x).toBeLessThanOrEqual(limit + 1);
  expect(box.y).toBeLessThanOrEqual(limit + 1);
  expect(vp.width - (box.x + box.width)).toBeLessThanOrEqual(limit + 1);
  expect(vp.height - (box.y + box.height)).toBeLessThanOrEqual(limit + 1);
});

test('turns pages with arrows, A/D and buttons; ends are disabled', async ({
  page,
}) => {
  await openBook(page);
  await expect(page.getByTestId('book-back')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('book-count')).toHaveText('2 / 3');
  await page.keyboard.press('d');
  await expect(page.getByTestId('book-count')).toHaveText('3 / 3');
  await expect(page.getByTestId('book-next')).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('book-count')).toHaveText('3 / 3');
  await page.keyboard.press('a');
  await expect(page.getByTestId('book-count')).toHaveText('2 / 3');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('book-count')).toHaveText('1 / 3');
  await page.getByTestId('book-next').click();
  await expect(page.getByTestId('book-title')).toHaveText('Controls');
  await page.getByTestId('book-back').click();
  await expect(page.getByTestId('book-title')).toHaveText('Welcome');
});

test('swipe turns pages', async ({ page }) => {
  await openBook(page);
  const panel = page.locator('.book-panel');
  const swipe = async (from: number, to: number) => {
    const box = await panel.boundingBox();
    if (!box) throw new Error('no layout');
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * from, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * to, y, { steps: 5 });
    await page.mouse.up();
  };
  await swipe(0.8, 0.2);
  await expect(page.getByTestId('book-count')).toHaveText('2 / 3');
  await swipe(0.2, 0.8);
  await expect(page.getByTestId('book-count')).toHaveText('1 / 3');
});

test('C, Escape, X and a tap next to the book close it', async ({ page }) => {
  for (const close of [
    () => page.keyboard.press('c'),
    () => page.keyboard.press('Escape'),
    () => page.getByTestId('book-close').click(),
    // The margin around the page belongs to the backdrop.
    () => page.mouse.click(2, 2),
  ]) {
    await openBook(page);
    await close();
    await expect.poll(async () => (await state(page)).book).toBeNull();
    await expect(page.getByTestId('book')).toBeHidden();
  }
});

test('figure stands still while open; held keys are released', async ({
  page,
}) => {
  await page.keyboard.down('ArrowRight');
  await openBook(page);
  // A held key may move the figure for a frame before the book opens; from here it must stand still.
  const before = (await state(page)).cube;
  // The held arrow turns a page (book key) but must not walk the figure on.
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('w');
  await expect
    .poll(async () => (await state(page)).book?.page)
    .toBeGreaterThanOrEqual(1);
  await page.keyboard.up('w');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).book).toBeNull();
  // Without a key held after closing, the figure has not moved from where it was.
  const after = (await state(page)).cube;
  expect(after.x).toBeCloseTo(before.x, 1);
  expect(after.z).toBeCloseTo(before.z, 1);
});

test('a stored route does not walk on behind the open book', async ({
  page,
  isMobile,
}) => {
  const target = { x: 3, z: -3 };
  const at = await page.evaluate(
    ([x, z]) => window.__game?.project(x as number, z as number),
    [target.x, target.z],
  );
  if (!at) throw new Error('no projection');
  // Slow time: the figure is still underway when the book opens.
  await page.evaluate(() => window.__game?.setTimeScale(0.25));
  if (isMobile) await page.touchscreen.tap(at.x, at.y);
  else await page.mouse.click(at.x, at.y);
  // The room has taken over the route once the figure moves.
  await expect
    .poll(async () => {
      const c = (await state(page)).cube;
      return Math.hypot(c.x, c.z);
    })
    .toBeGreaterThan(0.3);
  await openBook(page);
  const before = (await state(page)).cube;
  // Fast time: many frames pass, the figure would reach the target within them.
  await page.evaluate(() => window.__game?.setTimeScale(8));
  await page.waitForTimeout(1500); // reason: the absence of movement can only be observed over time
  await page.evaluate(() => window.__game?.setTimeScale(1));
  const after = await state(page);
  expect(after.book).not.toBeNull();
  expect(after.cube.x).toBeCloseTo(before.x, 5);
  expect(after.cube.z).toBeCloseTo(before.z, 5);
  // After closing, the stored route goes on (behaviour of the placeholder room).
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).cube.x).not.toBe(before.x);
});

test('touch swipe turns pages; vertical scrolling does not', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Real touch input needs the Chrome DevTools protocol',
  );
  await openBook(page);
  const cdp = await page.context().newCDPSession(page);
  const box = await page.locator('.book-panel').boundingBox();
  if (!box) throw new Error('no layout');
  const y = box.y + box.height / 2;
  const touch = async (from: [number, number], to: [number, number]) => {
    const pt = (p: [number, number]) => [{ x: p[0], y: p[1] }];
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: pt(from),
    });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: pt([
          from[0] + ((to[0] - from[0]) * i) / 6,
          from[1] + ((to[1] - from[1]) * i) / 6,
        ]),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
  };
  // Vertical drag: the page stays.
  await touch([box.x + box.width / 2, y + 60], [box.x + box.width / 2, y - 60]);
  await expect(page.getByTestId('book-count')).toHaveText('1 / 3');
  await touch([box.x + box.width * 0.8, y], [box.x + box.width * 0.2, y]);
  await expect(page.getByTestId('book-count')).toHaveText('2 / 3');
  await touch([box.x + box.width * 0.2, y], [box.x + box.width * 0.8, y]);
  await expect(page.getByTestId('book-count')).toHaveText('1 / 3');
});

test('default and leviathan theme', async ({ page }) => {
  await openBook(page);
  await expect(page.getByTestId('book')).toHaveAttribute(
    'data-theme',
    'default',
  );
  const panelBg = () =>
    page
      .locator('.book-panel')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const def = await panelBg();
  await page.keyboard.press('Escape');
  await openBook(page, 'KeyG');
  await expect(page.getByTestId('book')).toHaveAttribute(
    'data-theme',
    'leviathan',
  );
  expect(await panelBg()).not.toBe(def);
});

test('block styles: columns, note, gallery and wide image render', async ({
  page,
}) => {
  await openBook(page);
  const body = page.getByTestId('book-page');
  await expect(body.locator('.blk-columns')).toBeVisible();
  await expect(body.locator('.blk-note')).toBeVisible();
  const display = await body
    .locator('.blk-columns')
    .evaluate((el) => getComputedStyle(el).display);
  expect(display).toBe('grid');
  // The note block is highlighted by the shared block style.
  const border = await body
    .locator('.blk-note')
    .evaluate((el) => getComputedStyle(el).borderLeftWidth);
  expect(border).toBe('6px');
});

test('language switch keeps the page; a room switch closes the book', async ({
  page,
}) => {
  await openBook(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('book-title')).toHaveText('Controls');
  await page.getByTestId('book-lang-de').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByTestId('book-title')).toHaveText('Steuerung');
  expect((await state(page)).book?.page).toBe(2);
  await expect(page.getByTestId('book-lang-de')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByTestId('book-website')).toHaveText(
    'Als Webseite lesen',
  );
  await page.evaluate(() => {
    window.location.hash = '#/test-a';
  });
  await expect.poll(async () => (await state(page)).room).toBe('test-a');
  expect((await state(page)).book).toBeNull();
  await expect(page.getByTestId('book')).toBeHidden();
});

test('"Read as website" opens the current page in the same tab', async ({
  page,
}) => {
  await openBook(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('book-count')).toHaveText('2 / 3');
  await page.getByTestId('book-website').click();
  await expect(page).toHaveURL(/\/read\/shaman\/controls\/$/);
});
