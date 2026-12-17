import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  exportLinksHtml,
  exportLinksJson,
  parseLinksHtml,
  parseLinksJson,
  planLinkImport,
} from './link-bookmarks';
import type { LinkPayload } from './vault-items.service';

function link(overrides: Partial<LinkPayload> = {}): LinkPayload {
  return {
    title: 'Example',
    url: 'https://example.com/page',
    description: 'Useful page',
    tags: ['docs', 'reading'],
    favorite: false,
    updatedAt: '2026-12-17T00:00:00Z',
    ...overrides,
  };
}

describe('link bookmarks import/export', () => {
  it('escapes HTML in Netscape exports so malicious titles/descriptions cannot inject markup', () => {
    const malicious = link({
      title: '<script>alert(1)</script>',
      url: 'https://example.com/?a=1&b=2',
      description: '<img src=x onerror="alert(2)">',
      tags: ['x"><b>'],
    });

    const html = exportLinksHtml([malicious]);

    expect(html).toContain('<!DOCTYPE NETSCAPE-Bookmark-file-1>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('onerror="alert');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(2)&quot;&gt;');
    expect(html).toContain('HREF="https://example.com/?a=1&amp;b=2"');
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });

  it('round-trips JSON export and rejects non-http(s) URLs', () => {
    const json = exportLinksJson(
      [link(), link({ url: 'http://localhost:3000/x', title: 'Local' })],
      '2026-12-17T00:00:00Z',
    );
    const parsed = JSON.parse(json) as { version: number; exportedAt: string; links: unknown[] };
    expect(parsed.version).toBe(1);
    expect(parsed.exportedAt).toBe('2026-12-17T00:00:00Z');
    expect(parsed.links).toHaveLength(2);

    const imported = parseLinksJson(json);
    expect(imported.rejected).toBe(0);
    expect(imported.links).toHaveLength(2);
    expect(imported.links[0]).toMatchObject({
      title: 'Example',
      url: 'https://example.com/page',
      tags: ['docs', 'reading'],
    });

    const withBad = JSON.stringify({
      version: 1,
      links: [
        { title: 'Bad', url: 'javascript:alert(1)' },
        { title: 'Data', url: 'data:text/html,<script>alert(1)</script>' },
        { title: 'Good', url: 'https://example.com' },
      ],
    });
    const filtered = parseLinksJson(withBad);
    expect(filtered.rejected).toBe(2);
    expect(filtered.links).toHaveLength(1);
    expect(filtered.links[0]?.url).toBe('https://example.com/');
    expect(() => parseLinksJson('{broken')).toThrow(/not valid JSON/u);
  });

  it('parses Netscape HTML bookmarks, decodes entities and rejects unsafe anchors', () => {
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><A HREF="https://example.com/?a=1&amp;b=2" TAGS="Docs, #Reading">Example &amp; Co</A>
  <DD>Line&#39;s description
  <DT><A HREF="javascript:alert(1)">Bad link</A>
  <DT><A HREF="data:text/html,hi">Data link</A>
</DL><p>`;

    const result = parseLinksHtml(html);

    expect(result.rejected).toBe(2);
    expect(result.links).toHaveLength(1);
    expect(result.links[0]).toEqual({
      title: 'Example & Co',
      url: 'https://example.com/?a=1&b=2',
      description: "Line's description",
      tags: ['docs', 'reading'],
      favorite: false,
    });
  });

  it('deduplicates imported URLs against existing links and within the import batch', () => {
    const existing = [{ url: 'https://example.com/page' }, { url: 'https://other.example/' }];
    const incoming = [
      {
        title: 'Duplicate existing',
        url: 'https://example.com/page',
        description: '',
        tags: [],
        favorite: false,
      },
      {
        title: 'New',
        url: 'https://new.example/',
        description: 'New site',
        tags: ['New'],
        favorite: true,
      },
      {
        title: 'Duplicate in batch',
        url: 'https://new.example/',
        description: '',
        tags: [],
        favorite: false,
      },
      {
        title: 'Unsafe',
        url: 'javascript:alert(1)',
        description: '',
        tags: [],
        favorite: false,
      },
    ];

    const plan = planLinkImport(existing, incoming);

    expect(plan.duplicates).toBe(2);
    expect(plan.rejected).toBe(1);
    expect(plan.toCreate).toHaveLength(1);
    expect(plan.toCreate[0]).toMatchObject({
      title: 'New',
      url: 'https://new.example/',
      description: 'New site',
      tags: ['new'],
      favorite: true,
    });
  });
});
