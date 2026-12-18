import DOMPurify from 'dompurify';
import { Inflate, unzipSync } from 'fflate';
import {
  languageFromFilename,
  MAX_NOTE_FILENAME_LENGTH,
  normalizeNoteFilename,
  normalizeNoteFolder,
  normalizeTags,
} from './vault-items.service';

export const MAX_IMPORT_FILE_BYTES = 512 * 1024;
export const MAX_DOCX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_DOCX_INFLATED_BYTES = 20 * 1024 * 1024;
export const MAX_DOCX_ENTRIES = 2000;
const MAX_DOCX_HTML_BYTES = 2 * 1024 * 1024;
export const DOCX_IMPORT_WARNING =
  'Word import is lossy: common headings, lists, links, tables and code are preserved where possible. Images, embedded objects and complex Word formatting are omitted. Review the Markdown before saving.';
export const MAX_ARCHIVE_FILES = 2000;
export const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
export const MAX_ARCHIVE_DEPTH = 3;
export const ALLOWED_IMPORT_EXTENSIONS = [
  '.docx',
  '.md',
  '.markdown',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.less',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.json',
  '.jsonc',
  '.yaml',
  '.yml',
  '.sql',
  '.xml',
  '.py',
  '.txt',
  '.graphql',
  '.gql',
] as const;

export interface RawImportFile {
  path: string;
  bytes: Uint8Array;
}

export interface ImportCleanupOptions {
  stripNotionIds: boolean;
  parseObsidianFrontmatter: boolean;
  ignoreJunk: boolean;
}

export const DEFAULT_IMPORT_CLEANUP_OPTIONS: ImportCleanupOptions = {
  stripNotionIds: true,
  parseObsidianFrontmatter: true,
  ignoreJunk: true,
};

export type ImportConflictStrategy = 'skip' | 'keep-both' | 'overwrite';

export interface ExistingImportNote {
  id: string;
  folder?: string;
  filename?: string;
  title?: string;
}

export interface ImportSkipped {
  path: string;
  reason: string;
}

export interface PreparedImportFile {
  path: string;
  folder: string;
  filename: string;
  title: string;
  markdown: string;
  tags: string[];
  language: string;
  byteLength: number;
  existingId?: string | null;
}

export interface BulkImportPreview {
  totalDetected: number;
  folders: string[];
  candidates: PreparedImportFile[];
  skipped: ImportSkipped[];
  duplicateCount: number;
  totalBytes: number;
}

export interface ImportWriteFile extends PreparedImportFile {
  action: 'create' | 'overwrite' | 'keep-both';
  existingId?: string;
}

export interface ImportWritePlan {
  files: ImportWriteFile[];
  skipped: ImportSkipped[];
  overwritten: number;
  created: number;
}

export interface UnpackedArchive {
  files: RawImportFile[];
  skipped: ImportSkipped[];
}

export interface PreprocessedImport extends UnpackedArchive {
  warnings: ImportSkipped[];
}

export class DocxImportError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'DocxImportError';
  }
}

const JUNK_PATH_SEGMENTS = new Set([
  '.git',
  'node_modules',
  '.obsidian',
  '__macosx',
  '.ds_store',
  'thumbs.db',
]);

const NOTION_UUID_SOURCE =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const NOTION_HEX_SOURCE = '[0-9a-fA-F]{32}';
const NOTION_ID_PATTERN = new RegExp(
  `(^|[\\s_.-])(?:${NOTION_UUID_SOURCE}|${NOTION_HEX_SOURCE})(?=$|[\\s_.-])`,
  'gu',
);

const ALLOWED_EXTENSION_SET = new Set<string>(ALLOWED_IMPORT_EXTENSIONS);
const TEXT_DECODER = new TextDecoder('utf-8');
const TEXT_ENCODER = new TextEncoder();
const previewReservedKeys = new WeakMap<BulkImportPreview, ReadonlySet<string>>();

interface UnpackState {
  fileCount: number;
  totalBytes: number;
}

interface AcceptedZipEntry {
  path: string;
  isZip: boolean;
}

export function normalizeImportPath(input: string): string | null {
  if (typeof input !== 'string') return null;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    if (code < 32 || code === 127) return null;
  }
  let value = input.replace(/\\/gu, '/').replace(/\/+/gu, '/');
  while (value.startsWith('/') || value.startsWith('./')) {
    value = value.startsWith('/') ? value.slice(1) : value.slice(2);
  }
  const segments: string[] = [];
  for (const segment of value.split('/')) {
    if (segment.length === 0 || segment === '.') continue;
    if (segment === '..') return null;
    segments.push(segment);
  }
  if (segments.length === 0) return null;
  const normalized = segments.join('/');
  return normalized.trim().length === 0 ? null : normalized;
}

export function shouldIgnoreImportPath(path: string): boolean {
  const normalized = path.replace(/\\/gu, '/');
  for (const segment of normalized.split('/')) {
    if (JUNK_PATH_SEGMENTS.has(segment.trim().toLowerCase())) return true;
  }
  return false;
}

export function stripNotionUuid(value: string): string {
  const stripped = value.replace(NOTION_ID_PATTERN, '$1');
  if (stripped === value) return value.trim();
  const cleaned = stripped
    .replace(/\s+/gu, ' ')
    .replace(/\s+([_.-])/gu, '$1')
    .replace(/^[\s_.-]+|[\s_.-]+$/gu, '')
    .trim();
  return cleaned.length > 0 ? cleaned : value.trim();
}

export function stripNotionIdsFromName(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) {
    const cleaned = stripNotionUuid(name);
    return cleaned.length > 0 ? cleaned : name;
  }
  const base = name.slice(0, dot);
  const extension = name.slice(dot);
  const cleanedBase = stripNotionUuid(base);
  if (cleanedBase.length === 0) return name;
  return `${cleanedBase}${extension}`;
}

function parseYamlScalar(raw: string): string {
  const value = raw.trim();
  if (value.length >= 2) {
    const first = value.charAt(0);
    const last = value.charAt(value.length - 1);
    if (first === '"' && last === '"') {
      return value.slice(1, -1).replace(/\\(["\\/bfnrt])/gu, (match: string) => {
        const escaped = match.charAt(1);
        switch (escaped) {
          case 'n':
            return '\n';
          case 'r':
            return '\r';
          case 't':
            return '\t';
          case 'b':
            return '\b';
          case 'f':
            return '\f';
          default:
            return escaped;
        }
      });
    }
    if (first === "'" && last === "'") {
      return value.slice(1, -1).replace(/''/gu, "'");
    }
  }
  return value;
}

function splitYamlCommaList(value: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let index = 0; index < value.length; index += 1) {
    const character = value.charAt(index);
    if (quote !== null) {
      current += character;
      if (quote === '"' && character === '\\' && index + 1 < value.length) {
        current += value.charAt(index + 1);
        index += 1;
      } else if (character === quote) {
        if (quote === "'" && value.charAt(index + 1) === "'") {
          current += value.charAt(index + 1);
          index += 1;
        } else {
          quote = null;
        }
      }
    } else if (character === '"' || character === "'") {
      quote = character;
      current += character;
    } else if (character === ',') {
      parts.push(current);
      current = '';
    } else {
      current += character;
    }
  }
  parts.push(current);
  return parts.map((part) => parseYamlScalar(part).trim()).filter((part) => part.length > 0);
}

function parseYamlTagsValue(raw: string): string[] {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    return inner.length === 0 ? [] : splitYamlCommaList(inner);
  }
  const scalar = parseYamlScalar(trimmed);
  return scalar.length === 0 ? [] : splitYamlCommaList(scalar);
}

export function parseObsidianFrontmatter(
  markdown: string,
  fallbackTitle: string,
): { title: string; tags: string[]; markdown: string } {
  const fallback = { title: fallbackTitle, tags: [] as string[], markdown };
  if (!markdown.startsWith('---')) return fallback;
  const firstLineEnd = markdown.indexOf('\n');
  if (firstLineEnd === -1) return fallback;
  const firstLine = markdown.slice(0, firstLineEnd).replace(/\r$/u, '');
  if (!/^---[ \t]*$/u.test(firstLine)) return fallback;

  const lines: string[] = [];
  let cursor = firstLineEnd + 1;
  let bodyStart = -1;
  while (cursor <= markdown.length) {
    const lineEnd = markdown.indexOf('\n', cursor);
    const isLast = lineEnd === -1;
    const rawLine = isLast ? markdown.slice(cursor) : markdown.slice(cursor, lineEnd);
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (/^(?:---|\.\.\.)[ \t]*$/u.test(line)) {
      bodyStart = isLast ? markdown.length : lineEnd + 1;
      break;
    }
    lines.push(line);
    if (isLast) break;
    cursor = lineEnd + 1;
  }
  if (bodyStart === -1) return fallback;

  let parsedTitle: string | null = null;
  const rawTags: string[] = [];
  let inTagsList = false;
  for (const line of lines) {
    const trimmedLine = line.trim();
    if (trimmedLine.length === 0 || trimmedLine.startsWith('#')) continue;
    const listMatch = /^\s*-\s*(.*)$/u.exec(line);
    if (listMatch !== null && inTagsList) {
      const scalar = parseYamlScalar(listMatch[1] ?? '');
      if (scalar.length > 0) rawTags.push(scalar);
      continue;
    }
    const keyMatch = /^([A-Za-z0-9_-]+)[ \t]*:[ \t]*(.*)$/u.exec(line);
    if (keyMatch !== null) {
      const key = (keyMatch[1] ?? '').toLowerCase();
      const rawValue = (keyMatch[2] ?? '').trim();
      inTagsList = false;
      if (key === 'title') {
        if (rawValue.length > 0) {
          const scalar = parseYamlScalar(rawValue);
          if (scalar.length > 0) parsedTitle = scalar;
        }
      } else if (key === 'tags') {
        if (rawValue.length > 0) {
          rawTags.push(...parseYamlTagsValue(rawValue));
        } else {
          inTagsList = true;
        }
      }
      continue;
    }
    if (listMatch === null) inTagsList = false;
  }

  let body = markdown.slice(bodyStart);
  body = body.replace(/^(?:[ \t]*\r?\n)+/u, '');
  if (/^[ \t]*$/u.test(body)) body = '';
  const title =
    parsedTitle !== null && parsedTitle.trim().length > 0 ? parsedTitle.trim() : fallbackTitle;
  return { title, tags: normalizeTags(rawTags), markdown: body };
}

export function titleFromFilename(filename: string): string {
  const base = filename.replace(/\\/gu, '/').split('/').pop() ?? '';
  const trimmed = base.trim();
  if (trimmed.length === 0) return 'Untitled';
  const dot = trimmed.lastIndexOf('.');
  const withoutExtension = dot > 0 && dot < trimmed.length - 1 ? trimmed.slice(0, dot) : trimmed;
  const title = withoutExtension.trim();
  return title.length > 0 ? title : 'Untitled';
}

function joinImportPath(prefix: string, path: string): string {
  if (prefix.length === 0) return path;
  if (path.length === 0) return prefix;
  return `${prefix}/${path}`;
}

function normalizeZipPrefix(prefix: string): string {
  if (prefix.length === 0) return '';
  return normalizeImportPath(prefix) ?? '';
}

function describeZipEntryPath(prefix: string, rawName: string): string {
  const cleaned = rawName.replace(/\\/gu, '/').replace(/\/+$/u, '');
  return joinImportPath(prefix, cleaned);
}

function isZipDirectoryEntry(name: string, attrs: number): boolean {
  if (name.endsWith('/') || name.endsWith('\\')) return true;
  const unixMode = (attrs >>> 16) & 0o170000;
  const dosDirectory = attrs & 0x10;
  return unixMode === 0o040000 || dosDirectory !== 0;
}

export function importFileSizeLimit(path: string): number {
  const extension = importExtension(path);
  return extension === '.docx'
    ? MAX_DOCX_FILE_BYTES
    : extension === '.zip'
      ? MAX_ARCHIVE_BYTES
      : MAX_IMPORT_FILE_BYTES;
}

// Validate the entire central directory without inflating any entries. ZIP64,
// encrypted and ambiguous archives fail closed before reaching Mammoth/JSZip.
export function validateDocxArchive(bytes: Uint8Array): void {
  if (bytes.byteLength > MAX_DOCX_FILE_BYTES) throw new DocxImportError('docx-oversized');
  const invalid = (): never => {
    throw new DocxImportError('invalid-docx');
  };
  if (bytes.byteLength < 22) invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.byteLength - 22;
  const earliest = Math.max(0, end - 65535);
  while (end >= earliest) {
    if (
      view.getUint32(end, true) === 0x06054b50 &&
      end + 22 + view.getUint16(end + 20, true) === bytes.byteLength
    )
      break;
    end -= 1;
  }
  if (end < earliest) invalid();
  const count = view.getUint16(end + 10, true);
  if (count > MAX_DOCX_ENTRIES) throw new DocxImportError('docx-entry-limit');
  if (
    view.getUint16(end + 4, true) !== 0 ||
    view.getUint16(end + 6, true) !== 0 ||
    view.getUint16(end + 8, true) !== count ||
    count === 0
  )
    invalid();
  const centralSize = view.getUint32(end + 12, true);
  const centralStart = view.getUint32(end + 16, true);
  if (centralStart + centralSize !== end) invalid();
  let cursor = centralStart;
  let inflated = 0;
  const names = new Set<string>();
  const ranges: {
    start: number;
    dataStart: number;
    end: number;
    compression: number;
    originalSize: number;
  }[] = [];
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) invalid();
    const flags = view.getUint16(cursor + 8, true);
    const compression = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const originalSize = view.getUint32(cursor + 24, true);
    const nameSize = view.getUint16(cursor + 28, true);
    const extraSize = view.getUint16(cursor + 30, true);
    const commentSize = view.getUint16(cursor + 32, true);
    const local = view.getUint32(cursor + 42, true);
    const next = cursor + 46 + nameSize + extraSize + commentSize;
    if (
      next > end ||
      nameSize === 0 ||
      (flags & ~0x080e) !== 0 ||
      (compression !== 0 && compression !== 8) ||
      view.getUint16(cursor + 34, true) !== 0 ||
      compressedSize === 0xffffffff ||
      originalSize === 0xffffffff
    )
      invalid();
    inflated += originalSize;
    if (inflated > MAX_DOCX_INFLATED_BYTES) throw new DocxImportError('docx-inflated-size-limit');
    const encodedName = bytes.subarray(cursor + 46, cursor + 46 + nameSize);
    const name = TEXT_DECODER.decode(encodedName);
    if (normalizeImportPath(name) !== name.replace(/\/$/u, '') || names.has(name)) invalid();
    names.add(name);
    if (
      local + 30 > centralStart ||
      view.getUint32(local, true) !== 0x04034b50 ||
      view.getUint16(local + 6, true) !== flags ||
      view.getUint16(local + 8, true) !== compression ||
      view.getUint16(local + 26, true) !== nameSize
    )
      invalid();
    const dataStart = local + 30 + nameSize + view.getUint16(local + 28, true);
    if (dataStart + compressedSize > centralStart) invalid();
    for (let offset = 0; offset < nameSize; offset += 1) {
      if (bytes[local + 30 + offset] !== encodedName[offset]) invalid();
    }
    if (
      (flags & 8) === 0 &&
      (view.getUint32(local + 18, true) !== compressedSize ||
        view.getUint32(local + 22, true) !== originalSize ||
        view.getUint32(local + 14, true) !== view.getUint32(cursor + 16, true))
    )
      invalid();
    if (compression === 0 && compressedSize !== originalSize) invalid();
    // ZIP64 sizes may also be hidden in extra fields even without sentinels.
    for (const [start, length] of [
      [cursor + 46 + nameSize, extraSize],
      [local + 30 + nameSize, view.getUint16(local + 28, true)],
    ] as const) {
      let extra = start;
      while (extra < start + length) {
        if (extra + 4 > start + length || view.getUint16(extra, true) === 1) invalid();
        extra += 4 + view.getUint16(extra + 2, true);
        if (extra > start + length) invalid();
      }
    }
    ranges.push({
      start: local,
      dataStart,
      end: dataStart + compressedSize,
      compression,
      originalSize,
    });
    cursor = next;
  }
  if (cursor !== end || !names.has('[Content_Types].xml') || !names.has('word/document.xml'))
    invalid();
  ranges.sort((left, right) => left.start - right.start);
  for (let index = 1; index < ranges.length; index += 1) {
    const current = ranges[index];
    const previous = ranges[index - 1];
    if (current !== undefined && previous !== undefined && current.start < previous.end) invalid();
  }
  // Also verify actual DEFLATE lengths in small chunks. A lying ZIP declaration
  // must not cause JSZip inside Mammoth to inflate an unbounded stream later.
  for (const range of ranges) {
    if (range.compression === 0) continue;
    let actualSize = 0;
    const inflater = new Inflate((chunk) => {
      actualSize += chunk.byteLength;
      if (actualSize > range.originalSize) throw new DocxImportError('docx-inflated-size-limit');
    });
    try {
      for (let offset = range.dataStart; offset < range.end; offset += 1024) {
        const endOffset = Math.min(offset + 1024, range.end);
        inflater.push(bytes.subarray(offset, endOffset), endOffset === range.end);
      }
    } catch (error) {
      if (error instanceof DocxImportError) throw error;
      invalid();
    }
    if (actualSize !== range.originalSize) invalid();
  }
}

function escapeDocxText(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/[\\`*_{}[\]()#+.!|~-]/gu, '\\$&');
}

export function docxHtmlToMarkdown(html: string): string {
  if (TEXT_ENCODER.encode(html).byteLength > MAX_DOCX_HTML_BYTES) {
    throw new DocxImportError('docx-output-limit');
  }
  // Template content is inert, including resource elements. Remove resources
  // before handing its DOM to the sanitizer; never attach converted HTML.
  const template = document.createElement('template');
  template.innerHTML = html;
  let nodes = 0;
  const pending = [{ node: template.content as Node, depth: 0 }];
  while (pending.length > 0) {
    const entry = pending.pop();
    if (entry === undefined) break;
    nodes += 1;
    if (nodes > 30000 || entry.depth > 100) throw new DocxImportError('docx-output-limit');
    for (const node of entry.node.childNodes) pending.push({ node, depth: entry.depth + 1 });
  }
  for (const element of template.content.querySelectorAll('*')) {
    if (
      /^(?:script|style|img|source|iframe|frame|object|embed|svg|math|link|meta|base|video|audio|template|input|form)$/u.test(
        element.localName,
      )
    ) {
      element.remove();
      continue;
    }
    for (const attribute of [...element.attributes]) {
      if (!['href', 'start', 'id'].includes(attribute.name))
        element.removeAttribute(attribute.name);
    }
  }
  const container = document.createElement('div');
  container.append(template.content);
  const fragment = DOMPurify.sanitize(container, {
    ALLOWED_TAGS: [
      'p',
      'div',
      'span',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'strong',
      'b',
      'em',
      'i',
      's',
      'del',
      'ul',
      'ol',
      'li',
      'a',
      'table',
      'thead',
      'tbody',
      'tfoot',
      'tr',
      'th',
      'td',
      'pre',
      'code',
      'blockquote',
      'br',
      'hr',
      'sup',
      'sub',
    ],
    ALLOWED_ATTR: ['href', 'start', 'id'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    FORBID_CONTENTS: ['script', 'style', 'iframe', 'object', 'svg', 'math', 'template'],
    RETURN_DOM_FRAGMENT: true,
  });
  if (fragment === null) throw new DocxImportError('docx-conversion-failed');
  const render = (node: Node, inTable = false): string => {
    if (node.nodeType === 3) return escapeDocxText((node.textContent ?? '').replace(/\s+/gu, ' '));
    if (node.nodeType !== 1 && node.nodeType !== 11) return '';
    const element = node as Element;
    const tag = element.localName;
    const children = (): string =>
      [...node.childNodes].map((child) => render(child, inTable)).join('');
    if (tag === 'pre' || tag === 'code') {
      const text = node.textContent ?? '';
      let longest = 0;
      for (const match of text.matchAll(/`+/gu)) longest = Math.max(longest, match[0].length);
      const fence = '`'.repeat(Math.max(tag === 'pre' ? 3 : 1, longest + 1));
      if (inTable)
        return `<code>${text
          .replace(/&/gu, '&amp;')
          .replace(/</gu, '&lt;')
          .replace(/>/gu, '&gt;')
          .replace(/\|/gu, '&#124;')
          .replace(/\r?\n/gu, '<br>')}</code>`;
      return tag === 'pre' ? `\n\n${fence}\n${text}\n${fence}\n\n` : `${fence} ${text} ${fence}`;
    }
    if (tag === 'table') {
      const rows = [...element.querySelectorAll('tr')]
        .filter((row) => row.closest('table') === element)
        .map((row) =>
          [...row.children]
            .filter((cell) => cell.localName === 'td' || cell.localName === 'th')
            .map((cell) =>
              [...cell.childNodes]
                .map((child) => render(child, true))
                .join('')
                .trim()
                .replace(/\n+/gu, '<br>'),
            ),
        );
      const width = Math.max(0, ...rows.map((row) => row.length));
      if (width === 0) return '';
      if (width * rows.length > 30000) throw new DocxImportError('docx-output-limit');
      const line = (row: string[]): string =>
        `| ${Array.from({ length: width }, (_, index) => row[index] ?? '').join(' | ')} |`;
      return `\n\n${line(rows[0] ?? [])}\n${line(Array<string>(width).fill('---'))}\n${rows.slice(1).map(line).join('\n')}\n\n`;
    }
    if (tag === 'ul' || tag === 'ol') {
      const start = Number(element.getAttribute('start') ?? '1');
      let index = Number.isSafeInteger(start) && start > 0 && start < 100000 ? start : 1;
      const lines = [...element.children]
        .filter((child) => child.localName === 'li')
        .map((child) => {
          const marker = tag === 'ol' ? `${index++}. ` : '- ';
          return (
            marker +
            render(child, inTable)
              .trim()
              .replace(/\n/gu, `\n${' '.repeat(marker.length)}`)
          );
        });
      return `\n\n${lines.join('\n')}\n\n`;
    }
    const content = children();
    const heading = /^h([1-6])$/u.exec(tag ?? '');
    if (heading !== null) return `\n\n${'#'.repeat(Number(heading[1]))} ${content.trim()}\n\n`;
    if (tag === 'strong' || tag === 'b') return `**${content}**`;
    if (tag === 'em' || tag === 'i') return `*${content}*`;
    if (tag === 's' || tag === 'del') return `~~${content}~~`;
    if (tag === 'a') {
      const href = element.getAttribute('href') ?? '';
      if (
        /^(?:https?:\/\/|mailto:|#)/iu.test(href) &&
        ![...href].some(
          (character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127,
        )
      ) {
        const safeHref = href.replace(
          /[()<>"\\]/gu,
          (character) => `%${character.charCodeAt(0).toString(16)}`,
        );
        return `[${content || escapeDocxText(href)}](${safeHref})`;
      }
      return content;
    }
    if (tag === 'blockquote') return `\n\n${content.trim().replace(/^/gmu, '> ')}\n\n`;
    if (tag === 'br') return inTable ? '<br>' : '  \n';
    if (tag === 'hr') return '\n\n---\n\n';
    if (tag === 'p' || tag === 'div') return `\n\n${content.trim()}\n\n`;
    return content;
  };
  const markdown = render(fragment).trim();
  if (TEXT_ENCODER.encode(markdown).byteLength > MAX_IMPORT_FILE_BYTES)
    throw new DocxImportError('docx-output-limit');
  return markdown;
}

export async function convertDocxToMarkdown(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<string> {
  signal?.throwIfAborted();
  validateDocxArchive(bytes);
  const mammoth = await import('mammoth/mammoth.browser');
  signal?.throwIfAborted();
  const result = await mammoth.convertToHtml(
    { arrayBuffer: bytes.slice().buffer },
    {
      externalFileAccess: false,
      includeEmbeddedStyleMap: false,
      convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
      styleMap: [
        "p[style-name='Code'] => pre:separator('\\n')",
        "p[style-name='Source Code'] => pre:separator('\\n')",
      ],
    },
  );
  signal?.throwIfAborted();
  return docxHtmlToMarkdown(result.value);
}

export async function preprocessImportFiles(
  files: readonly RawImportFile[],
  options: { signal?: AbortSignal } = {},
): Promise<PreprocessedImport> {
  const result: PreprocessedImport = { files: [], skipped: [], warnings: [] };
  for (const file of files) {
    options.signal?.throwIfAborted();
    if (importExtension(file.path) !== '.docx') {
      result.files.push(file);
      continue;
    }
    try {
      if (normalizeImportPath(file.path) === null) throw new DocxImportError('unsafe-path');
      const markdown = await convertDocxToMarkdown(file.bytes, options.signal);
      result.files.push({
        path: file.path.replace(/\.docx$/iu, '.md'),
        bytes: TEXT_ENCODER.encode(markdown),
      });
      result.warnings.push({ path: file.path, reason: DOCX_IMPORT_WARNING });
    } catch (error) {
      options.signal?.throwIfAborted();
      result.skipped.push({
        path: file.path,
        reason: error instanceof DocxImportError ? error.code : 'docx-conversion-failed',
      });
    }
  }
  return result;
}

function unpackZipInternal(
  bytes: Uint8Array,
  prefix: string,
  depth: number,
  state: UnpackState,
  sourcePath: string,
): UnpackedArchive {
  if (!(bytes instanceof Uint8Array)) {
    return { files: [], skipped: [{ path: sourcePath, reason: 'invalid-zip' }] };
  }
  const safePrefix = normalizeZipPrefix(prefix);
  const files: RawImportFile[] = [];
  const skipped: ImportSkipped[] = [];
  const acceptedEntries = new Map<string, AcceptedZipEntry>();
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes, {
      filenameDecoder: (encoded: Uint8Array): string => TEXT_DECODER.decode(encoded),
      filter: (entry): boolean => {
        if (isZipDirectoryEntry(entry.name, entry.attrs)) {
          skipped.push({
            path: describeZipEntryPath(safePrefix, entry.name),
            reason: 'directory',
          });
          return false;
        }
        const normalized = normalizeImportPath(entry.name);
        if (normalized === null) {
          skipped.push({
            path: joinImportPath(safePrefix, entry.name.replace(/\\/gu, '/')),
            reason: 'unsafe-path',
          });
          return false;
        }
        const entryPath = joinImportPath(safePrefix, normalized);
        if (entry.compression !== 0 && entry.compression !== 8) {
          skipped.push({ path: entryPath, reason: 'unsupported-compression' });
          return false;
        }
        const isZip = normalized.toLowerCase().endsWith('.zip');
        if (isZip && depth >= MAX_ARCHIVE_DEPTH) {
          skipped.push({ path: entryPath, reason: 'zip-depth-limit' });
          return false;
        }
        if (state.fileCount >= MAX_ARCHIVE_FILES) {
          skipped.push({ path: entryPath, reason: 'archive-file-limit' });
          return false;
        }
        const originalSize =
          Number.isFinite(entry.originalSize) && entry.originalSize >= 0 ? entry.originalSize : 0;
        if (originalSize > importFileSizeLimit(normalized)) {
          skipped.push({ path: entryPath, reason: 'oversized' });
          return false;
        }
        if (state.totalBytes + originalSize > MAX_ARCHIVE_BYTES) {
          skipped.push({ path: entryPath, reason: 'archive-size-limit' });
          return false;
        }
        state.fileCount += 1;
        state.totalBytes += originalSize;
        acceptedEntries.set(entry.name, { path: entryPath, isZip });
        return true;
      },
    });
  } catch {
    return { files: [], skipped: [{ path: sourcePath, reason: 'invalid-zip' }] };
  }

  for (const [rawName, data] of Object.entries(unzipped)) {
    const entry = acceptedEntries.get(rawName);
    if (entry === undefined) continue;
    if (entry.isZip) {
      const slash = entry.path.lastIndexOf('/');
      const parentPrefix = slash === -1 ? '' : entry.path.slice(0, slash);
      const nested = unpackZipInternal(data, parentPrefix, depth + 1, state, entry.path);
      files.push(...nested.files);
      skipped.push(...nested.skipped);
    } else {
      files.push({ path: entry.path, bytes: data });
    }
  }
  return { files, skipped };
}

export function unpackZipImport(bytes: Uint8Array, prefix = '', depth = 0): UnpackedArchive {
  const safePrefix = normalizeZipPrefix(prefix);
  const rootPath = safePrefix.length > 0 ? `${safePrefix}/archive.zip` : 'archive.zip';
  const state: UnpackState = { fileCount: 0, totalBytes: 0 };
  return unpackZipInternal(bytes, safePrefix, depth, state, rootPath);
}

function importExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return '';
  return filename.slice(dot).toLowerCase();
}

function makeNoteKey(folder: string, name: string): string {
  return `${folder.toLowerCase()}\u0000${name.toLowerCase()}`;
}

function existingFilenameOf(note: ExistingImportNote): string {
  const raw = typeof note.filename === 'string' ? note.filename : '';
  const basename = raw.replace(/\\/gu, '/').split('/').pop() ?? '';
  return basename.trim();
}

function existingFolderOf(note: ExistingImportNote): string {
  return normalizeNoteFolder(typeof note.folder === 'string' ? note.folder : '');
}

export function prepareBulkImport(
  files: readonly RawImportFile[],
  options: ImportCleanupOptions = DEFAULT_IMPORT_CLEANUP_OPTIONS,
  existingNotes: readonly ExistingImportNote[] = [],
): BulkImportPreview {
  const cleanup = options ?? DEFAULT_IMPORT_CLEANUP_OPTIONS;
  const skipped: ImportSkipped[] = [];
  const candidates: PreparedImportFile[] = [];
  const existingFilenameIds = new Map<string, string>();
  const existingTitleIds = new Map<string, string>();
  const existingReservedKeys = new Set<string>();

  for (const note of existingNotes) {
    const id = typeof note.id === 'string' ? note.id.trim() : '';
    if (id.length === 0) continue;
    const folder = existingFolderOf(note);
    const filename = existingFilenameOf(note);
    if (filename.length > 0) {
      const key = makeNoteKey(folder, filename);
      existingReservedKeys.add(key);
      if (!existingFilenameIds.has(key)) existingFilenameIds.set(key, id);
      continue;
    }
    const title = typeof note.title === 'string' ? note.title.trim() : '';
    if (title.length > 0) {
      const key = makeNoteKey(folder, title);
      if (!existingTitleIds.has(key)) existingTitleIds.set(key, id);
    }
  }

  let duplicateCount = 0;
  let totalBytes = 0;
  const seenBatchKeys = new Set<string>();

  for (const file of files) {
    const rawPath = typeof file.path === 'string' ? file.path : '';
    const normalizedPath = normalizeImportPath(rawPath);
    if (normalizedPath === null) {
      skipped.push({ path: rawPath, reason: 'unsafe-path' });
      continue;
    }
    if (cleanup.ignoreJunk && shouldIgnoreImportPath(normalizedPath)) {
      skipped.push({ path: normalizedPath, reason: 'junk' });
      continue;
    }
    const segments = normalizedPath.split('/');
    const rawBasename = segments[segments.length - 1] ?? '';
    if (importExtension(rawBasename) === '.docx') {
      skipped.push({ path: normalizedPath, reason: 'docx-requires-conversion' });
      continue;
    }
    if (!ALLOWED_EXTENSION_SET.has(importExtension(rawBasename))) {
      skipped.push({ path: normalizedPath, reason: 'unsupported' });
      continue;
    }
    const rawBytes = file.bytes;
    if (!(rawBytes instanceof Uint8Array)) {
      skipped.push({ path: normalizedPath, reason: 'invalid-file' });
      continue;
    }
    const byteLength = rawBytes.byteLength;
    if (byteLength > MAX_IMPORT_FILE_BYTES) {
      skipped.push({ path: normalizedPath, reason: 'oversized' });
      continue;
    }
    if (byteLength === 0) {
      skipped.push({ path: normalizedPath, reason: 'empty' });
      continue;
    }

    let filenamePart = rawBasename;
    let folderSegments = segments.slice(0, -1);
    if (cleanup.stripNotionIds) {
      filenamePart = stripNotionIdsFromName(filenamePart);
      folderSegments = folderSegments
        .map((segment) => stripNotionUuid(segment))
        .filter((segment) => segment.trim().length > 0);
    }
    const folder = normalizeNoteFolder(folderSegments.join('/'));
    const guessedTitle = titleFromFilename(filenamePart);
    const filename = normalizeNoteFilename(filenamePart, guessedTitle);
    let title = titleFromFilename(filename);
    const decoded = TEXT_DECODER.decode(rawBytes);
    let markdown = decoded;
    let tags: string[] = [];
    const language = languageFromFilename(filename);
    if (cleanup.parseObsidianFrontmatter && language === 'markdown') {
      const parsed = parseObsidianFrontmatter(decoded, title);
      title = parsed.title.length > 0 ? parsed.title : title;
      tags = parsed.tags;
      markdown = parsed.markdown;
    }

    const key = makeNoteKey(folder, filename);
    const existingId =
      existingFilenameIds.get(key) ?? existingTitleIds.get(makeNoteKey(folder, title)) ?? null;
    const isBatchDuplicate = seenBatchKeys.has(key);
    if (!isBatchDuplicate) seenBatchKeys.add(key);
    if (existingId !== null || isBatchDuplicate) duplicateCount += 1;
    const cleanedPath = folder.length > 0 ? `${folder}/${filename}` : filename;
    candidates.push({
      path: cleanedPath,
      folder,
      filename,
      title,
      markdown,
      tags,
      language,
      byteLength,
      existingId,
    });
    totalBytes += byteLength;
  }

  const folderSet = new Set<string>();
  for (const candidate of candidates) {
    if (candidate.folder.length === 0) continue;
    let current = '';
    for (const segment of candidate.folder.split('/')) {
      current = current.length > 0 ? `${current}/${segment}` : segment;
      folderSet.add(current);
    }
  }
  const folders = [...folderSet].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  const preview: BulkImportPreview = {
    totalDetected: files.length,
    folders,
    candidates,
    skipped,
    duplicateCount,
    totalBytes,
  };
  previewReservedKeys.set(preview, existingReservedKeys);
  return preview;
}

function splitFilenameForSuffix(filename: string): { base: string; extension: string } {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0 || dot === filename.length - 1) {
    return { base: filename, extension: '' };
  }
  return { base: filename.slice(0, dot), extension: filename.slice(dot) };
}

function uniqueImportFilename(
  folder: string,
  filename: string,
  occupied: ReadonlySet<string>,
): string {
  const { base, extension } = splitFilenameForSuffix(filename);
  let counter = 2;
  while (counter < 100000) {
    const suffix = ` (${counter})`;
    const maxBaseLength = Math.max(1, MAX_NOTE_FILENAME_LENGTH - extension.length - suffix.length);
    const trimmedBase = base.length > maxBaseLength ? base.slice(0, maxBaseLength).trimEnd() : base;
    const candidate = `${trimmedBase}${suffix}${extension}`;
    if (!occupied.has(makeNoteKey(folder, candidate))) return candidate;
    counter += 1;
  }
  return `${base} (${counter})${extension}`;
}

function buildWriteFile(
  candidate: PreparedImportFile,
  action: ImportWriteFile['action'],
  options: { filename?: string; path?: string; existingId?: string } = {},
): ImportWriteFile {
  const filename = options.filename ?? candidate.filename;
  const path = options.path ?? candidate.path;
  const write: ImportWriteFile = {
    path,
    folder: candidate.folder,
    filename,
    title: candidate.title,
    markdown: candidate.markdown,
    tags: candidate.tags,
    language: candidate.language,
    byteLength: candidate.byteLength,
    action,
  };
  if (options.existingId !== undefined) write.existingId = options.existingId;
  return write;
}

export function applyImportDuplicateStrategy(
  preview: BulkImportPreview,
  strategy: ImportConflictStrategy,
): ImportWritePlan {
  const files: ImportWriteFile[] = [];
  const skipped: ImportSkipped[] = [...preview.skipped];
  const occupied = new Set<string>();
  for (const candidate of preview.candidates) {
    occupied.add(makeNoteKey(candidate.folder, candidate.filename));
  }
  const reserved = previewReservedKeys.get(preview);
  if (reserved !== undefined) {
    for (const key of reserved) occupied.add(key);
  }

  const seen = new Set<string>();
  let created = 0;
  let overwritten = 0;
  for (const candidate of preview.candidates) {
    const key = makeNoteKey(candidate.folder, candidate.filename);
    const isBatchDuplicate = seen.has(key);
    seen.add(key);
    const existingId =
      typeof candidate.existingId === 'string' && candidate.existingId.length > 0
        ? candidate.existingId
        : null;
    const isExistingConflict = existingId !== null;

    if (strategy === 'skip') {
      if (isExistingConflict || isBatchDuplicate) {
        skipped.push({ path: candidate.path, reason: 'duplicate' });
        continue;
      }
      files.push(buildWriteFile(candidate, 'create'));
      created += 1;
      continue;
    }

    if (strategy === 'keep-both') {
      if (isExistingConflict || isBatchDuplicate) {
        const filename = uniqueImportFilename(candidate.folder, candidate.filename, occupied);
        occupied.add(makeNoteKey(candidate.folder, filename));
        const path = candidate.folder.length > 0 ? `${candidate.folder}/${filename}` : filename;
        files.push(buildWriteFile(candidate, 'keep-both', { filename, path }));
        created += 1;
      } else {
        files.push(buildWriteFile(candidate, 'create'));
        created += 1;
      }
      continue;
    }

    if (isBatchDuplicate) {
      const filename = uniqueImportFilename(candidate.folder, candidate.filename, occupied);
      occupied.add(makeNoteKey(candidate.folder, filename));
      const path = candidate.folder.length > 0 ? `${candidate.folder}/${filename}` : filename;
      files.push(buildWriteFile(candidate, 'keep-both', { filename, path }));
      created += 1;
    } else if (isExistingConflict) {
      files.push(buildWriteFile(candidate, 'overwrite', { existingId }));
      overwritten += 1;
    } else {
      files.push(buildWriteFile(candidate, 'create'));
      created += 1;
    }
  }

  return { files, skipped, overwritten, created };
}
