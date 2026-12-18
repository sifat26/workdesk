import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  applyImportDuplicateStrategy,
  DEFAULT_IMPORT_CLEANUP_OPTIONS,
  MAX_IMPORT_FILE_BYTES,
  normalizeImportPath,
  parseObsidianFrontmatter,
  prepareBulkImport,
  shouldIgnoreImportPath,
  stripNotionIdsFromName,
  stripNotionUuid,
  titleFromFilename,
  unpackZipImport,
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
