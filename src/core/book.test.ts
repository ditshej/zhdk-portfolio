import { describe, expect, it } from 'vitest';
import { buildBooks, type SourceFile } from './book';
import { gameUrl, renderPage, renderSite, renderToc } from './readpage';

const file = (
  name: string,
  room = 'r',
  place = 'p',
  body = 'Hi',
): SourceFile => ({
  book: 'b',
  name,
  text: `---\nroom: ${room}\nplace: ${place}\ntitle: T ${name}\n---\n${body}\n`,
});
const pair = (stem: string) => [file(`${stem}.en.md`), file(`${stem}.de.md`)];

describe('buildBooks', () => {
  it('builds ordered pages with slug, place and both languages', () => {
    const { books } = buildBooks([
      ...pair('10-last'),
      ...pair('02-second'),
      ...pair('01-first'),
    ]);
    expect(books).toHaveLength(1);
    expect(books[0]!.pages.map((p) => p.slug)).toEqual([
      'first',
      'second',
      'last',
    ]);
    const page = books[0]!.pages[0]!;
    expect([page.room, page.place]).toEqual(['r', 'p']);
    expect(page.title.de).toBe('T 01-first.de.md');
    expect(page.html.en).toBe('<p>Hi</p>');
  });

  it('stops when a language is missing, naming book, page and language', () => {
    expect(() => buildBooks([file('01-a.en.md')])).toThrow(
      /Book "b", page "a": language "de" is missing/,
    );
  });

  it('stops when room or place differ between languages', () => {
    expect(() =>
      buildBooks([file('01-a.en.md'), file('01-a.de.md', 'r', 'other')]),
    ).toThrow(/Book "b", page "a": room\/place differ/);
    expect(() =>
      buildBooks([file('01-a.en.md'), file('01-a.de.md', 'x')]),
    ).toThrow(/room\/place differ/);
  });

  it('stops on a missing ::: with file and line', () => {
    expect(() =>
      buildBooks([
        file('01-a.en.md', 'r', 'p', 'x\n::: note\nopen'),
        file('01-a.de.md'),
      ]),
    ).toThrow(/content\/b\/01-a\.en\.md:7: block "note" is not closed/);
  });

  it('stops on bad file names, missing keys and duplicate page names', () => {
    expect(() => buildBooks([file('welcome.en.md')])).toThrow(/file name/);
    expect(() => buildBooks([file('01-a.fr.md')])).toThrow(/file name/);
    expect(() =>
      buildBooks([
        { book: 'b', name: '01-a.en.md', text: '# no frontmatter' },
        file('01-a.de.md'),
      ]),
    ).toThrow(/key "room" is missing/);
    expect(() => buildBooks([...pair('01-a'), ...pair('02-a')])).toThrow(
      /used twice/,
    );
  });

  it('collects warnings of unknown blocks', () => {
    const { warnings } = buildBooks([
      file('01-a.en.md', 'r', 'p', '::: odd\nx\n:::'),
      file('01-a.de.md'),
    ]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('01-a.en.md:6');
  });

  it('prefixes relative images with the book path', () => {
    const { books } = buildBooks([
      file('01-a.en.md', 'r', 'p', '![x](images/a.png)'),
      file('01-a.de.md'),
    ]);
    expect(books[0]!.pages[0]!.html.en).toContain('/read/b/images/a.png');
  });
});

describe('reading website', () => {
  const { books } = buildBooks([...pair('01-a'), ...pair('02-b')]);

  it('generates the contents, the book URL and every page', () => {
    expect([...renderSite(books).keys()].sort()).toEqual([
      'read/b/a/index.html',
      'read/b/b/index.html',
      'read/b/index.html',
      'read/index.html',
    ]);
  });

  it('every page has title, game button, contents link, back/next', () => {
    const first = renderPage(books[0]!, 0);
    expect(first).toContain('data-title="T 01-a.en.md"');
    expect(first).toContain('href="/#/r/p"');
    expect(first).toContain('href="/read/"');
    expect(first).toContain('href="/read/b/b/"');
    expect(first).toContain('class="btn prev disabled"');
    expect(first).toContain('1 / 2');
    expect(renderPage(books[0]!, 1)).toContain('class="btn next disabled"');
  });

  it('contains both languages, English visible without a choice', () => {
    const html = renderPage(books[0]!, 0);
    expect(html).toContain('<div data-lang="en" lang="en">');
    expect(html).toContain('<div data-lang="de" lang="de" hidden>');
    expect(html).toContain('zhdk-portfolio.locale');
  });

  it('lists all pages in the contents', () => {
    expect(renderToc(books)).toContain('href="/read/b/b/"');
  });

  it('builds the game URL from room and place', () => {
    expect(gameUrl('leviathan', 'shaman')).toBe('/#/leviathan/shaman');
  });
});
