import { describe, expect, it } from 'vitest';
import { renderMarkdownPreview } from './markdown';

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
