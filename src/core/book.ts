import { LOCALES, type Locale } from '../i18n';
import { ContentError, parseMarkdown, splitFrontmatter } from './markdown';

/** One Markdown file as read from `content/<book>/`. */
export interface SourceFile {
  book: string;
  /** File name, e.g. `01-welcome.en.md`. */
  name: string;
  text: string;
}

export interface BookPage {
  /** File name without number and language, e.g. `welcome`; used in the URL. */
  slug: string;
  /** Place in the game: room id and place name (equal in all languages). */
  room: string;
  place: string;
  title: Record<Locale, string>;
  html: Record<Locale, string>;
}

export interface Book {
  id: string;
  pages: BookPage[];
}

export interface BuiltBooks {
  books: Book[];
  warnings: string[];
}

const FILE_NAME = /^(\d+)-([a-z0-9]+(?:-[a-z0-9]+)*)\.([a-z]{2})\.md$/;

interface Parsed {
  room: string;
  place: string;
  title: string;
  html: string;
}

function parseFile(file: SourceFile, warnings: string[]): Parsed {
  const path = `content/${file.book}/${file.name}`;
  const fm = splitFrontmatter(file.text, path);
  for (const key of ['room', 'place', 'title']) {
    if (!fm.data[key]) {
      throw new ContentError(`${path}:1: frontmatter key "${key}" is missing`);
    }
  }
  const result = parseMarkdown(fm.body, {
    file: path,
    firstLine: fm.bodyLine,
    imageBase: `/read/${file.book}/`,
  });
  warnings.push(...result.warnings);
  return {
    room: fm.data['room']!,
    place: fm.data['place']!,
    title: fm.data['title']!,
    html: result.html,
  };
}

/**
 * Turns all content files into books. Throws a `ContentError` with a clear message when a page
 * lacks a language, `room`/`place` differ between languages, or a block is not closed.
 */
export function buildBooks(files: readonly SourceFile[]): BuiltBooks {
  const warnings: string[] = [];
  // book -> "01-welcome" -> locale -> file
  const tree = new Map<string, Map<string, Map<Locale, SourceFile>>>();
  for (const file of files) {
    const m = FILE_NAME.exec(file.name);
    const locale = m?.[3] as Locale | undefined;
    if (!m || !locale || !LOCALES.includes(locale)) {
      throw new ContentError(
        `content/${file.book}/${file.name}: file name must look like "01-welcome.en.md" (number, name, language ${LOCALES.join('/')})`,
      );
    }
    const pages = tree.get(file.book) ?? new Map();
    tree.set(file.book, pages);
    const stem = `${m[1]}-${m[2]}`;
    const langs = pages.get(stem) ?? new Map();
    pages.set(stem, langs);
    langs.set(locale, file);
  }

  const books: Book[] = [];
  for (const [id, pages] of [...tree].sort(([a], [b]) => a.localeCompare(b))) {
    const slugs = new Set<string>();
    const list: BookPage[] = [];
    for (const [stem, langs] of [...pages].sort(([a], [b]) =>
      a.localeCompare(b, 'en', { numeric: true }),
    )) {
      const slug = stem.replace(/^\d+-/, '');
      for (const locale of LOCALES) {
        if (!langs.has(locale)) {
          throw new ContentError(
            `Book "${id}", page "${slug}": language "${locale}" is missing (expected content/${id}/${stem}.${locale}.md)`,
          );
        }
      }
      if (slugs.has(slug)) {
        throw new ContentError(
          `Book "${id}": page name "${slug}" is used twice`,
        );
      }
      slugs.add(slug);
      const parsed = Object.fromEntries(
        LOCALES.map((l) => [l, parseFile(langs.get(l)!, warnings)]),
      ) as Record<Locale, Parsed>;
      const [first, ...rest] = LOCALES.map((l) => parsed[l]);
      for (const other of rest) {
        if (other!.room !== first!.room || other!.place !== first!.place) {
          throw new ContentError(
            `Book "${id}", page "${slug}": room/place differ between languages (${LOCALES.map((l) => `${l}: ${parsed[l].room}/${parsed[l].place}`).join(', ')})`,
          );
        }
      }
      list.push({
        slug,
        room: first!.room,
        place: first!.place,
        title: Object.fromEntries(
          LOCALES.map((l) => [l, parsed[l].title]),
        ) as Record<Locale, string>,
        html: Object.fromEntries(
          LOCALES.map((l) => [l, parsed[l].html]),
        ) as Record<Locale, string>,
      });
    }
    books.push({ id, pages: list });
  }
  return { books, warnings };
}
