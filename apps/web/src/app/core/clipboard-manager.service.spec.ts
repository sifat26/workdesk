import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classifyClipboardText,
  ClipboardManagerService,
  computeExpiresAt,
  isSensitiveClipboardText,
  pruneExpiredEntries,
  type ClipboardEntry,
} from './clipboard-manager.service';
import { VaultSessionService } from './vault-session.service';

let lockListener: (() => void) | undefined;

describe('Clipboard Manager logic and service', () => {
  beforeEach(() => {
    lockListener = undefined;
    const vaultStub = {
      onLock: vi.fn((listener: () => void) => {
        lockListener = listener;
        return () => undefined;
      }),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: VaultSessionService, useValue: vaultStub }],
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('classifies links, code, text and sensitive content', () => {
    expect(classifyClipboardText('https://example.test/docs')).toBe('link');
    expect(classifyClipboardText('http://localhost:3000/path?x=1')).toBe('link');
    expect(classifyClipboardText('javascript:alert(1)')).not.toBe('link');
    expect(classifyClipboardText('const answer = 42;')).toBe('code');
    expect(classifyClipboardText('function greet() { return "hi"; }')).toBe('code');
    expect(classifyClipboardText('just some plain text')).toBe('text');

    const sensitiveSamples = [
      'sk-live-1234567890abcdef',
      'ghp_abcdefghijklmno123456',
      'AKIAABCDEFGHIJKLMNOP',
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature',
      '-----BEGIN PRIVATE KEY-----abc',
      'password: hunter2',
      'api_key=sk-123456789',
    ];
    for (const sample of sensitiveSamples) {
      expect(isSensitiveClipboardText(sample)).toBe(true);
      expect(classifyClipboardText(sample)).toBe('sensitive');
    }
  });

  it('adds entries only on explicit capture and excludes sensitive clips unless overridden', () => {
    const service = TestBed.inject(ClipboardManagerService);

    const textResult = service.addEntry('hello world', { now: 1_000 });

    expect(textResult).toMatchObject({ added: true, kind: 'text', sensitive: false });
    expect(service.entries()).toHaveLength(1);
    expect(service.entries()[0]).toMatchObject({
      text: 'hello world',
      kind: 'text',
      pinned: false,
      favorite: false,
      tags: [],
    });

    const sensitiveResult = service.addEntry('sk-live-1234567890abcdef', { now: 2_000 });
    expect(sensitiveResult.added).toBe(false);
    expect(sensitiveResult.kind).toBe('sensitive');
    expect(sensitiveResult.sensitive).toBe(true);
    expect(sensitiveResult.warning).toContain('Sensitive content detected');
    expect(service.entries()).toHaveLength(1);
    expect(service.warning()).toContain('Sensitive content detected');

    const overrideResult = service.addEntry('sk-live-1234567890abcdef', {
      allowSensitive: true,
      now: 3_000,
    });
    expect(overrideResult).toMatchObject({ added: true, kind: 'sensitive', sensitive: true });
    expect(service.entries()).toHaveLength(2);
    expect(service.entries()[0]?.kind).toBe('sensitive');
  });

  it('assigns expiry per setting and prunes expired entries', () => {
    const service = TestBed.inject(ClipboardManagerService);
    const base = 1_000_000;
    expect(computeExpiresAt('15m', base)).toBe(base + 15 * 60 * 1000);
    expect(computeExpiresAt('1h', base)).toBe(base + 60 * 60 * 1000);
    expect(computeExpiresAt('session', base)).toBeNull();

    service.addEntry('short clip', { now: base, expiry: '15m' });
    service.addEntry('hour clip', { now: base, expiry: '1h' });
    service.addEntry('session clip', { now: base, expiry: 'session' });
    expect(service.entries()).toHaveLength(3);

    service.pruneExpired(base + 15 * 60 * 1000 - 1);
    expect(service.entries()).toHaveLength(3);

    service.pruneExpired(base + 15 * 60 * 1000);
    expect(service.entries().map((entry) => entry.text)).toEqual(['session clip', 'hour clip']);

    service.pruneExpired(base + 60 * 60 * 1000);
    expect(service.entries().map((entry) => entry.text)).toEqual(['session clip']);

    service.setExpiry('1h');
    service.addEntry('new hour clip', { now: base + 60 * 60 * 1000 });
    expect(service.entries()[0]?.expiresAt).toBe(base + 2 * 60 * 60 * 1000);
  });

  it('pins, favorites, tags, deletes and clears all entries', () => {
    const service = TestBed.inject(ClipboardManagerService);
    expect(service.addEntry('https://example.test/page', { now: 100 }).added).toBe(true);
    const entry = service.entries()[0];
    expect(entry).toBeDefined();
    if (entry === undefined) return;

    service.togglePin(entry.id);
    service.toggleFavorite(entry.id);
    service.addTag(entry.id, ' #Reading ');
    service.addTag(entry.id, 'reading');
    expect(service.entries()[0]).toMatchObject({
      pinned: true,
      favorite: true,
      tags: ['reading'],
    });
    service.removeTag(entry.id, 'reading');
    expect(service.entries()[0]?.tags).toEqual([]);

    service.removeEntry(entry.id);
    expect(service.entries()).toHaveLength(0);

    expect(service.addEntry('one', { now: 200 }).added).toBe(true);
    expect(service.addEntry('two', { now: 300 }).added).toBe(true);
    service.clearAll();
    expect(service.entries()).toEqual([]);
    expect(service.warning()).toBeNull();

    const pureEntries: ClipboardEntry[] = [
      {
        id: 'a',
        text: 'a',
        kind: 'text',
        createdAt: 0,
        expiresAt: 10,
        pinned: false,
        favorite: false,
        tags: [],
      },
      {
        id: 'b',
        text: 'b',
        kind: 'text',
        createdAt: 0,
        expiresAt: null,
        pinned: false,
        favorite: false,
        tags: [],
      },
    ];
    expect(pruneExpiredEntries(pureEntries, 10).map((item) => item.id)).toEqual(['b']);
  });

  it('clears in-memory history on vault lock', () => {
    const service = TestBed.inject(ClipboardManagerService);
    service.addEntry('temporary clip', { now: 100 });
    expect(service.entries()).toHaveLength(1);

    lockListener?.();

    expect(service.entries()).toEqual([]);
  });
});
