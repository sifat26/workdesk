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
});
