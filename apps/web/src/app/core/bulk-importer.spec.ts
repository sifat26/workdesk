import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyImportDuplicateStrategy,
  DEFAULT_IMPORT_CLEANUP_OPTIONS,
  convertDocxToMarkdown,
  docxHtmlToMarkdown,
  importFileSizeLimit,
  MAX_ARCHIVE_BYTES,
  MAX_ARCHIVE_FILES,
  MAX_DOCX_ENTRIES,
  MAX_DOCX_FILE_BYTES,
  MAX_DOCX_INFLATED_BYTES,
  MAX_IMPORT_FILE_BYTES,
  normalizeImportPath,
  parseObsidianFrontmatter,
  prepareBulkImport,
  preprocessImportFiles,
  shouldIgnoreImportPath,
  stripNotionIdsFromName,
  stripNotionUuid,
  titleFromFilename,
  unpackZipImport,
  validateDocxArchive,
  type ExistingImportNote,
  type RawImportFile,
} from './bulk-importer';

function makeFile(path: string, content: string | Uint8Array = 'content'): RawImportFile {
  return { path, bytes: typeof content === 'string' ? strToU8(content) : content };
}

describe('bulk importer path helpers', () => {
  it('normalizes safe paths and rejects traversal or control characters', () => {
    expect(normalizeImportPath('./Folder//Sub\\Note.md')).toBe('Folder/Sub/Note.md');
    expect(normalizeImportPath('\\Folder\\./Note.md')).toBe('Folder/Note.md');
    expect(normalizeImportPath('a/./b/c.md')).toBe('a/b/c.md');
    expect(normalizeImportPath('../secret.md')).toBeNull();
    expect(normalizeImportPath('a/../../secret.md')).toBeNull();
    expect(normalizeImportPath('bad\u0000name.md')).toBeNull();
    expect(normalizeImportPath('bad\nname.md')).toBeNull();
    expect(normalizeImportPath('')).toBeNull();
    expect(normalizeImportPath('  ')).toBeNull();
  });

  it('filters junk paths case-insensitively by segment', () => {
    expect(shouldIgnoreImportPath('Project/.git/config')).toBe(true);
    expect(shouldIgnoreImportPath('Project/node_modules/pkg/index.js')).toBe(true);
    expect(shouldIgnoreImportPath('.obsidian/plugins/note.md')).toBe(true);
    expect(shouldIgnoreImportPath('Export/__MACOSX/._note.md')).toBe(true);
    expect(shouldIgnoreImportPath('Notes/.DS_Store')).toBe(true);
    expect(shouldIgnoreImportPath('Notes/Thumbs.DB')).toBe(true);
    expect(shouldIgnoreImportPath('Notes/.github/readme.md')).toBe(false);
  });
});

function docxFixture(
  body = '<w:p><w:r><w:t>Word body</w:t></w:r></w:p>',
  extra: Record<string, Uint8Array> = {},
): Uint8Array {
  return zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="doc" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    'word/document.xml': strToU8(
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:v="urn:schemas-microsoft-com:vml"><w:body>${body}</w:body></w:document>`,
    ),
    ...extra,
  });
}

function alterFirstZipEntry(
  bytes: Uint8Array,
  change: (view: DataView, central: number, local: number) => void,
): Uint8Array {
  const result = bytes.slice();
  const view = new DataView(result.buffer);
  const central = view.getUint32(result.length - 22 + 16, true);
  change(view, central, view.getUint32(central + 42, true));
  return result;
}

describe('DOCX bounded preprocessing', () => {
  afterEach(() => vi.restoreAllMocks());

  it('never decodes DOCX binary through the synchronous API and preserves text compatibility', () => {
    const preview = prepareBulkImport([
      makeFile('Word.docx', docxFixture()),
      makeFile('Note.md', '# Plain'),
    ]);
    expect(preview.candidates.map((file) => file.markdown)).toEqual(['# Plain']);
    expect(preview.skipped).toEqual([{ path: 'Word.docx', reason: 'docx-requires-conversion' }]);
    expect(importFileSizeLimit('word.DOCX')).toBe(MAX_DOCX_FILE_BYTES);
    expect(importFileSizeLimit('code.ts')).toBe(MAX_IMPORT_FILE_BYTES);
    expect(importFileSizeLimit('archive.zip')).toBe(MAX_ARCHIVE_BYTES);
  });

  it('converts real Word heading, emphasis, link, table and code locally into a .md candidate', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Network forbidden'));
    const bytes = docxFixture(
      [
        '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Heading</w:t></w:r></w:p>',
        '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r><w:hyperlink r:id="link"><w:r><w:t>Reference</w:t></w:r></w:hyperlink></w:p>',
        '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Column</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Value</w:t></w:r></w:p></w:tc></w:tr></w:tbl>',
        '<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr><w:r><w:t>const x = 1;</w:t></w:r></w:p>',
      ].join(''),
      {
        'word/_rels/document.xml.rels': strToU8(
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="link" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.test/docs" TargetMode="External"/></Relationships>',
        ),
        'word/styles.xml': strToU8(
          '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/></w:style></w:styles>',
        ),
      },
    );
    const result = await preprocessImportFiles([makeFile('Folder/Word.DOCX', bytes)]);
    expect(result.skipped).toEqual([]);
    expect(result.warnings[0]?.reason).toContain('lossy');
    const preview = prepareBulkImport(result.files);
    const file = preview.candidates[0];
    expect(file?.path).toBe('Folder/Word.md');
    expect(file?.language).toBe('markdown');
    expect(file?.markdown).toContain('# Heading');
    expect(file?.markdown).toContain('**Bold**');
    expect(file?.markdown).toContain('[Reference](https://example.test/docs)');
    expect(file?.markdown).toContain('| Column |\n| --- |\n| Value |');
    expect(file?.markdown).toContain('```\nconst x = 1;\n```');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('drops embedded and external images without reading or fetching their content', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Network forbidden'));
    const body =
      '<w:p><w:r><w:t>Text survives</w:t><w:pict><v:shape><v:imagedata r:id="embedded"/></v:shape><v:shape><v:imagedata r:id="external"/></v:shape></w:pict></w:r></w:p>';
    const bytes = docxFixture(body, {
      'word/_rels/document.xml.rels': strToU8(
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="embedded" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image.png"/><Relationship Id="external" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="https://example.test/tracker.png" TargetMode="External"/></Relationships>',
      ),
      'word/media/image.png': strToU8('deliberately invalid image: must never be decoded'),
    });
    const markdown = await convertDocxToMarkdown(bytes);
    expect(markdown).toBe('Text survives');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('accepts a DOCX larger than the text limit inside ZIP without broadening text limits', async () => {
    const docx = zipSync({
      '[Content_Types].xml': strToU8('<Types/>'),
      'word/document.xml': strToU8(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Large package</w:t></w:r></w:p></w:body></w:document>',
      ),
      'word/media/unused.bin': [new Uint8Array(MAX_IMPORT_FILE_BYTES + 1), { level: 0 }],
    });
    expect(docx.byteLength).toBeGreaterThan(MAX_IMPORT_FILE_BYTES);
    const unpacked = unpackZipImport(
      zipSync({ 'Folder/word.docx': docx, 'big.txt': new Uint8Array(MAX_IMPORT_FILE_BYTES + 1) }),
    );
    expect(unpacked.files.map((file) => file.path)).toEqual(['Folder/word.docx']);
    expect(unpacked.skipped).toContainEqual({ path: 'big.txt', reason: 'oversized' });
    expect((await preprocessImportFiles(unpacked.files)).files[0]?.path).toBe('Folder/word.md');
  });

  it('rejects compressed size, declared entry count and declared inflated bytes before conversion', () => {
    expect(() => validateDocxArchive(new Uint8Array(MAX_DOCX_FILE_BYTES + 1))).toThrow(
      'docx-oversized',
    );
    const entries = docxFixture();
    const view = new DataView(entries.buffer);
    view.setUint16(entries.length - 12, MAX_DOCX_ENTRIES + 1, true);
    expect(() => validateDocxArchive(entries)).toThrow('docx-entry-limit');
    const inflated = alterFirstZipEntry(docxFixture(), (entry, central) =>
      entry.setUint32(central + 24, MAX_DOCX_INFLATED_BYTES + 1, true),
    );
    expect(() => validateDocxArchive(inflated)).toThrow('docx-inflated-size-limit');
    expect(MAX_ARCHIVE_FILES).toBe(2000);
    expect(MAX_ARCHIVE_BYTES).toBe(50 * 1024 * 1024);
  });

  it('rejects a lying DEFLATE size, encrypted archives and inconsistent local metadata', () => {
    const lying = alterFirstZipEntry(docxFixture(), (view, central, local) => {
      view.setUint32(central + 24, 1, true);
      view.setUint32(local + 22, 1, true);
    });
    expect(() => validateDocxArchive(lying)).toThrow('docx-inflated-size-limit');
    const encrypted = alterFirstZipEntry(docxFixture(), (view, central) =>
      view.setUint16(central + 8, 1, true),
    );
    expect(() => validateDocxArchive(encrypted)).toThrow('invalid-docx');
    const mismatch = alterFirstZipEntry(docxFixture(), (view, _central, local) =>
      view.setUint32(local + 22, 1, true),
    );
    expect(() => validateDocxArchive(mismatch)).toThrow('invalid-docx');
  });

  it('rejects corrupt or non-Word archives and continues mixed batches with sanitized failures', async () => {
    const result = await preprocessImportFiles([
      makeFile('corrupt.docx', 'not zip'),
      makeFile('not-word.docx', zipSync({ 'text.txt': strToU8('hi') })),
      makeFile(
        'broken-xml.docx',
        zipSync({
          '[Content_Types].xml': strToU8('<broken'),
          'word/document.xml': strToU8('<broken'),
        }),
      ),
      makeFile('good.docx', docxFixture()),
      makeFile('plain.txt', 'unchanged'),
    ]);
    expect(result.files.map((file) => file.path)).toEqual(['good.md', 'plain.txt']);
    expect(result.skipped.map((file) => file.reason)).toEqual([
      'invalid-docx',
      'invalid-docx',
      'docx-conversion-failed',
    ]);
    expect(result.skipped.map((file) => file.reason).join(' ')).not.toContain('broken');
  });

  it('supports cancellation without publishing a partial converted batch', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      preprocessImportFiles([makeFile('word.docx', docxFixture())], { signal: controller.signal }),
    ).rejects.toThrow();
  });

  it('discards conversion when cancellation arrives during the lazy browser import', async () => {
    const controller = new AbortController();
    const pending = preprocessImportFiles([makeFile('word.docx', docxFixture())], {
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toThrow();
  });
});

describe('DOCX sanitized HTML to Markdown', () => {
  it('preserves headings, nested ordered/bullet lists, safe links, tables and code', () => {
    const markdown = docxHtmlToMarkdown(
      '<h2>Heading</h2><ol start="3"><li>First<ul><li>Nested</li></ul></li><li>Second</li></ol><p><a href="https://example.test/a(b)">Link</a> <a href="mailto:a@example.test">Mail</a></p><table><tr><th>A</th><th>B</th></tr><tr><td>a|b</td><td><code>x|y</code></td></tr></table><pre><code>&lt;script&gt;`code`&lt;/script&gt;</code></pre>',
    );
    expect(markdown).toContain('## Heading');
    expect(markdown).toContain('3. First');
    expect(markdown).toContain('   - Nested');
    expect(markdown).toContain('4. Second');
    expect(markdown).toContain('[Link](https://example.test/a%28b%29)');
    expect(markdown).toContain('[Mail](mailto:a@example.test)');
    expect(markdown).toContain('| a\\|b | <code>x&#124;y</code> |');
    expect(markdown).toContain('```\n<script>`code`</script>\n```');
  });

  it('drops active content, resource URLs and event/style attributes before Markdown conversion', () => {
    const markdown = docxHtmlToMarkdown(
      '<script>badscript()</script><style>badstyle{}</style><img src="https://example.test/tracker"><iframe src="https://example.test/frame">badframe</iframe><svg onload="badsvg()"><text>badsvg</text></svg><p onclick="badevent()" style="background:url(https://example.test/css)"><a href="javascript:alert(1)">Bad link</a><a href="data:text/html,bad">Data link</a><a href="file:///private">File link</a> &lt;img src=x onerror=badliteral()&gt; ![remote](https://example.test/img)</p>',
    );
    expect(markdown).not.toMatch(
      /badscript|badstyle|badframe|badsvg|badevent|tracker|javascript:|data:text|file:\/\/|background/,
    );
    expect(markdown).toContain('Bad linkData linkFile link');
    expect(markdown).toContain('&lt;img');
    expect(markdown).toContain('\\!\\[remote\\]');
  });

  it('caps UTF-8 Markdown output and conversion DOM complexity', () => {
    expect(() => docxHtmlToMarkdown(`<p>${'a'.repeat(MAX_IMPORT_FILE_BYTES)}</p>`)).not.toThrow();
    expect(() => docxHtmlToMarkdown(`<p>${'a'.repeat(MAX_IMPORT_FILE_BYTES + 1)}</p>`)).toThrow(
      'docx-output-limit',
    );
    expect(() =>
      docxHtmlToMarkdown(`<p>${'界'.repeat(Math.ceil(MAX_IMPORT_FILE_BYTES / 3))}</p>`),
    ).toThrow('docx-output-limit');
    expect(() => docxHtmlToMarkdown('<span>'.repeat(110) + 'deep' + '</span>'.repeat(110))).toThrow(
      'docx-output-limit',
    );
    expect(() => docxHtmlToMarkdown('<p>x</p>'.repeat(16000))).toThrow('docx-output-limit');
  });
});

describe('Notion cleanup', () => {
  it('strips 32-char hex and hyphenated UUIDs while preserving extensions', () => {
    expect(stripNotionIdsFromName('Roadmap 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3.md')).toBe(
      'Roadmap.md',
    );
    expect(stripNotionIdsFromName('Plan 123e4567-e89b-12d3-a456-426614174000.md')).toBe('Plan.md');
    expect(stripNotionIdsFromName('Plain.md')).toBe('Plain.md');
    expect(stripNotionUuid('Folder 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3')).toBe('Folder');
  });

  it('cleans Notion paths in prepared candidates and keeps ancestors in folders', () => {
    const preview = prepareBulkImport(
      [
        makeFile(
          'Projects 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3/2026 123e4567-e89b-12d3-a456-426614174000/Roadmap 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3.md',
          '# Roadmap',
        ),
      ],
      DEFAULT_IMPORT_CLEANUP_OPTIONS,
    );
    expect(preview.candidates).toHaveLength(1);
    const candidate = preview.candidates[0];
    expect(candidate?.path).toBe('Projects/2026/Roadmap.md');
    expect(candidate?.folder).toBe('Projects/2026');
    expect(candidate?.filename).toBe('Roadmap.md');
    expect(candidate?.title).toBe('Roadmap');
    expect(preview.folders).toEqual(['Projects', 'Projects/2026']);
    expect(preview.totalBytes).toBe(candidate?.byteLength);

    const uncleaned = prepareBulkImport(
      [
        makeFile(
          'Folder 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3/Roadmap 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3.md',
          '---\ntitle: Ignored\ntags: [one]\n---\nBody',
        ),
      ],
      {
        ...DEFAULT_IMPORT_CLEANUP_OPTIONS,
        stripNotionIds: false,
        parseObsidianFrontmatter: false,
      },
    );
    expect(uncleaned.candidates[0]?.folder).toBe('Folder 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3');
    expect(uncleaned.candidates[0]?.filename).toBe('Roadmap 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3.md');
    expect(uncleaned.candidates[0]?.markdown).toContain('title: Ignored');
    expect(uncleaned.candidates[0]?.tags).toEqual([]);
  });
});

describe('Obsidian frontmatter parsing', () => {
  it('parses title, inline tags, strips frontmatter and preserves wikilinks', () => {
    const note = [
      '---',
      "title: 'My Roadmap'",
      'tags: [work, "#2026"]',
      '---',
      '',
      '',
      '# Heading',
      'See [[Other Note]] and [[Another|alias]].',
    ].join('\n');
    const parsed = parseObsidianFrontmatter(note, 'Fallback');
    expect(parsed.title).toBe('My Roadmap');
    expect(parsed.tags).toEqual(['work', '2026']);
    expect(parsed.markdown).toBe('# Heading\nSee [[Other Note]] and [[Another|alias]].');
  });

  it('supports comma-separated tags and YAML list tags', () => {
    const comma = parseObsidianFrontmatter(
      '---\ntitle: "Quoted Title"\ntags: alpha, #Beta\n---\nBody',
      'Fallback',
    );
    expect(comma.title).toBe('Quoted Title');
    expect(comma.tags).toEqual(['alpha', 'beta']);
    expect(comma.markdown).toBe('Body');

    const list = parseObsidianFrontmatter(
      '---\ntags:\n  - one\n  - "#two"\n---\n\nBody line',
      'Fallback',
    );
    expect(list.title).toBe('Fallback');
    expect(list.tags).toEqual(['one', 'two']);
    expect(list.markdown).toBe('Body line');
  });

  it('leaves malformed or unclosed frontmatter untouched with fallback title', () => {
    const unclosed = '---\ntitle: Missing\n\ntags: [one]\nBody stays';
    const parsed = parseObsidianFrontmatter(unclosed, 'Fallback');
    expect(parsed.title).toBe('Fallback');
    expect(parsed.tags).toEqual([]);
    expect(parsed.markdown).toBe(unclosed);

    const plain = parseObsidianFrontmatter('Just body', 'Fallback');
    expect(plain).toEqual({ title: 'Fallback', tags: [], markdown: 'Just body' });
  });

  it('only parses frontmatter for markdown candidates', () => {
    const preview = prepareBulkImport(
      [
        makeFile('Guide.md', '---\ntitle: Guide Title\ntags: [guide]\n---\n[[Link]] stays'),
        makeFile('plain.txt', '---\ntitle: Not Parsed\ntags: [nope]\n---\nText'),
      ],
      DEFAULT_IMPORT_CLEANUP_OPTIONS,
    );
    const markdown = preview.candidates.find((candidate) => candidate.path === 'Guide.md');
    expect(markdown?.title).toBe('Guide Title');
    expect(markdown?.tags).toEqual(['guide']);
    expect(markdown?.markdown).toBe('[[Link]] stays');
    expect(markdown?.language).toBe('markdown');
    const plain = preview.candidates.find((candidate) => candidate.path === 'plain.txt');
    expect(plain?.title).toBe('plain');
    expect(plain?.tags).toEqual([]);
    expect(plain?.markdown).toContain('title: Not Parsed');
    expect(titleFromFilename('Roadmap.md')).toBe('Roadmap');
  });
});

describe('bulk import preparation safety and skips', () => {
  it('skips junk, unsupported, oversized, empty and unsafe files without aborting the batch', () => {
    const oversized = new Uint8Array(MAX_IMPORT_FILE_BYTES + 1);
    const preview = prepareBulkImport(
      [
        makeFile('Projects/2026/Valid.md', '# Valid'),
        makeFile('.git/config', '[core]'),
        makeFile('Notes/.DS_Store', 'junk'),
        makeFile('Assets/logo.png', new Uint8Array([1, 2, 3])),
        makeFile('Projects/oversized.md', oversized),
        makeFile('Projects/empty.md', new Uint8Array(0)),
        makeFile('../escape.md', 'bad'),
      ],
      DEFAULT_IMPORT_CLEANUP_OPTIONS,
    );
    expect(preview.totalDetected).toBe(7);
    expect(preview.candidates).toHaveLength(1);
    expect(preview.candidates[0]?.path).toBe('Projects/2026/Valid.md');
    expect(preview.candidates[0]?.language).toBe('markdown');
    expect(preview.folders).toEqual(['Projects', 'Projects/2026']);
    expect(preview.skipped.map((entry) => entry.reason)).toEqual([
      'junk',
      'junk',
      'unsupported',
      'oversized',
      'empty',
      'unsafe-path',
    ]);
    expect(preview.totalBytes).toBe(preview.candidates[0]?.byteLength);
    expect(preview.duplicateCount).toBe(0);
  });

  it('decodes UTF-8 with replacement characters', () => {
    const preview = prepareBulkImport(
      [makeFile('broken.txt', new Uint8Array([0x68, 0x69, 0xff]))],
      DEFAULT_IMPORT_CLEANUP_OPTIONS,
    );
    expect(preview.candidates[0]?.markdown).toBe('hi\uFFFD');
  });
});

describe('zip unpacking', () => {
  it('unpacks archives, nested zips with prefix, UTF-8 names and invalid nested zip skips', () => {
    const innerZip = zipSync({
      'Docs/Inner 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3.md': strToU8('---\ntitle: Inner\n---\n[[Link]]'),
    });
    const outerZip = zipSync({
      'Export/Readme.md': strToU8('hello'),
      'Export/Nested.zip': innerZip,
      'Export/broken.zip': strToU8('not a zip'),
      'Export/Café.md': strToU8('coffee'),
    });
    const unpacked = unpackZipImport(outerZip, 'Import');
    expect(unpacked.files.map((file) => file.path).sort()).toEqual([
      'Import/Export/Café.md',
      'Import/Export/Docs/Inner 9f3c2a1b4d8e4a12b6c7d8e9f0a1b2c3.md',
      'Import/Export/Readme.md',
    ]);
    expect(unpacked.skipped).toEqual([{ path: 'Import/Export/broken.zip', reason: 'invalid-zip' }]);

    const preview = prepareBulkImport(unpacked.files, DEFAULT_IMPORT_CLEANUP_OPTIONS);
    const inner = preview.candidates.find((candidate) => candidate.title === 'Inner');
    expect(inner?.folder).toBe('Import/Export/Docs');
    expect(inner?.filename).toBe('Inner.md');
    expect(inner?.tags).toEqual([]);
    expect(inner?.markdown).toBe('[[Link]]');
  });

  it('records directory and unsafe entries and never throws for a corrupt root zip', () => {
    const archive = zipSync({
      'Folder/': new Uint8Array(0),
      'Folder/Note.md': strToU8('ok'),
    });
    const unpacked = unpackZipImport(archive);
    expect(unpacked.files.map((file) => file.path)).toEqual(['Folder/Note.md']);
    expect(unpacked.skipped).toContainEqual({ path: 'Folder', reason: 'directory' });

    const corrupt = unpackZipImport(strToU8('definitely not a zip'));
    expect(corrupt.files).toEqual([]);
    expect(corrupt.skipped).toEqual([{ path: 'archive.zip', reason: 'invalid-zip' }]);
  });

  it('enforces the nested zip depth limit', () => {
    let nested = zipSync({ 'deep.md': strToU8('deep') });
    for (let level = 1; level <= 4; level += 1) {
      nested = zipSync({ [`level${level}.zip`]: nested });
    }
    const unpacked = unpackZipImport(nested);
    expect(unpacked.files).toEqual([]);
    expect(unpacked.skipped).toHaveLength(1);
    expect(unpacked.skipped[0]?.reason).toBe('zip-depth-limit');
    expect(unpacked.skipped[0]?.path.endsWith('level1.zip')).toBe(true);
  });
});

describe('duplicate strategies', () => {
  const existing: ExistingImportNote[] = [
    { id: 'e-alpha', folder: 'Notes', filename: 'Alpha.md', title: 'Alpha' },
    { id: 'e-alpha-2', folder: 'Notes', filename: 'Alpha (2).md', title: 'Alpha 2' },
    { id: 'e-beta', folder: 'Docs', title: 'Beta' },
  ];

  function makePreview() {
    return prepareBulkImport(
      [
        makeFile('Notes/Alpha.md', 'alpha'),
        makeFile('Notes/Gamma.md', 'gamma-1'),
        makeFile('Notes/Gamma.md', 'gamma-2'),
        makeFile('Docs/Beta.md', 'beta'),
        makeFile('Notes/Config.json', '{"one":1}'),
        makeFile('Notes/Config.json', '{"two":2}'),
      ],
      DEFAULT_IMPORT_CLEANUP_OPTIONS,
      existing,
    );
  }

  it('detects existing and batch duplicates in the preview', () => {
    const preview = makePreview();
    expect(preview.duplicateCount).toBe(4);
    expect(preview.folders).toEqual(['Docs', 'Notes']);
    expect(preview.candidates.map((candidate) => candidate.existingId)).toEqual([
      'e-alpha',
      null,
      null,
      'e-beta',
      null,
      null,
    ]);
  });

  it('skip excludes existing conflicts and batch duplicates', () => {
    const plan = applyImportDuplicateStrategy(makePreview(), 'skip');
    expect(plan.files.map((file) => `${file.path}:${file.action}`)).toEqual([
      'Notes/Gamma.md:create',
      'Notes/Config.json:create',
    ]);
    expect(plan.created).toBe(2);
    expect(plan.overwritten).toBe(0);
    expect(plan.skipped.filter((entry) => entry.reason === 'duplicate')).toHaveLength(4);
    expect(plan.skipped.map((entry) => entry.path)).toEqual([
      'Notes/Alpha.md',
      'Notes/Gamma.md',
      'Docs/Beta.md',
      'Notes/Config.json',
    ]);
  });

  it('keep-both suffixes filenames before the extension and avoids existing or batch names', () => {
    const plan = applyImportDuplicateStrategy(makePreview(), 'keep-both');
    expect(plan.files.map((file) => `${file.path}:${file.action}`)).toEqual([
      'Notes/Alpha (3).md:keep-both',
      'Notes/Gamma.md:create',
      'Notes/Gamma (2).md:keep-both',
      'Docs/Beta (2).md:keep-both',
      'Notes/Config.json:create',
      'Notes/Config (2).json:keep-both',
    ]);
    expect(plan.files[0]?.existingId).toBeUndefined();
    expect(plan.created).toBe(6);
    expect(plan.overwritten).toBe(0);
    expect(plan.skipped).toEqual([]);
  });

  it('keep-both still avoids collisions with other candidates in the same batch', () => {
    const preview = prepareBulkImport(
      [makeFile('Note.md', 'one'), makeFile('Note (2).md', 'two'), makeFile('Note.md', 'three')],
      DEFAULT_IMPORT_CLEANUP_OPTIONS,
    );
    const plan = applyImportDuplicateStrategy(preview, 'keep-both');
    expect(plan.files.map((file) => `${file.filename}:${file.action}`)).toEqual([
      'Note.md:create',
      'Note (2).md:create',
      'Note (3).md:keep-both',
    ]);
    expect(plan.files[2]?.markdown).toBe('three');
  });

  it('overwrite marks existing conflicts as overwrite and still suffixes batch duplicates', () => {
    const plan = applyImportDuplicateStrategy(makePreview(), 'overwrite');
    expect(
      plan.files.map((file) => `${file.path}:${file.action}:${file.existingId ?? ''}`),
    ).toEqual([
      'Notes/Alpha.md:overwrite:e-alpha',
      'Notes/Gamma.md:create:',
      'Notes/Gamma (2).md:keep-both:',
      'Docs/Beta.md:overwrite:e-beta',
      'Notes/Config.json:create:',
      'Notes/Config (2).json:keep-both:',
    ]);
    expect(plan.overwritten).toBe(2);
    expect(plan.created).toBe(4);
    expect(plan.skipped).toEqual([]);
  });

  it('suffixes the final extension only when duplicating compound filenames', () => {
    const preview = prepareBulkImport(
      [makeFile('data.min.js', 'a'), makeFile('data.min.js', 'b')],
      DEFAULT_IMPORT_CLEANUP_OPTIONS,
    );
    const plan = applyImportDuplicateStrategy(preview, 'keep-both');
    expect(plan.files.map((file) => file.filename)).toEqual(['data.min.js', 'data.min (2).js']);
  });
});
