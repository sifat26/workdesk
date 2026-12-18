import { normalizeTags, validateHttpUrl, type LinkPayload } from './vault-items.service';

const MAX_COLLECTION_LENGTH = 120;

export interface ImportedLink {
  readonly title: string;
  readonly url: string;
  readonly description: string;
  readonly tags: string[];
  readonly favorite: boolean;
  readonly collection: string;
  readonly readLater: boolean;
}

export interface LinkImportResult {
  readonly links: ImportedLink[];
  readonly rejected: number;
}

export interface LinkImportPlan {
  readonly toCreate: ImportedLink[];
  readonly duplicates: number;
  readonly rejected: number;
}

interface LinkExportEntry {
  readonly title: string;
  readonly url: string;
  readonly description: string;
  readonly tags: string[];
  readonly favorite: boolean;
  readonly collection: string;
  readonly readLater: boolean;
}

function normalizeCollection(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_COLLECTION_LENGTH).trim() : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

export function decodeHtmlEntities(value: string): string {
  return value.replace(
    /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gu,
    (entity, code: string) => {
      switch (code.toLowerCase()) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        case 'nbsp':
          return ' ';
        default:
          if (code.startsWith('#x') || code.startsWith('#X')) {
            const parsed = Number.parseInt(code.slice(2), 16);
            return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : entity;
          }
          if (code.startsWith('#')) {
            const parsed = Number.parseInt(code.slice(1), 10);
            return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : entity;
          }
          return entity;
      }
    },
  );
}

function toExportEntries(links: readonly LinkPayload[]): LinkExportEntry[] {
  return links.map((link) => ({
    title: link.title,
    url: link.url,
    description: link.description,
    tags: [...link.tags],
    favorite: link.favorite,
    collection: normalizeCollection(link.collection),
    readLater: link.readLater === true,
  }));
}

export function exportLinksJson(
  links: readonly LinkPayload[],
  exportedAt: string = new Date().toISOString(),
): string {
  const file = {
    version: 1,
    exportedAt,
    links: toExportEntries(links),
  };
  return JSON.stringify(file, null, 2);
}

export function exportLinksHtml(links: readonly LinkPayload[]): string {
  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>WorkDesk Bookmarks</TITLE>',
    '<H1>WorkDesk Bookmarks</H1>',
    '<DL><p>',
  ];
  for (const link of links) {
    const title = escapeHtml(link.title.length > 0 ? link.title : link.url);
    const url = escapeHtml(link.url);
    const tags = escapeHtml(link.tags.join(','));
    const collection = normalizeCollection(link.collection);
    const attributes = [`HREF="${url}"`, `TAGS="${tags}"`];
    if (collection.length > 0) attributes.push(`COLLECTION="${escapeHtml(collection)}"`);
    if (link.readLater === true) attributes.push('READLATER="true"');
    lines.push(`    <DT><A ${attributes.join(' ')}>${title}</A>`);
    if (link.description.length > 0) {
      lines.push(`    <DD>${escapeHtml(link.description)}`);
    }
  }
  lines.push('</DL><p>');
  return lines.join('\n');
}

function normalizeImportedLink(raw: {
  readonly title: unknown;
  readonly url: unknown;
  readonly description: unknown;
  readonly tags: unknown;
  readonly favorite: unknown;
  readonly collection: unknown;
  readonly readLater: unknown;
}): ImportedLink | null {
  if (typeof raw.url !== 'string') return null;
  const parsed = validateHttpUrl(raw.url);
  if (parsed === null) return null;
  const title =
    typeof raw.title === 'string' && raw.title.trim().length > 0
      ? raw.title.trim()
      : parsed.hostname;
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  const tags = normalizeTags(
    Array.isArray(raw.tags)
      ? raw.tags.filter((tag): tag is string => typeof tag === 'string')
      : typeof raw.tags === 'string'
        ? raw.tags.split(',')
        : [],
  );
  return {
    title,
    url: parsed.toString(),
    description,
    tags,
    favorite: raw.favorite === true,
    collection: normalizeCollection(raw.collection),
    readLater: raw.readLater === true,
  };
}

export function parseLinksJson(text: string): LinkImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new Error('Bookmark file is not valid JSON.');
  }
  let rawLinks: unknown[];
  if (Array.isArray(parsed)) {
    rawLinks = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed['links'])) {
    rawLinks = parsed['links'];
  } else {
    throw new Error('Bookmark JSON must be an array or an object with links.');
  }
  const links: ImportedLink[] = [];
  let rejected = 0;
  for (const entry of rawLinks) {
    if (!isRecord(entry)) {
      rejected += 1;
      continue;
    }
    const normalized = normalizeImportedLink({
      title: entry['title'],
      url: entry['url'],
      description: entry['description'],
      tags: entry['tags'],
      favorite: entry['favorite'],
      collection: entry['collection'],
      readLater: entry['readLater'],
    });
    if (normalized === null) rejected += 1;
    else links.push(normalized);
  }
  return { links, rejected };
}

function readAttribute(attributes: string, name: string): string {
  const pattern = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'iu');
  const match = pattern.exec(attributes);
  const value = match?.[1] ?? match?.[2] ?? match?.[3] ?? '';
  return decodeHtmlEntities(value);
}

export function parseLinksHtml(html: string): LinkImportResult {
  const links: ImportedLink[] = [];
  let rejected = 0;
  const anchorPattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/giu;
  for (const match of html.matchAll(anchorPattern)) {
    const attributes = match[1] ?? '';
    const inner = match[2] ?? '';
    const href = readAttribute(attributes, 'href');
    const normalized = normalizeImportedLink({
      title: decodeHtmlEntities(inner.replace(/<[^>]*>/gu, '')).trim(),
      url: href,
      description: '',
      tags: readAttribute(attributes, 'tags').split(','),
      favorite: false,
      collection: readAttribute(attributes, 'collection'),
      readLater: readAttribute(attributes, 'readlater').trim().toLowerCase() === 'true',
    });
    if (normalized === null) {
      rejected += 1;
      continue;
    }
    const full = match[0];
    const offset = typeof match.index === 'number' ? match.index + full.length : 0;
    const after = html.slice(offset);
    const descriptionMatch = /^\s*<dd\b[^>]*>([\s\S]*?)(?=<dt\b|<\/dl>|$)/iu.exec(after);
    const description =
      descriptionMatch?.[1] !== undefined
        ? decodeHtmlEntities(descriptionMatch[1].replace(/<[^>]*>/gu, '')).trim()
        : '';
    links.push({ ...normalized, description });
  }
  return { links, rejected };
}

export function planLinkImport(
  existing: readonly { readonly url: string }[],
  incoming: readonly ImportedLink[],
): LinkImportPlan {
  const seen = new Set<string>();
  for (const link of existing) {
    const parsed = validateHttpUrl(link.url);
    if (parsed !== null) seen.add(parsed.toString());
  }
  const toCreate: ImportedLink[] = [];
  let duplicates = 0;
  let rejected = 0;
  for (const link of incoming) {
    const parsed = validateHttpUrl(link.url);
    if (parsed === null) {
      rejected += 1;
      continue;
    }
    const normalizedUrl = parsed.toString();
    if (seen.has(normalizedUrl)) {
      duplicates += 1;
      continue;
    }
    seen.add(normalizedUrl);
    toCreate.push({
      title: link.title.trim().length > 0 ? link.title.trim() : parsed.hostname,
      url: normalizedUrl,
      description: link.description.trim(),
      tags: normalizeTags(link.tags),
      favorite: link.favorite,
      collection: normalizeCollection(link.collection),
      readLater: link.readLater === true,
    });
  }
  return { toCreate, duplicates, rejected };
}
