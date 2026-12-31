import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { buildBooks, type BuiltBooks, type SourceFile } from '../src/core/book';
import { renderSite } from '../src/core/readpage';

const VIRTUAL = 'virtual:books';
const RESOLVED = `\0${VIRTUAL}`;
const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function readContent(root: string): {
  files: SourceFile[];
  images: Map<string, Buffer>;
} {
  const dir = join(root, 'content');
  const files: SourceFile[] = [];
  const images = new Map<string, Buffer>();
  if (!existsSync(dir)) return { files, images };
  for (const book of readdirSync(dir, { withFileTypes: true })) {
    if (!book.isDirectory()) continue;
    const bookDir = join(dir, book.name);
    for (const f of readdirSync(bookDir, { withFileTypes: true })) {
      if (f.isFile() && f.name.endsWith('.md')) {
        files.push({
          book: book.name,
          name: f.name,
          text: readFileSync(join(bookDir, f.name), 'utf8'),
        });
      }
    }
    const imgDir = join(bookDir, 'images');
    if (existsSync(imgDir)) {
      for (const img of readdirSync(imgDir)) {
        images.set(
          `read/${book.name}/images/${img}`,
          readFileSync(join(imgDir, img)),
        );
      }
    }
  }
  return { files, images };
}

/**
 * Reads `content/`, checks it (a content error stops the build with a clear message), provides
 * the book data as module `virtual:books` and writes the static reading website to `dist/read/`.
 * In dev it serves the same pages.
 */
export function booksPlugin(): Plugin {
  let root = process.cwd();
  const css = () =>
    ['blocks.css', 'read.css']
      .map((f) => readFileSync(join(root, 'src/read', f), 'utf8'))
      .join('\n');
  const load = (): BuiltBooks & { site: Map<string, string | Buffer> } => {
    const { files, images } = readContent(root);
    const built = buildBooks(files);
    const site = new Map<string, string | Buffer>(renderSite(built.books));
    site.set('read/read.css', css());
    images.forEach((data, path) => site.set(path, data));
    return { ...built, site };
  };

  return {
    name: 'zhdk-books',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : null;
    },
    load(id) {
      if (id !== RESOLVED) return null;
      try {
        const { books, warnings } = load();
        warnings.forEach((w) => this.warn(w));
        return `export const books = ${JSON.stringify(books)};`;
      } catch (e) {
        this.error(e instanceof Error ? e.message : String(e));
      }
    },
    buildStart() {
      try {
        const { warnings } = load();
        warnings.forEach((w) => this.warn(w));
      } catch (e) {
        this.error(e instanceof Error ? e.message : String(e));
      }
    },
    generateBundle() {
      const { site } = load();
      site.forEach((source, fileName) =>
        this.emitFile({ type: 'asset', fileName, source }),
      );
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]!;
        if (!url.startsWith('/read/')) return next();
        try {
          const { site } = load();
          const path = url.slice(1).replace(/\/$/, '/index.html');
          const data = site.get(path) ?? site.get(`${path}/index.html`);
          if (data === undefined) return next();
          const ext = path.slice(path.lastIndexOf('.'));
          res.setHeader(
            'Content-Type',
            MIME[ext] ??
              (ext === '.css' ? 'text/css' : 'text/html; charset=utf-8'),
          );
          res.end(data);
        } catch (e) {
          res.statusCode = 500;
          res.end(e instanceof Error ? e.message : String(e));
        }
      });
    },
  };
}
