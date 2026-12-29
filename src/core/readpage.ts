import {
  FALLBACK_LOCALE,
  LOCALES,
  STORAGE_KEY,
  messages,
  type Locale,
} from '../i18n';
import type { Book } from './book';
import { escapeHtml } from './markdown';

/** Static pages of the reading website: path inside `dist` -> HTML. Pure, no file access. */

const t = (locale: Locale, key: keyof (typeof messages)['en']) =>
  messages[locale][key];

/** Both languages are in the page; this script shows the stored one (English without a choice). */
const SCRIPT = `(function(){
var K=${JSON.stringify(STORAGE_KEY)},L=${JSON.stringify(LOCALES)},F=${JSON.stringify(FALLBACK_LOCALE)};
function get(){try{var v=localStorage.getItem(K);return L.indexOf(v)>=0?v:F}catch(e){return F}}
function show(l){
document.documentElement.lang=l;
document.querySelectorAll('[data-lang]').forEach(function(e){e.hidden=e.getAttribute('data-lang')!==l});
document.querySelectorAll('[data-set-lang]').forEach(function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-set-lang')===l))});
var ti=document.querySelector('[data-lang="'+l+'"] [data-title]');if(ti)document.title=ti.getAttribute('data-title')}
document.addEventListener('click',function(e){
var b=e.target.closest&&e.target.closest('[data-set-lang]');if(!b)return;
var l=b.getAttribute('data-set-lang');try{localStorage.setItem(K,l)}catch(x){}show(l)});
show(get())})();`;

function switcher(): string {
  const buttons = LOCALES.map(
    (l) =>
      `<button type="button" data-set-lang="${l}" aria-pressed="${l === FALLBACK_LOCALE}" lang="${l}">${l.toUpperCase()}</button>`,
  ).join('');
  return `<div class="lang" role="group" aria-label="${LOCALES.map((l) => t(l, 'read.language')).join(' / ')}">${buttons}</div>`;
}

function shell(opts: {
  titles: Record<Locale, string>;
  body: Record<Locale, string>;
}): string {
  const sections = LOCALES.map(
    (l) =>
      `<div data-lang="${l}" lang="${l}"${l === FALLBACK_LOCALE ? '' : ' hidden'}>${opts.body[l]}</div>`,
  ).join('\n');
  return `<!doctype html>
<html lang="${FALLBACK_LOCALE}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(opts.titles[FALLBACK_LOCALE])}</title>
<link rel="stylesheet" href="/read/read.css">
</head>
<body>
<header class="read-top">${switcher()}</header>
<main class="read">
${sections}
</main>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

/** URL of a page; the first page of a book is also served at `/read/<book>/`. */
export const pageUrl = (book: string, slug: string) => `/read/${book}/${slug}/`;

/** `/#/<room>/<place>`: the place of the page in the game. */
export const gameUrl = (room: string, place: string) =>
  `/#/${encodeURIComponent(room)}/${encodeURIComponent(place)}`;

function bookTitle(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ');
}

export function renderToc(books: readonly Book[]): string {
  const body = Object.fromEntries(
    LOCALES.map((l) => {
      const items = books
        .map(
          (b) =>
            `<section><h2>${escapeHtml(bookTitle(b.id))}</h2><ol>${b.pages
              .map(
                (p) =>
                  `<li><a href="${pageUrl(b.id, p.slug)}">${escapeHtml(p.title[l])}</a></li>`,
              )
              .join('')}</ol></section>`,
        )
        .join('\n');
      return [
        l,
        `<h1 data-title="${escapeHtml(t(l, 'read.title'))}">${escapeHtml(t(l, 'read.toc'))}</h1>\n${items}`,
      ];
    }),
  ) as Record<Locale, string>;
  const titles = Object.fromEntries(
    LOCALES.map((l) => [l, t(l, 'read.toc')]),
  ) as Record<Locale, string>;
  return shell({ titles, body });
}

export function renderPage(book: Book, index: number): string {
  const page = book.pages[index]!;
  const prev = book.pages[index - 1];
  const next = book.pages[index + 1];
  const body = Object.fromEntries(
    LOCALES.map((l) => {
      const nav = (p: typeof prev, label: string, cls: string) =>
        p
          ? `<a class="btn ${cls}" href="${pageUrl(book.id, p.slug)}" rel="${cls}">${escapeHtml(label)}</a>`
          : `<span class="btn ${cls} disabled" aria-disabled="true">${escapeHtml(label)}</span>`;
      return [
        l,
        `<nav class="read-nav" aria-label="${escapeHtml(t(l, 'read.page'))}">
<a class="btn" href="/read/">${escapeHtml(t(l, 'read.toc'))}</a>
<a class="btn primary" href="${gameUrl(page.room, page.place)}">${escapeHtml(t(l, 'read.toGame'))}</a>
</nav>
<article class="page" data-title="${escapeHtml(page.title[l])}">
${page.html[l]}
</article>
<nav class="read-nav read-pager">
${nav(prev, t(l, 'read.back'), 'prev')}
<span class="count">${index + 1} / ${book.pages.length}</span>
${nav(next, t(l, 'read.next'), 'next')}
</nav>`,
      ];
    }),
  ) as Record<Locale, string>;
  return shell({ titles: page.title, body });
}

/** All generated pages: path (below `dist`) -> HTML. The first page is also the book URL. */
export function renderSite(books: readonly Book[]): Map<string, string> {
  const files = new Map<string, string>([
    ['read/index.html', renderToc(books)],
  ]);
  for (const book of books) {
    book.pages.forEach((page, i) => {
      const html = renderPage(book, i);
      files.set(`read/${book.id}/${page.slug}/index.html`, html);
      if (i === 0) files.set(`read/${book.id}/index.html`, html);
    });
  }
  return files;
}
