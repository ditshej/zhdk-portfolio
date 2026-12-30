/**
 * Pure Markdown + layout blocks to HTML (no DOM). One parser for the reading website and the
 * book modal. Raw HTML in the source is always escaped, never passed through.
 *
 * Blocks: `::: <name>` ... `:::` with the names columns (parts split by a `|||` line), gallery,
 * wide and note. An unknown name renders its content normally and adds a warning.
 */

export interface ParseOptions {
  /** Name used in messages, e.g. `content/shaman/01-welcome.en.md`. */
  file: string;
  /** Line number (1-based) of the first line of the text in the real file. */
  firstLine?: number;
  /** Prefix for relative image paths such as `images/fire.png`, e.g. `/read/shaman/`. */
  imageBase?: string;
}

export interface ParseResult {
  html: string;
  warnings: string[];
}

/** A problem in a source file; the message names file and line. */
export class ContentError extends Error {}

export const BLOCKS = ['columns', 'gallery', 'wide', 'note'] as const;

const OPEN = /^:::[ \t]*(\S+)[ \t]*$/;
const CLOSE = /^:::[ \t]*$/;
const FENCE = /^```/;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Only web links, mail links and relative paths; `javascript:` and similar become `#`. */
function safeUrl(rawUrl: string, imageBase: string | undefined): string {
  // Browsers ignore control characters and spaces in a URL; do the same before checking.
  // eslint-disable-next-line no-control-regex
  const url = rawUrl.replace(/[\u0000-\u0020\u007f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  if (scheme) {
    return ['http', 'https', 'mailto'].includes(scheme[1]!.toLowerCase())
      ? url
      : '#';
  }
  if (imageBase !== undefined && !/^[/#]/.test(url)) return imageBase + url;
  return url;
}

/** Emphasis on plain text only (never on generated tags or attributes). */
function renderEmphasis(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_(.+?)_(?!\w)/g, '$1<em>$2</em>');
}

const IMAGE_OR_LINK = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)/g;

/**
 * Inline Markdown: code, images, links, bold, italic. The text is split into tokens first
 * (code, image, link, text); every token is rendered on its own and escaped, so generated
 * tags and attributes never pass through a Markdown rule again.
 */
export function renderInline(text: string, imageBase?: string): string {
  return text
    .split(/(`[^`\n]+`)/)
    .map((part, i) => {
      if (i % 2 === 1) return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      let html = '';
      let last = 0;
      for (const m of part.matchAll(IMAGE_OR_LINK)) {
        html += renderEmphasis(part.slice(last, m.index));
        last = m.index + m[0].length;
        if (m[2] !== undefined) {
          html += `<img src="${escapeHtml(safeUrl(m[2], imageBase))}" alt="${escapeHtml(m[1]!)}" loading="lazy">`;
        } else {
          html += `<a href="${escapeHtml(safeUrl(m[4]!, undefined))}">${renderEmphasis(m[3]!)}</a>`;
        }
      }
      return html + renderEmphasis(part.slice(last));
    })
    .join('');
}

const HEADING = /^(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/;
const ULIST = /^[-*+][ \t]+(.*)$/;
const OLIST = /^\d+[.)][ \t]+(.*)$/;

/** Block-level Markdown (headings, paragraphs, lists, quotes, code, rules) without layout blocks. */
export function renderMarkdown(source: string, imageBase?: string): string {
  const lines = source.split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === '') {
      i++;
      continue;
    }
    if (FENCE.test(line)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i]!)) code.push(lines[i++]!);
      i++;
      out.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      out.push(
        `<h${level}>${renderInline(heading[2]!, imageBase)}</h${level}>`,
      );
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }
    const list = ULIST.test(line) ? 'ul' : OLIST.test(line) ? 'ol' : null;
    if (list) {
      const re = list === 'ul' ? ULIST : OLIST;
      const items: string[] = [];
      for (let m; i < lines.length && (m = re.exec(lines[i]!)); i++) {
        items.push(`<li>${renderInline(m[1]!, imageBase)}</li>`);
      }
      out.push(`<${list}>${items.join('')}</${list}>`);
      continue;
    }
    if (line.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i]!.startsWith('>')) {
        quote.push(lines[i++]!.replace(/^>[ \t]?/, ''));
      }
      out.push(
        `<blockquote>${renderMarkdown(quote.join('\n'), imageBase)}</blockquote>`,
      );
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() !== '' &&
      !FENCE.test(lines[i]!) &&
      !HEADING.test(lines[i]!)
    ) {
      para.push(lines[i++]!.trim());
    }
    out.push(`<p>${renderInline(para.join(' '), imageBase)}</p>`);
  }
  return out.join('\n');
}

function renderBlock(
  name: string,
  inner: string,
  imageBase: string | undefined,
): string {
  const md = (s: string) => renderMarkdown(s, imageBase);
  switch (name) {
    case 'columns': {
      const cols = inner
        .split('\n')
        .reduce<string[][]>(
          (acc, l) => {
            if (l.trim() === '|||') acc.push([]);
            else acc[acc.length - 1]!.push(l);
            return acc;
          },
          [[]],
        )
        .map((c) => `<div class="blk-col">${md(c.join('\n'))}</div>`);
      return `<div class="blk blk-columns">${cols.join('')}</div>`;
    }
    case 'gallery':
      return `<div class="blk blk-gallery">${md(inner)}</div>`;
    case 'wide':
      return `<div class="blk blk-wide">${md(inner)}</div>`;
    case 'note':
      return `<aside class="blk blk-note">${md(inner)}</aside>`;
    default:
      return md(inner);
  }
}

/**
 * Converts the body of a page to HTML. Throws `ContentError` ("file:line: ...") for a block that
 * is not closed, a stray `:::` or a nested block.
 */
export function parseMarkdown(source: string, opts: ParseOptions): ParseResult {
  const { file, firstLine = 1, imageBase } = opts;
  const at = (index: number) => `${file}:${firstLine + index}`;
  const warnings: string[] = [];
  const out: string[] = [];
  const lines = source.split('\n');
  let plain: string[] = [];
  const flush = () => {
    if (plain.length) out.push(renderMarkdown(plain.join('\n'), imageBase));
    plain = [];
  };

  let fenced = false;
  let open: { name: string; line: number; body: string[] } | null = null;
  lines.forEach((line, index) => {
    if (FENCE.test(line)) fenced = !fenced;
    const start = fenced ? null : OPEN.exec(line);
    if (start) {
      if (open) {
        throw new ContentError(
          `${at(index)}: block "${open.name}" opened at line ${firstLine + open.line} is not closed with ":::" (blocks cannot be nested)`,
        );
      }
      flush();
      open = { name: start[1]!, line: index, body: [] };
    } else if (!fenced && CLOSE.test(line)) {
      if (!open)
        throw new ContentError(
          `${at(index)}: unexpected ":::" without an open block`,
        );
      if (!(BLOCKS as readonly string[]).includes(open.name)) {
        warnings.push(
          `${at(open.line)}: unknown block "${open.name}" (known: ${BLOCKS.join(', ')}); content is shown normally`,
        );
      }
      out.push(renderBlock(open.name, open.body.join('\n'), imageBase));
      open = null;
    } else if (open) {
      open.body.push(line);
    } else {
      plain.push(line);
    }
  });
  if (open) {
    const b: { name: string; line: number } = open;
    throw new ContentError(
      `${at(b.line)}: block "${b.name}" is not closed with ":::"`,
    );
  }
  flush();
  return { html: out.join('\n'), warnings };
}

export interface Frontmatter {
  data: Record<string, string>;
  body: string;
  /** Line number (1-based) where the body starts in the file. */
  bodyLine: number;
}

/** Splits `---` frontmatter (`key: value` lines) from the body. */
export function splitFrontmatter(text: string, file: string): Frontmatter {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[0]?.trim() !== '---') {
    return { data: {}, body: lines.join('\n'), bodyLine: 1 };
  }
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
  if (end < 0) {
    throw new ContentError(`${file}:1: frontmatter is not closed with "---"`);
  }
  const data: Record<string, string> = {};
  lines.slice(1, end).forEach((l, i) => {
    if (l.trim() === '') return;
    const m = /^([A-Za-z][\w-]*)[ \t]*:[ \t]*(.*?)[ \t]*$/.exec(l);
    if (!m)
      throw new ContentError(
        `${file}:${i + 2}: invalid frontmatter line "${l}"`,
      );
    data[m[1]!] = m[2]!.replace(/^(["'])(.*)\1$/, '$2');
  });
  return { data, body: lines.slice(end + 1).join('\n'), bodyLine: end + 2 };
}
