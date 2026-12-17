import { inject, Injectable, signal } from '@angular/core';
import { VaultSessionService } from './vault-session.service';

export type ClipboardEntryKind = 'text' | 'code' | 'link' | 'sensitive';
export type ClipboardExpiry = '15m' | '1h' | 'session';

export interface ClipboardEntry {
  readonly id: string;
  readonly text: string;
  readonly kind: ClipboardEntryKind;
  readonly createdAt: number;
  readonly expiresAt: number | null;
  readonly pinned: boolean;
  readonly favorite: boolean;
  readonly tags: readonly string[];
}

export interface ClipboardAddResult {
  readonly added: boolean;
  readonly kind: ClipboardEntryKind;
  readonly sensitive: boolean;
  readonly warning: string | null;
}

export interface AddClipboardOptions {
  readonly allowSensitive?: boolean;
  readonly now?: number;
  readonly expiry?: ClipboardExpiry;
  readonly tags?: readonly string[];
}

export const CLIPBOARD_EXPIRY_MS: Record<Exclude<ClipboardExpiry, 'session'>, number> = {
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
};

const SENSITIVE_PATTERNS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  /\bsk-[A-Za-z0-9_-]{6,}/u,
  /\bghp_[A-Za-z0-9]{8,}/u,
  /\bgithub_pat_[A-Za-z0-9_]{8,}/u,
  /\bAKIA[0-9A-Z]{12,}\b/u,
  /\beyJ[A-Za-z0-9_-]{10,}/u,
  /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key)\b\s*[:=]/iu,
];

const CODE_PATTERNS: readonly RegExp[] = [
  /[{};]/u,
  /=>/u,
  /^\s*(?:const|let|var|function|class|import|export|return|def|SELECT|INSERT|UPDATE|DELETE|CREATE)\b/mu,
  /^\s*(?:#!|\$\s|npm\s|pnpm\s|git\s)/mu,
  /<\/?[a-z][^>]*>/iu,
];

function isHttpUrlOnly(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0 || /\s/u.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.length > 0
    );
  } catch {
    return false;
  }
}

export function isSensitiveClipboardText(text: string): boolean {
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(text));
}

export function classifyClipboardText(text: string): ClipboardEntryKind {
  if (isSensitiveClipboardText(text)) return 'sensitive';
  if (isHttpUrlOnly(text)) return 'link';
  if (CODE_PATTERNS.some((pattern) => pattern.test(text))) return 'code';
  return 'text';
}

export function computeExpiresAt(expiry: ClipboardExpiry, createdAt: number): number | null {
  if (expiry === 'session') return null;
  return createdAt + CLIPBOARD_EXPIRY_MS[expiry];
}

export function pruneExpiredEntries(
  entries: readonly ClipboardEntry[],
  now: number = Date.now(),
): ClipboardEntry[] {
  return entries.filter((entry) => entry.expiresAt === null || entry.expiresAt > now);
}

export function normalizeClipboardTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const tag of tags) {
    const cleaned = tag.trim().replace(/^#+/u, '').toLowerCase();
    if (cleaned.length > 0) seen.add(cleaned);
  }
  return [...seen];
}

@Injectable({ providedIn: 'root' })
export class ClipboardManagerService {
  private readonly vaultSession = inject(VaultSessionService);

  readonly entries = signal<readonly ClipboardEntry[]>([]);
  readonly warning = signal<string | null>(null);
  readonly expiry = signal<ClipboardExpiry>('15m');

  constructor() {
    this.vaultSession.onLock(() => {
      this.clearAll();
    });
  }

  addEntry(text: string, options: AddClipboardOptions = {}): ClipboardAddResult {
    if (text.trim().length === 0) {
      return { added: false, kind: 'text', sensitive: false, warning: 'Clipboard text is empty.' };
    }
    const kind = classifyClipboardText(text);
    const sensitive = kind === 'sensitive';
    if (sensitive && options.allowSensitive !== true) {
      const warning =
        'Sensitive content detected (key, token, password or secret pattern). Excluded by default — choose "Add sensitive clip anyway" to include it.';
      this.warning.set(warning);
      return { added: false, kind, sensitive: true, warning };
    }
    const now = options.now ?? Date.now();
    const expiry = options.expiry ?? this.expiry();
    const entry: ClipboardEntry = {
      id: globalThis.crypto.randomUUID(),
      text,
      kind,
      createdAt: now,
      expiresAt: computeExpiresAt(expiry, now),
      pinned: false,
      favorite: false,
      tags: normalizeClipboardTags(options.tags ?? []),
    };
    this.entries.update((entries) => [entry, ...entries]);
    this.warning.set(null);
    return { added: true, kind, sensitive, warning: null };
  }

  setExpiry(expiry: ClipboardExpiry): void {
    this.expiry.set(expiry);
  }

  togglePin(id: string): void {
    this.entries.update((entries) =>
      entries.map((entry) => (entry.id === id ? { ...entry, pinned: !entry.pinned } : entry)),
    );
  }

  toggleFavorite(id: string): void {
    this.entries.update((entries) =>
      entries.map((entry) => (entry.id === id ? { ...entry, favorite: !entry.favorite } : entry)),
    );
  }

  addTag(id: string, tag: string): void {
    const cleaned = tag.trim().replace(/^#+/u, '').toLowerCase();
    if (cleaned.length === 0) return;
    this.entries.update((entries) =>
      entries.map((entry) =>
        entry.id === id
          ? { ...entry, tags: normalizeClipboardTags([...entry.tags, cleaned]) }
          : entry,
      ),
    );
  }

  removeTag(id: string, tag: string): void {
    this.entries.update((entries) =>
      entries.map((entry) =>
        entry.id === id
          ? { ...entry, tags: entry.tags.filter((current) => current !== tag) }
          : entry,
      ),
    );
  }

  removeEntry(id: string): void {
    this.entries.update((entries) => entries.filter((entry) => entry.id !== id));
  }

  clearAll(): void {
    this.entries.set([]);
    this.warning.set(null);
  }

  clearWarning(): void {
    this.warning.set(null);
  }

  pruneExpired(now: number = Date.now()): void {
    this.entries.update((entries) => pruneExpiredEntries(entries, now));
  }
}
