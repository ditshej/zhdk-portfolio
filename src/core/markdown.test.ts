import { describe, expect, it } from 'vitest';
import {
  ContentError,
  parseMarkdown,
  renderInline,
  splitFrontmatter,
} from './markdown';

const parse = (src: string, imageBase?: string) =>
  parseMarkdown(src, { file: 'f.md', ...(imageBase ? { imageBase } : {}) });

describe('normal Markdown', () => {
  it('renders headings, paragraphs, lists, quotes, rules and code', () => {
    const { html } = parse(
      [
        '# Title',
        'one',
        'two',
        '',
        '- a',
        '- b',
        '',
        '1. x',
        '2. y',
        '',
        '> quoted',
        '',
        '---',
        '```',
        '<b>x</b>',
        '```',
      ].join('\n'),
    );
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<p>one two</p>');
    expect(html).toContain('<ul><li>a</li><li>b</li></ul>');
    expect(html).toContain('<ol><li>x</li><li>y</li></ol>');
    expect(html).toContain('<blockquote><p>quoted</p></blockquote>');
    expect(html).toContain('<hr>');
    expect(html).toContain('<pre><code>&lt;b&gt;x&lt;/b&gt;</code></pre>');
  });

  it('renders inline formatting, links and images', () => {
    expect(renderInline('**b** *i* _u_ `c<d>`')).toBe(
      '<strong>b</strong> <em>i</em> <em>u</em> <code>c&lt;d&gt;</code>',
    );
    expect(renderInline('[x](https://a.ch/?a=1&b=2)')).toBe(
      '<a href="https://a.ch/?a=1&amp;b=2">x</a>',
    );
    expect(renderInline('![alt](images/a.png)', '/read/b/')).toContain(
      'src="/read/b/images/a.png" alt="alt"',
    );
    expect(renderInline('![alt](/abs.png)', '/read/b/')).toContain(
      'src="/abs.png"',
    );
  });
});

describe('layout blocks', () => {
  it('columns split at |||', () => {
    const { html } = parse('::: columns\nleft\n|||\nright\n:::');
    expect(html).toBe(
      '<div class="blk blk-columns"><div class="blk-col"><p>left</p></div><div class="blk-col"><p>right</p></div></div>',
    );
  });

  it('gallery, wide and note', () => {
    const g = parse('::: gallery\n![a](a.png)\n![b](b.png)\n:::', '/r/').html;
    expect(g).toContain('blk-gallery');
    expect(g.match(/<img/g)).toHaveLength(2);
    expect(parse('::: wide\n![a](a.png)\n:::').html).toContain('blk-wide');
    expect(parse('::: note\nHint\n:::').html).toBe(
      '<aside class="blk blk-note"><p>Hint</p></aside>',
    );
  });

  it('mixes blocks and normal Markdown in order', () => {
    const { html } = parse('before\n\n::: note\nx\n:::\n\nafter');
    expect(html.indexOf('before')).toBeLessThan(html.indexOf('blk-note'));
    expect(html.indexOf('blk-note')).toBeLessThan(html.indexOf('after'));
  });

  it('ignores ::: inside a code fence', () => {
    const { html, warnings } = parse('```\n::: note\n```');
    expect(html).toContain('::: note');
    expect(warnings).toEqual([]);
  });

  it('shows an unknown block normally and warns with file and line', () => {
    const r = parseMarkdown('a\n::: fancy\ntext\n:::', {
      file: 'c/x.md',
      firstLine: 10,
    });
    expect(r.html).toContain('<p>text</p>');
    expect(r.html).not.toContain('blk');
    expect(r.warnings).toEqual([
      expect.stringContaining('c/x.md:11: unknown block "fancy"'),
    ]);
  });
});

describe('errors', () => {
  it('reports a missing ::: with file and line', () => {
    expect(() =>
      parseMarkdown('a\n\n::: note\ntext', { file: 'c/x.md', firstLine: 5 }),
    ).toThrow(/c\/x\.md:7: block "note" is not closed/);
  });

  it('reports a stray ::: and nested blocks', () => {
    expect(() => parse('a\n:::')).toThrow(/f\.md:2: unexpected ":::"/);
    expect(() => parse('::: note\n::: columns\n:::\n:::')).toThrow(
      ContentError,
    );
    expect(() => parse('::: note\n::: columns\n:::\n:::')).toThrow(/f\.md:2/);
  });
});

describe('raw HTML', () => {
  it('is escaped, never executed', () => {
    const { html } = parse(
      '<script>alert(1)</script>\n\n::: note\n<img src=x onerror=alert(1)>\n:::',
    );
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/<img/);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('rejects javascript: hidden behind control characters', () => {
    expect(renderInline('[a](\x01javascript:alert(1))')).not.toContain(
      'javascript',
    );
    expect(renderInline('![a](\x01javascript:alert)')).not.toContain(
      'javascript',
    );
  });

  it('turns javascript: links into #', () => {
    expect(renderInline('[x](javascript:alert)')).toBe('<a href="#">x</a>');
    expect(renderInline('![x](data:text/html,a)')).toContain('src="#"');
  });

  it('cannot break out of an attribute', () => {
    expect(renderInline('![a" onerror="x](p.png)')).toContain(
      'alt="a&quot; onerror=&quot;x"',
    );
  });
});

describe('frontmatter', () => {
  it('reads keys and gives the body line', () => {
    const fm = splitFrontmatter(
      '---\nroom: a\nplace: "b"\n\ntitle: T\n---\nbody',
      'f.md',
    );
    expect(fm.data).toEqual({ room: 'a', place: 'b', title: 'T' });
    expect(fm.body).toBe('body');
    expect(fm.bodyLine).toBe(7);
  });

  it('works without frontmatter and reports broken frontmatter', () => {
    expect(splitFrontmatter('x\r\ny', 'f.md')).toEqual({
      data: {},
      body: 'x\ny',
      bodyLine: 1,
    });
    expect(() => splitFrontmatter('---\nroom: a', 'f.md')).toThrow(/f\.md:1/);
    expect(() => splitFrontmatter('---\nnonsense\n---', 'f.md')).toThrow(
      /f\.md:2/,
    );
  });
});

describe('renderInline tokens', () => {
  it('keeps nested image/link syntax out of the alt attribute', () => {
    const html = renderInline('![a [b](https://example.com) c](images/a.png)');
    const alt = /alt="([^"]*)"/.exec(html)![1]!;
    expect(alt).not.toContain('<');
    expect(html.match(/<img /g)).toHaveLength(1);
  });

  it('leaves * and _ in image and link URLs unchanged', () => {
    expect(renderInline('![x](a*b*c.png)', '/r/')).toContain(
      'src="/r/a*b*c.png"',
    );
    expect(renderInline('![x](a_b_c.png)', '/r/')).toContain(
      'src="/r/a_b_c.png"',
    );
    expect(renderInline('[x](https://a.ch/*b*/_c_)')).toContain(
      'href="https://a.ch/*b*/_c_"',
    );
  });

  it('applies emphasis in link text and escapes attributes', () => {
    expect(renderInline('[**x**](https://a.ch)')).toBe(
      '<a href="https://a.ch"><strong>x</strong></a>',
    );
    expect(renderInline('![a"b](x.png)')).toContain('alt="a&quot;b"');
  });
});
