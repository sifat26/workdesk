import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMarkdownPreview, renderRichMarkdown, sanitizeRichHtml } from './markdown';

const diagram = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock('mermaid', () => ({ default: diagram }));
vi.mock('katex', async (original) => {
  const actual = await original<typeof import('katex')>();
  return { ...actual, renderToString: vi.fn(actual.renderToString) };
});

describe('renderMarkdownPreview', () => {
  it('renders markdown and strips script and event-handler payloads', () => {
    const html = renderMarkdownPreview(
      '# Heading\n\n<script>alert("xss")</script>\n\n<img src="x" onerror="alert(1)" />\n\n[link](javascript:alert(1))',
    );

    expect(html).toContain('<h1>Heading</h1>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('alert("xss")');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('javascript:');
  });

  it('returns an empty string for a pure script payload without XSS', () => {
    const html = renderMarkdownPreview('<script>alert(1)</script>');

    expect(html).toBe('');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('alert(1)');
  });

  it('keeps basic safe formatting and inline code', () => {
    const html = renderMarkdownPreview('**bold** and `code`');

    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<code>code</code>');
  });

  it('renders fenced code blocks with a language badge and copy button without inline handlers or data duplication', () => {
    const html = renderMarkdownPreview('```typescript\nconst value = 1 < 2;\n```');
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const block = parsed.querySelector('.code-block');
    const code = block?.querySelector('pre code');
    const copyButton = block?.querySelector('button.code-copy-btn');

    expect(block).not.toBeNull();
    expect(block?.querySelector('.code-lang')?.textContent).toBe('typescript');
    expect(code?.textContent).toContain('const value = 1 < 2;');
    expect(code?.innerHTML).toContain('&lt;');
    expect(copyButton?.textContent).toBe('Copy');
    expect(copyButton?.getAttribute('onclick')).toBeNull();
    expect(copyButton?.hasAttribute('data-code')).toBe(false);
    expect(html).not.toContain('data-code');
    expect(html).not.toContain('onclick');
  });

  it('uses a text badge for fenced code blocks without a language', () => {
    const html = renderMarkdownPreview('```\nplain text\n```');
    const parsed = new DOMParser().parseFromString(html, 'text/html');

    expect(parsed.querySelector('.code-lang')?.textContent).toBe('text');
    expect(parsed.querySelector('button.code-copy-btn')?.textContent).toBe('Copy');
    expect(parsed.querySelector('pre code')?.textContent).toContain('plain text');
  });

  it('keeps sanitizing malicious markdown and fenced code language labels', () => {
    const html = renderMarkdownPreview(
      [
        '<script>alert("xss")</script>',
        '<img src="x" onerror="alert(1)" />',
        '<button onclick="alert(2)">Fake copy</button>',
        '[bad](javascript:alert(3))',
        '```js" onmouseover="alert(4)\nconst source = "<script>alert(5)</script>";\n```',
      ].join('\n\n'),
    );
    const parsed = new DOMParser().parseFromString(html, 'text/html');

    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/javascript:/i);
    expect(html).not.toMatch(/\sonclick=/i);
    expect(html).not.toMatch(/\sonerror=/i);
    expect(html).not.toMatch(/\sonmouseover=/i);
    expect(parsed.querySelectorAll('button')).toHaveLength(1);
    expect(parsed.querySelector('button')?.textContent).toBe('Copy');
    expect(parsed.querySelector('button')?.getAttribute('onclick')).toBeNull();
    expect(parsed.querySelector('pre code')?.textContent).toContain('<script>alert(5)</script>');
  });
});

describe('rich Markdown', () => {
  beforeEach(() => {
    diagram.initialize.mockReset();
    diagram.render
      .mockReset()
      .mockResolvedValue({ svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>' });
    const append = document.head.append.bind(document.head);
    vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
      for (const node of nodes) {
        if (node instanceof HTMLLinkElement)
          queueMicrotask(() => node.dispatchEvent(new Event('load')));
        else append(node);
      }
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('keeps currency, escaped dollars and code literal without loading rich libraries', async () => {
    const html = await renderRichMarkdown(
      'Costs $10 and $20. Escaped \\$x\\$. ` $x$ `\n\n```text\n$$x$$\n```',
    );
    expect(html).toContain('$10 and $20');
    expect(html).not.toContain('katex');
    expect(diagram.initialize).not.toHaveBeenCalled();
    expect(diagram.render).not.toHaveBeenCalled();
  });

  it('renders inline and block math with strict KaTeX trust settings', async () => {
    const katex = await import('katex');
    vi.mocked(katex.renderToString).mockClear();
    const html = await renderRichMarkdown('Inline $x^2$ and $2+2$.\n\n$$\\frac{a}{b}$$\n');
    expect(html).toContain('katex');
    expect(html).toContain('application/x-tex');
    expect(katex.renderToString).toHaveBeenCalledTimes(3);
    expect(katex.renderToString).toHaveBeenCalledWith(
      'x^2',
      expect.objectContaining({
        trust: false,
        throwOnError: false,
        strict: 'warn',
        displayMode: false,
      }),
    );
    expect(katex.renderToString).toHaveBeenCalledWith(
      '\\frac{a}{b}',
      expect.objectContaining({ trust: false, displayMode: true }),
    );
  });

  it('blocks untrusted math links and raw HTML and preserves invalid expression source', async () => {
    const html = await renderRichMarkdown(
      '$\\href{javascript:alert(1)}{click}$\n\n$\\unknowncommand{x}$\n\n<img src=x onerror="alert(1)"><script>alert(1)</script>',
    );
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('<script');
    expect(html).toContain('katex');
    expect(html).toContain('unknowncommand');
  });

  it('falls back to readable expressions when the lazy renderer fails', async () => {
    const katex = await import('katex');
    vi.mocked(katex.renderToString).mockImplementationOnce(() => {
      throw new Error('failed');
    });
    const html = await renderRichMarkdown('Math $x+y$');
    expect(html).toContain('$x+y$');
    expect(html).toContain('markdown-render-error');
  });

  it('renders only Mermaid fences with strict security and current theme, sanitizing SVG', async () => {
    diagram.render.mockResolvedValue({
      svg: '<svg viewBox="0 0 10 10" onload="evil()"><script>evil()</script><foreignObject><div>bad</div></foreignObject><image href="https://evil.test/a"/><rect width="10"/></svg>',
    });
    const html = await renderRichMarkdown('```mermaid\ngraph TD\nA-->B\n```', 'dark');
    expect(diagram.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        securityLevel: 'strict',
        theme: 'dark',
        startOnLoad: false,
      }),
    );
    expect(diagram.render).toHaveBeenCalledWith(
      expect.any(String),
      'graph TD\nA-->B',
      expect.any(HTMLElement),
    );
    expect(html).toContain('mermaid-diagram');
    expect(html).toContain('<svg');
    expect(html).not.toMatch(/<script|onload|foreignObject|<image/iu);
    expect(document.body.querySelector('[id^="workdesk-mermaid-"]')).toBeNull();
  });

  it('keeps source and a clean error for diagram syntax failures and rejects security directives', async () => {
    diagram.render.mockRejectedValue(new Error('<img onerror=evil>'));
    const html = await renderRichMarkdown('```mermaid\ngraph ???\n```');
    expect(html).toContain('Original source is shown below');
    expect(html).toContain('graph ???');
    expect(html).not.toContain('onerror');
    diagram.render.mockClear();
    const directive = await renderRichMarkdown(
      '```mermaid\n%%{init: {securityLevel: "loose"}}%%\ngraph TD\nA-->B\n```',
    );
    expect(diagram.render).not.toHaveBeenCalled();
    expect(directive).toContain('Original source');
  });

  it('does not interpret escaped Mermaid examples or arbitrary raw HTML as fences', async () => {
    await renderRichMarkdown(
      '` ```mermaid `\n\n<pre><code class="language-mermaid">graph TD</code></pre>',
    );
    expect(diagram.render).not.toHaveBeenCalled();
  });

  it('serializes global Mermaid initialization across concurrent light and dark renders', async () => {
    await Promise.all([
      renderRichMarkdown('```mermaid\ngraph TD\nA-->B\n```', 'light'),
      renderRichMarkdown('```mermaid\ngraph TD\nC-->D\n```', 'dark'),
    ]);
    expect(diagram.initialize.mock.calls.map((call) => call[0].theme)).toEqual(['default', 'dark']);
  });

  it('retains generated MathML/SVG while removing external SVG resources and unsafe styles', () => {
    const html = sanitizeRichHtml(
      '<math><mi>x</mi></math><svg><style>@import "https://evil.test/x";</style><a href="https://evil.test/"><text>x</text></a><path style="fill:url(https://evil.test/x)"/></svg>',
    );
    expect(html).toContain('<math');
    expect(html).toContain('<svg');
    expect(html).not.toContain('https://evil.test');
  });
});
