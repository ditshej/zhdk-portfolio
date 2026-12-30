import { expect, test } from '@playwright/test';

// The reading website is static HTML; none of this needs WebGL.
const visible = (page: import('@playwright/test').Page) =>
  page.locator('[data-lang]:not([hidden])');

test('contents list the books and lead to the first page', async ({ page }) => {
  await page.goto('/read/');
  await expect(page.locator('h1:visible')).toHaveText('Contents');
  await page.locator('a:visible', { hasText: 'Welcome' }).click();
  await expect(page).toHaveURL(/\/read\/shaman\/welcome\/$/);
});

test('book URL shows the first page; no canvas', async ({ page }) => {
  await page.goto('/read/shaman/');
  await expect(visible(page).locator('h1')).toHaveText('Welcome, traveller');
  await expect(page).toHaveTitle('Welcome');
  await expect(page.locator('canvas')).toHaveCount(0);
});

test('turn pages, contents link and game button', async ({ page }) => {
  await page.goto('/read/shaman/welcome/');
  const pager = visible(page).locator('.read-pager');
  await expect(pager.locator('.count')).toHaveText('1 / 3');
  await expect(pager.locator('.prev')).toHaveAttribute('aria-disabled', 'true');
  await pager.locator('.next').click();
  await expect(page).toHaveURL(/\/read\/shaman\/controls\/$/);
  await expect(visible(page).locator('h1')).toHaveText('Controls');
  await visible(page).locator('.read-pager .next').click();
  await expect(page).toHaveURL(/\/read\/shaman\/world\/$/);
  await expect(visible(page).locator('.read-pager .next')).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await visible(page).locator('.read-pager .prev').click();
  await expect(page).toHaveURL(/\/read\/shaman\/controls\/$/);

  await expect(
    visible(page).locator('.read-nav a', { hasText: 'To the game' }),
  ).toHaveAttribute('href', '/#/leviathan/shaman');
  await expect(
    visible(page).locator('.read-nav a', { hasText: 'Contents' }),
  ).toHaveAttribute('href', '/read/');
});

test('English without a choice; switcher keeps the URL and stores the choice', async ({
  page,
}) => {
  await page.goto('/read/shaman/welcome/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const url = page.url();
  await page.getByRole('button', { name: 'DE' }).click();
  await expect(visible(page).locator('h1')).toHaveText('Willkommen, Reisende');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page).toHaveTitle('Willkommen');
  await expect(visible(page).locator('.read-nav a.primary')).toHaveText(
    'Ins Spiel',
  );
  expect(page.url()).toBe(url);
  expect(
    await page.evaluate(() => localStorage.getItem('zhdk-portfolio.locale')),
  ).toBe('de');

  await page.reload();
  await expect(visible(page).locator('h1')).toHaveText('Willkommen, Reisende');
  await page.getByRole('button', { name: 'EN' }).click();
  await expect(visible(page).locator('h1')).toHaveText('Welcome, traveller');
});

test('follows the stored game language', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('zhdk-portfolio.locale', 'de'),
  );
  await page.goto('/read/shaman/controls/');
  await expect(visible(page).locator('h1')).toHaveText('Steuerung');
});

test('columns sit side by side on desktop and stacked on a phone', async ({
  page,
}) => {
  const tops = async () =>
    visible(page)
      .locator('.blk-col')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto('/read/shaman/welcome/');
  let [a, b] = await tops();
  expect(a && b && a.top === b.top && a.left < b.left).toBe(true);
  await page.setViewportSize({ width: 390, height: 800 });
  [a, b] = await tops();
  expect(a && b && b.top > a.top && a.left === b.left).toBe(true);
});

test('images load', async ({ page }) => {
  await page.goto('/read/shaman/world/');
  const imgs = visible(page).locator('.blk-gallery img');
  await expect(imgs).toHaveCount(3);
  expect(
    await imgs.evaluateAll((els) =>
      els.every(
        (e) =>
          (e as HTMLImageElement).complete &&
          (e as HTMLImageElement).naturalWidth > 0,
      ),
    ),
  ).toBe(true);
});
