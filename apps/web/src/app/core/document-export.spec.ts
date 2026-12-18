import { strFromU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildDocumentModel,
  buildExportHtml,
  createDocxExport,
  createPrintSession,
  DOCUMENT_PRINT_CSS,
  downloadExport,
  exportFilename,
  exportMarkdown,
  sanitizeExportHtml,
} from './document-export';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.querySelectorAll('iframe').forEach((frame) => frame.remove());
});

describe('browser document exports', () => {
  it('preserves Markdown and safely fences code containing backticks and hostile language labels', () => {
    expect(exportMarkdown({ markdown: '# Heading', language: 'markdown' })).toBe('# Heading');
    expect(exportMarkdown({ markdown: '```\n# not a heading\n````', language: 'typescript' })).toBe(
      '`````typescript\n```\n# not a heading\n````\n`````',
    );
    expect(exportMarkdown({ markdown: '<script>text</script>', language: 'html\n```' })).toContain(
      '```text\n',
    );
    expect(exportFilename({ markdown: '', filename: '../bad:name.ts' }, 'docx')).toBe(
      'bad-name.docx',
    );
  });

  it('builds heading, inline, quote, task, nested list, table, code and diagram structure', () => {
    const model = buildDocumentModel(`
      <h1>One</h1><h6>Six</h6>
      <p>Normal <strong>bold <em>both</em></strong> <code>code</code> <del>gone</del>
        <a href="https://example.test/docs">docs</a><a href="javascript:alert(1)">bad</a></p>
      <ol start="3"><li>First <strong>item</strong><ul><li>Nested</li></ul></li><li>Second</li></ol>
      <ul><li><input type="checkbox" checked disabled>Done</li></ul>
      <blockquote><p>Quote</p></blockquote>
      <table><thead><tr><th>Header</th></tr></thead><tbody><tr><td><p>Cell</p></td></tr></tbody></table>
      <pre><code>const x = 1;\nreturn x;</code></pre>
      <div class="mermaid"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><title>Flow</title><rect width="20" height="10"/></svg></div>
    `);
    const paragraphs = model.blocks.filter((block) => block.kind === 'paragraph');
    expect(paragraphs.filter((block) => block.heading).map((block) => block.heading)).toEqual([
      1, 6,
    ]);
    const formatted = paragraphs.find((block) => block.runs.some((run) => run.text === 'both'));
    expect(formatted?.runs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: 'bold ', bold: true }),
        expect.objectContaining({ text: 'both', bold: true, italic: true }),
        expect.objectContaining({ text: 'code', code: true }),
        expect.objectContaining({ text: 'gone', strike: true }),
        expect.objectContaining({ text: 'docs', link: 'https://example.test/docs' }),
      ]),
    );
    const lists = paragraphs.filter((block) => block.list);
    expect(
      lists.map((block) => ({
        text: block.runs.map((run) => run.text).join(''),
        level: block.list?.level,
        ordered: block.list?.ordered,
      })),
    ).toEqual([
      { text: 'First item', level: 0, ordered: true },
      { text: 'Nested', level: 1, ordered: false },
      { text: 'Second', level: 0, ordered: true },
      { text: '[x] Done', level: 0, ordered: false },
    ]);
    expect(lists[0]?.list?.start).toBe(3);
    expect(lists[0]?.list?.id).toBe(lists[2]?.list?.id);
    expect(paragraphs.some((block) => block.quote && block.runs[0]?.text === 'Quote')).toBe(true);
    expect(
      paragraphs.some((block) => block.code && block.runs[0]?.text.includes('\nreturn x;')),
    ).toBe(true);
    const table = model.blocks.find((block) => block.kind === 'table');
    expect(table?.rows[0]?.[0]?.[0]?.runs).toEqual([{ text: 'Header', bold: true }]);
    expect(table?.rows[1]?.[0]?.[0]?.runs).toEqual([{ text: 'Cell' }]);
    expect(model.blocks.find((block) => block.kind === 'diagram')).toMatchObject({
      fallback: 'Flow',
    });
  });

  it('generates a real Word archive with headings, hyperlinks, hierarchy, quote, table and code', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const result = await createDocxExport({
      title: 'Synthetic export',
      markdown:
        '# Heading\n\n###### Deep\n\n**Bold** and *italic*, ~~strike~~, `inline`, [Docs](https://example.test/docs).\n\n3. First\n   - Nested\n4. Second\n\n- [x] Done\n\n> Quote\n\n| Header | Value |\n| --- | --- |\n| A | B |\n\n```ts\nconst x = 1;\n```',
    });
    const archive = unzipSync(new Uint8Array(await result.blob.arrayBuffer()));
    const xml = strFromU8(archive['word/document.xml'] ?? new Uint8Array());
    const rels = strFromU8(archive['word/_rels/document.xml.rels'] ?? new Uint8Array());
    const numbering = strFromU8(archive['word/numbering.xml'] ?? new Uint8Array());
    expect(xml).toContain('w:val="Heading1"');
    expect(xml).toContain('w:val="Heading6"');
    expect(xml).toContain('<w:hyperlink');
    expect(rels).toContain('Target="https://example.test/docs"');
    expect(xml).toContain('<w:ilvl w:val="1"');
    expect(numbering).toContain('w:val="decimal"');
    expect(numbering).toContain('w:val="bullet"');
    expect(numbering).toContain('<w:start w:val="3"');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('Consolas');
    expect(xml).toContain('Quote');
    expect(xml).toContain('<w:strike');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('discloses readable math fallback in the model', () => {
    const model = buildDocumentModel(
      '<p><span class="katex"><span class="katex-mathml"><math><semantics><mi>x</mi><annotation encoding="application/x-tex">x^2</annotation></semantics></math></span><span class="katex-html">duplicate</span></span></p>',
    );
    expect(model.notices.join(' ')).toContain('math as readable source text');
    expect(model.blocks[0]).toMatchObject({ runs: [{ text: 'x^2' }] });
  });

  it('removes active content and all remote subresources while retaining sharp SVG and math', () => {
    const html =
      sanitizeExportHtml(`<script>alert(1)</script><base href="https://evil.test/"><iframe src="https://evil.test/frame"></iframe>
      <img src="https://evil.test/pixel" srcset="https://evil.test/2x 2x" onerror="alert(1)" alt="remote image">
      <span class="katex" style="height:1em;background-image:url(https://evil.test/bg)"><math><mi>x</mi></math></span>
      <a href="javascript:alert(1)" ping="https://evil.test/ping">bad</a>
      <svg onload="alert(1)"><style>.node{fill:url(https://evil.test/fill)}</style><foreignObject><img src="https://evil.test/foreign"></foreignObject><use href="https://evil.test/s.svg#x"></use><rect fill="url(#local)"></rect></svg>`);
    expect(html).not.toMatch(
      /<script|<iframe|<base|foreignObject|onerror=|onload=|srcset=|ping=/iu,
    );
    expect(html).not.toContain('https://evil.test');
    expect(html).toContain('<svg');
    expect(html).toContain('<math');
    expect(html).toContain('remote image');
    const output = buildExportHtml(
      html,
      '</title><script>bad()</script>',
      '@import "https://evil.test/css"; .katex{font-size:1.21em}',
    );
    expect(output).toContain("default-src 'none'; script-src 'none'; connect-src 'none'");
    expect(output).toContain('&lt;/title&gt;&lt;script&gt;');
    expect(output).not.toContain('https://evil.test');
    const escapedCss = buildExportHtml(
      '<p>Safe</p>',
      'Safe',
      String.raw`@font-face{font-family:evil;src:u\rl(/api/leak?text=private)} p{font-family:evil}`,
    );
    expect(escapedCss).not.toContain('/api/leak');
    expect(DOCUMENT_PRINT_CSS).toContain('break-inside: avoid');
    expect(DOCUMENT_PRINT_CSS).toContain('.katex-display');
  });

  it('revokes download URLs and removes temporary anchors on disposal', () => {
    vi.useFakeTimers();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:export-test');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const dispose = downloadExport(new Blob(['text']), 'test.md');
    expect(document.querySelector('a[download="test.md"]')).not.toBeNull();
    dispose();
    dispose();
    expect(document.querySelector('a[download="test.md"]')).toBeNull();
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:export-test');
    vi.runAllTimers();
  });

  it('creates the print iframe synchronously with scripts disabled, waits for local fonts, then cleans up', async () => {
    const session = createPrintSession();
    const frame = document.querySelector('iframe');
    if (!frame) throw new Error('Missing print iframe.');
    expect(frame).not.toBeNull();
    expect(frame.getAttribute('sandbox')).toBe('allow-same-origin allow-modals');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts');
    expect(frame.referrerPolicy).toBe('no-referrer');
    let resolveFonts!: () => void;
    const ready = new Promise<void>((resolve) => {
      resolveFonts = resolve;
    });
    const localDocument = document.implementation.createHTMLDocument('Print');
    Object.defineProperty(localDocument, 'fonts', { value: { ready }, configurable: true });
    const print = vi.fn();
    const localWindow = new EventTarget();
    Object.assign(localWindow, {
      print,
      focus: vi.fn(),
      requestAnimationFrame: (callback: FrameRequestCallback) => {
        callback(0);
        return 1;
      },
    });
    Object.defineProperty(frame, 'contentDocument', {
      get: () => localDocument,
      configurable: true,
    });
    Object.defineProperty(frame, 'contentWindow', { get: () => localWindow, configurable: true });
    const pending = session.print(
      '<html><head><script>bad()</script><link href="https://evil.test/css"></head><body><p>Print me</p><img src="https://evil.test/image"></body></html>',
    );
    expect(frame.srcdoc).not.toContain('https://evil.test');
    expect(frame.srcdoc).not.toContain('<script>');
    frame.dispatchEvent(new Event('load'));
    await Promise.resolve();
    expect(print).not.toHaveBeenCalled();
    resolveFonts();
    await pending;
    expect(print).toHaveBeenCalledOnce();
    localWindow.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('aborts pending print loads and removes the iframe without printing', async () => {
    const session = createPrintSession();
    const controller = new AbortController();
    const pending = session.print('<p>Cancelled</p>', controller.signal);
    const rejected = expect(pending).rejects.toThrow('cancelled');
    controller.abort();
    await rejected;
    expect(document.querySelector('iframe')).toBeNull();
  });
});
