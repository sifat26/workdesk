import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ApiError, type PublicShare } from '@workdesk/api-client';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from '../../core/api-client';
import { AuthService } from '../../core/auth.service';
import { encryptManagedShare, type EncryptedManagedShare } from '../../core/managed-share';
import { VaultItemsService } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { ManagedSharePage } from './managed-share';

async function waitFor(check: () => boolean, timeoutMs = 4000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for UI state.');
    await new Promise<void>((resolve) => setTimeout(resolve, 15));
  }
}

function toPublicShare(encrypted: EncryptedManagedShare, slug = 'abc123'): PublicShare {
  return {
    slug,
    ciphertext: encrypted.ciphertext,
    iv: encrypted.iv,
    algorithm: encrypted.algorithm,
    hasPasscode: encrypted.hasPasscode,
    expiresAt: null,
    updatedAt: '2026-12-18T00:00:00.000Z',
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function setup(canSave: boolean, getPublicShareImpl: (slug: string) => Promise<PublicShare>) {
  const getPublicShare = vi.fn(getPublicShareImpl);
  const createNote = vi.fn(async () => ({ id: 'saved-note-id' }));
  const canRead = signal(canSave).asReadonly();
  const params = new BehaviorSubject(convertToParamMap({ slug: 'abc123' }));
  const fragment = new BehaviorSubject<string | null>(globalThis.location.hash.slice(1) || null);
  const unlocked = signal(canSave);
  const status = signal<'loading' | 'authenticated' | 'unauthenticated'>(
    canSave ? 'authenticated' : 'unauthenticated',
  );
  const user = signal(
    canSave ? { id: 'user-1', deviceId: 'device-1', email: 'user@example.test' } : null,
  );
  let lockListener = vi.fn<() => void>();
  await TestBed.configureTestingModule({
    imports: [ManagedSharePage],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: params,
          fragment,
        },
      },
      { provide: API_CLIENT, useValue: { getPublicShare } },
      {
        provide: AuthService,
        useValue: {
          status,
          user,
          initialize: async () => undefined,
          onSessionCleared: () => vi.fn(),
        },
      },
      {
        provide: VaultSessionService,
        useValue: {
          unlocked,
          onLock: (listener: () => void) => {
            lockListener = vi.fn(listener);
            return vi.fn();
          },
        },
      },
      {
        provide: VaultItemsService,
        useValue: {
          canRead,
          createNote,
        },
      },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(ManagedSharePage);
  fixture.detectChanges();
  return {
    fixture,
    createNote,
    getPublicShare,
    canRead,
    params,
    fragment,
    unlocked,
    status,
    user,
    lock: () => {
      unlocked.set(false);
      lockListener();
    },
  };
}

describe('ManagedSharePage', () => {
  beforeEach(() => {
    globalThis.location.hash = '';
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    globalThis.location.hash = '';
    vi.restoreAllMocks();
  });

  it('decrypts and sanitizes a managed share without an account', async () => {
    const encrypted = await encryptManagedShare({
      title: 'Managed roadmap',
      filename: 'roadmap.md',
      language: 'markdown',
      markdown:
        '# Managed heading\n\nA **safe** paragraph.\n\n<script>window.__xss = true</script>',
    });
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const { fixture, getPublicShare } = await setup(false, async () => toPublicShare(encrypted));
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="managed-share-title"]') !== null,
    );
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(getPublicShare).toHaveBeenCalledWith('abc123');
    expect(
      fixture.nativeElement.querySelector('[data-testid="managed-share-title"]')?.textContent,
    ).toContain('Managed roadmap');
    expect(text).toContain('Managed heading');
    expect(text).toContain('safe');
    expect(text).toContain('Encrypted managed share');
    expect(
      fixture.nativeElement.querySelector('[data-testid="managed-share-preview"] h1'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="managed-share-preview"] script'),
    ).toBeNull();
    const exportMenu = fixture.nativeElement.querySelector('app-document-export') as HTMLElement;
    expect(exportMenu).not.toBeNull();
    exportMenu
      .querySelector('summary, button')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(exportMenu.textContent).toContain('Export .docx');
    expect(exportMenu.textContent).toContain('Export PDF');
    expect(fixture.nativeElement.querySelector('app-markdown-viewer')).not.toBeNull();
    expect(text).toContain('Sign in');
    expect(
      (
        fixture.nativeElement.querySelector(
          '[data-testid="managed-share-save-copy"]',
        ) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="managed-share-save-hint"]'),
    ).not.toBeNull();
  });

  it('prompts for the passcode, rejects a wrong one and decrypts with the right one', async () => {
    const passcode = 'correct horse battery';
    const encrypted = await encryptManagedShare(
      {
        title: 'Protected managed notes',
        filename: 'protected.md',
        language: 'markdown',
        markdown: 'Confidential **content** from a managed share.',
      },
      passcode,
    );
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const { fixture } = await setup(false, async () => toPublicShare(encrypted));
    await waitFor(
      () =>
        fixture.nativeElement.querySelector('[data-testid="managed-share-unlock-form"]') !== null,
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain(
      'This shared document is passcode protected',
    );

    const input = fixture.nativeElement.querySelector(
      '[data-testid="managed-share-passcode-input"]',
    ) as HTMLInputElement;
    input.value = 'wrong passcode 123';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '[data-testid="managed-share-unlock-form"]',
      ) as HTMLFormElement
    ).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(() =>
      (fixture.nativeElement.textContent as string).includes('Incorrect passcode'),
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="managed-share-title"]')).toBeNull();

    const retry = fixture.nativeElement.querySelector(
      '[data-testid="managed-share-passcode-input"]',
    ) as HTMLInputElement;
    retry.value = passcode;
    retry.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '[data-testid="managed-share-unlock-form"]',
      ) as HTMLFormElement
    ).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="managed-share-title"]') !== null,
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain('Confidential');
    expect(fixture.nativeElement.textContent as string).toContain('content');
    expect(fixture.nativeElement.textContent as string).not.toContain('Incorrect passcode');
  });

  it('shows an error when the URL fragment key is missing', async () => {
    const encrypted = await encryptManagedShare({
      title: 'No key',
      filename: 'nokey.md',
      language: 'markdown',
      markdown: 'Body',
    });
    globalThis.location.hash = '';
    const { fixture, getPublicShare } = await setup(false, async () => toPublicShare(encrypted));
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="managed-share-error"]') !== null,
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain('decryption key');
    expect(getPublicShare).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[data-testid="managed-share-preview"]')).toBeNull();
  });

  it('shows a friendly error when the share is not found, expired or revoked', async () => {
    const encrypted = await encryptManagedShare({
      title: 'Gone',
      filename: 'gone.md',
      language: 'markdown',
      markdown: 'Body',
    });
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const { fixture } = await setup(false, async () => {
      throw new ApiError(404, 'share_not_found', 'Share not found.');
    });
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="managed-share-error"]') !== null,
    );
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Unable to open this shared document');
    expect(text).toContain('not found');
    expect(text).toContain('expired');
    expect(text).toContain('revoked');
    expect(fixture.nativeElement.querySelector('[data-testid="managed-share-preview"]')).toBeNull();
  });

  it('saves an encrypted copy through VaultItemsService only when signed in and unlocked', async () => {
    const encrypted = await encryptManagedShare({
      title: 'Saved shared note',
      filename: 'saved-shared.md',
      language: 'markdown',
      markdown: 'Copy me into my encrypted vault.',
    });
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const { fixture, createNote } = await setup(true, async () => toPublicShare(encrypted));
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="managed-share-save-copy"]') !== null,
    );
    fixture.detectChanges();

    const save = fixture.nativeElement.querySelector(
      '[data-testid="managed-share-save-copy"]',
    ) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    save.click();
    await waitFor(() => createNote.mock.calls.length === 1);
    await waitFor(() =>
      (fixture.nativeElement.textContent as string).includes('Saved an encrypted copy'),
    );
    fixture.detectChanges();

    expect(createNote).toHaveBeenCalledWith({
      title: 'Saved shared note',
      markdown: 'Copy me into my encrypted vault.',
      tags: [],
      pinned: false,
      attachments: [],
      folder: '',
      filename: 'saved-shared.md',
      language: 'markdown',
      versions: [],
    });
    expect(fixture.nativeElement.textContent as string).toContain('Open in File Studio');
  });

  it('renders HTML/code as text and independently requires auth and an unlocked vault to save', async () => {
    const encrypted = await encryptManagedShare({
      title: 'Code',
      filename: 'code.html',
      language: 'html',
      markdown: '<img src=x onerror=alert(1)><script>alert(2)</script>',
    });
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const env = await setup(true, async () => toPublicShare(encrypted));
    await waitFor(() => env.fixture.componentInstance['snapshot']() !== null);
    env.lock();
    env.fixture.detectChanges();
    expect(env.fixture.nativeElement.querySelector('pre code')?.textContent).toContain('<script>');
    expect(env.fixture.nativeElement.querySelector('img, script')).toBeNull();
    expect(
      env.fixture.nativeElement.querySelector('[data-testid="managed-share-save-copy"]').disabled,
    ).toBe(true);
    await env.fixture.componentInstance['saveCopy']();
    expect(env.createNote).not.toHaveBeenCalled();
    env.unlocked.set(true);
    env.status.set('unauthenticated');
    await env.fixture.componentInstance['saveCopy']();
    expect(env.createNote).not.toHaveBeenCalled();
  });

  it('drops old public responses on route changes and clears an already rendered payload', async () => {
    const encrypted = await encryptManagedShare({
      title: 'Old route',
      filename: 'old.md',
      language: 'markdown',
      markdown: 'Old secret content',
    });
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const pending = deferred<PublicShare>();
    const env = await setup(false, () => pending.promise);
    env.fragment.next(null);
    pending.resolve(toPublicShare(encrypted));
    await pending.promise;
    await Promise.resolve();
    env.fixture.detectChanges();
    expect(env.fixture.componentInstance['snapshot']()).toBeNull();
    expect(env.fixture.nativeElement.textContent).not.toContain('Old secret content');
    env.getPublicShare.mockResolvedValue(toPublicShare(encrypted));
    env.fragment.next(`k=${encrypted.fragmentKey}`);
    await waitFor(() => env.fixture.componentInstance['snapshot']() !== null);
    env.params.next(convertToParamMap({ slug: '' }));
    expect(env.fixture.componentInstance['snapshot']()).toBeNull();
  });

  it('does not reveal a protected payload when navigation interrupts passcode decryption', async () => {
    const encrypted = await encryptManagedShare(
      {
        title: 'Protected',
        filename: 'secret.md',
        language: 'markdown',
        markdown: 'Old protected payload',
      },
      'correct passphrase',
    );
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const env = await setup(false, async () => toPublicShare(encrypted));
    await waitFor(() => env.fixture.componentInstance['requiresPasscode']());
    env.fixture.componentInstance['passcode'].set('correct passphrase');
    const unlocking = env.fixture.componentInstance['unlock']();
    env.fragment.next(null);
    await unlocking;
    expect(env.fixture.componentInstance['snapshot']()).toBeNull();
    expect(env.fixture.componentInstance['passcode']()).toBe('');
    expect(env.fixture.componentInstance['decrypting']()).toBe(false);
  });

  it('does not restore a payload after destruction or show a stale save after locking', async () => {
    const encrypted = await encryptManagedShare({
      title: 'Late',
      filename: 'late.md',
      language: 'markdown',
      markdown: 'Late payload',
    });
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const env = await setup(true, async () => toPublicShare(encrypted));
    await waitFor(() => env.fixture.componentInstance['snapshot']() !== null);
    const saved = deferred<{ id: string }>();
    env.createNote.mockImplementation(() => saved.promise);
    const saving = env.fixture.componentInstance['saveCopy']();
    env.lock();
    saved.resolve({ id: 'late-id' });
    await saving;
    expect(env.fixture.componentInstance['savedId']()).toBeNull();
    expect(env.fixture.componentInstance['notice']()).toBeNull();
    const pending = deferred<PublicShare>();
    env.getPublicShare.mockImplementation(() => pending.promise);
    env.params.next(convertToParamMap({ slug: 'late' }));
    env.fixture.destroy();
    pending.resolve(toPublicShare(encrypted));
    await pending.promise;
    await Promise.resolve();
    expect(env.fixture.componentInstance['snapshot']()).toBeNull();
    expect(env.fixture.componentInstance['fragmentKey']()).toBeNull();
  });

  it('drops protected decryption results when a vault lock interrupts the attempt', async () => {
    const encrypted = await encryptManagedShare(
      { title: 'Lock race', filename: 'lock.md', language: 'markdown', markdown: 'Protected body' },
      'correct passphrase',
    );
    globalThis.location.hash = `#k=${encrypted.fragmentKey}`;
    const env = await setup(true, async () => toPublicShare(encrypted));
    await waitFor(() => env.fixture.componentInstance['requiresPasscode']());
    env.fixture.componentInstance['passcode'].set('correct passphrase');
    const unlocking = env.fixture.componentInstance['unlock']();
    env.lock();
    await unlocking;
    expect(env.fixture.componentInstance['snapshot']()).toBeNull();
    expect(env.fixture.componentInstance['passcode']()).toBe('');
    expect(env.fixture.componentInstance['decrypting']()).toBe(false);
  });
});
