import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CreateShareInput, ShareMetadata, UpdateShareInput } from '@workdesk/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from '../core/api-client';
import { AuthService } from '../core/auth.service';
import { decryptManagedShare, parseManagedShareKey } from '../core/managed-share';
import { ManagedShareSessionStore } from '../core/managed-share-session.store';
import { decodeSnapshotShare } from '../core/snapshot-share';
import { VaultSessionService } from '../core/vault-session.service';
import { SnapshotShareDialog } from './snapshot-share-dialog';

const PAYLOAD = {
  title: 'Synthetic share',
  filename: 'sample.md',
  markdown: '# Synthetic content',
  language: 'markdown',
};
const DOCUMENT_ID = 'note-1';
const PASSCODE = 'correct passcode';

function metadata(hasPasscode = false): ShareMetadata {
  return {
    slug: 'synthetic-slug',
    hasPasscode,
    expiresAt: null,
    createdAt: '2026-12-18T00:00:00Z',
    updatedAt: '2026-12-18T00:00:00Z',
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function waitUntil(check: () => boolean, timeoutMs = 2000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs)
      throw new Error('Timed out waiting for share dialog state.');
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
}

async function setup(authenticated = true) {
  const status = signal<'authenticated' | 'unauthenticated'>(
    authenticated ? 'authenticated' : 'unauthenticated',
  );
  const user = signal(authenticated ? { id: 'user-1', deviceId: 'device-1' } : null);
  const unlocked = signal(authenticated);
  const lockListeners = new Set<() => void>();
  const sessionListeners = new Set<() => void>();
  const createShare = vi.fn(async (token: string, input: CreateShareInput) => {
    expect(token).toBe('token');
    return metadata(input.hasPasscode);
  });
  const updateShare = vi.fn(async (token: string, slug: string, input: UpdateShareInput) => {
    expect(token).toBe('token');
    expect(slug).toBe('synthetic-slug');
    return metadata(input.hasPasscode);
  });
  const deleteShare = vi.fn(async (token: string, slug: string) => {
    expect(token).toBe('token');
    expect(slug).toBe('synthetic-slug');
  });
  const listShares = vi.fn(async (): Promise<readonly ShareMetadata[]> => []);
  const withAuth = vi.fn(async <T>(request: (token: string) => Promise<T>): Promise<T> =>
    request('token'),
  );
  await TestBed.configureTestingModule({
    imports: [SnapshotShareDialog],
    providers: [
      provideRouter([]),
      { provide: API_CLIENT, useValue: { createShare, updateShare, deleteShare, listShares } },
      {
        provide: AuthService,
        useValue: {
          status,
          user,
          initialize: async () => undefined,
          withAuth,
          onSessionCleared: (listener: () => void) => {
            sessionListeners.add(listener);
            return () => {
              sessionListeners.delete(listener);
            };
          },
        },
      },
      {
        provide: VaultSessionService,
        useValue: {
          unlocked,
          onLock: (listener: () => void) => {
            lockListeners.add(listener);
            return () => {
              lockListeners.delete(listener);
            };
          },
        },
      },
    ],
  }).compileComponents();
  const createDialog = async (documentId: string | null = DOCUMENT_ID) => {
    const nextFixture = TestBed.createComponent(SnapshotShareDialog);
    for (const [key, value] of Object.entries(PAYLOAD)) {
      nextFixture.componentRef.setInput(key, value);
    }
    nextFixture.componentRef.setInput('documentId', documentId);
    nextFixture.detectChanges();
    await nextFixture.whenStable();
    return nextFixture;
  };
  const fixture = await createDialog();
  return {
    fixture,
    component: fixture.componentInstance,
    createDialog,
    store: TestBed.inject(ManagedShareSessionStore),
    createShare,
    updateShare,
    deleteShare,
    listShares,
    withAuth,
    status,
    user,
    unlocked,
    lock: () => {
      unlocked.set(false);
      for (const listener of [...lockListeners]) listener();
    },
    logout: () => {
      status.set('unauthenticated');
      user.set(null);
      for (const listener of [...sessionListeners]) listener();
    },
  };
}

afterEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

describe('SnapshotShareDialog managed links', () => {
  it('uploads encrypted fields only, keeps keys in the fragment and reuses the link key for Sync Latest', async () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const env = await setup();
    await env.component['generateCloud']();
    const active = env.component['activeLink']();
    expect(active).not.toBeNull();
    const request = env.createShare.mock.calls[0]?.[1];
    expect(request).toBeDefined();
    expect(Object.keys(request ?? {}).sort()).toEqual([
      'algorithm',
      'ciphertext',
      'hasPasscode',
      'iv',
    ]);
    expect(JSON.stringify(request)).not.toContain(PAYLOAD.markdown);
    expect(JSON.stringify(request)).not.toContain(active?.fragmentKey);
    expect(parseManagedShareKey(active?.url ?? '')).toBe(active?.fragmentKey);
    env.fixture.componentRef.setInput('markdown', '# Latest synthetic content');
    await env.component['syncLatest']();
    expect(env.component['activeLink']()?.url).toBe(active?.url);
    const updated = env.updateShare.mock.calls[0]?.[2];
    expect(updated).toBeDefined();
    expect(Object.keys(updated ?? {}).sort()).toEqual([
      'algorithm',
      'ciphertext',
      'hasPasscode',
      'iv',
    ]);
    expect(updated?.iv).not.toBe(request?.iv);
    await expect(
      decryptManagedShare(
        { ciphertext: updated?.ciphertext ?? '', iv: updated?.iv ?? '', hasPasscode: false },
        active?.fragmentKey ?? '',
      ),
    ).resolves.toMatchObject({ markdown: '# Latest synthetic content' });
    expect(storage).not.toHaveBeenCalled();
  });

  it('clears passcodes and prevents a toggle or wrong passcode from downgrading a protected link', async () => {
    const env = await setup();
    env.component['cloudUsePasscode'].set(true);
    env.component['cloudPassphrase'].set(PASSCODE);
    await env.component['generateCloud']();
    expect(env.component['cloudPassphrase']()).toBe('');
    env.component['cloudUsePasscode'].set(false);
    await env.component['syncLatest']();
    expect(env.updateShare).not.toHaveBeenCalled();
    env.component['cloudPassphrase'].set('wrong passcode');
    await env.component['syncLatest']();
    expect(env.updateShare).not.toHaveBeenCalled();
    env.component['cloudPassphrase'].set(PASSCODE);
    await env.component['syncLatest']();
    expect(env.updateShare.mock.calls[0]?.[2].hasPasscode).toBe(true);
    expect(env.component['cloudPassphrase']()).toBe('');
    expect(JSON.stringify(env.createShare.mock.calls)).not.toContain(PASSCODE);
    expect(JSON.stringify(env.updateShare.mock.calls)).not.toContain(PASSCODE);
  });

  it('discards pending list responses after revoke and clears the active fragment key', async () => {
    const env = await setup();
    await env.component['generateCloud']();
    const pending = deferred<readonly ShareMetadata[]>();
    env.listShares.mockImplementation(() => pending.promise);
    const listing = env.component['loadShares']();
    await env.component['revokeActive']();
    pending.resolve([metadata()]);
    await listing;
    expect(env.deleteShare).toHaveBeenCalledWith('token', 'synthetic-slug');
    expect(env.component['shares']()).toEqual([]);
    expect(env.component['activeLink']()).toBeNull();
    expect(env.component['cloudQrDataUrl']()).toBeNull();
    expect(env.store.get('synthetic-slug')).toBeNull();
  });

  it('restores the in-memory session key after dialog close and reuses it for Sync Latest', async () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const env = await setup();
    await env.component['generateCloud']();
    const created = env.component['activeLink']();
    expect(created).not.toBeNull();
    env.fixture.destroy();

    env.listShares.mockResolvedValue([metadata(false)]);
    const reopened = await env.createDialog();
    await waitUntil(() => reopened.componentInstance['activeLink']() !== null);
    const restored = reopened.componentInstance['activeLink']();
    expect(restored?.slug).toBe(created?.slug);
    expect(restored?.fragmentKey).toBe(created?.fragmentKey);
    expect(restored?.url).toBe(created?.url);

    reopened.componentRef.setInput('markdown', '# Edited after reopen');
    await reopened.componentInstance['syncLatest']();
    expect(env.updateShare).toHaveBeenCalledTimes(1);
    const updated = env.updateShare.mock.calls[0]?.[2];
    expect(updated?.hasPasscode).toBe(false);
    await expect(
      decryptManagedShare(
        { ciphertext: updated?.ciphertext ?? '', iv: updated?.iv ?? '', hasPasscode: false },
        restored?.fragmentKey ?? '',
      ),
    ).resolves.toMatchObject({ markdown: '# Edited after reopen' });
    expect(reopened.componentInstance['activeLink']()?.url).toBe(created?.url);
    expect(storage).not.toHaveBeenCalled();
    reopened.destroy();
  });

  it('restores a protected session share after reopen and still requires its passcode', async () => {
    const env = await setup();
    env.component['cloudUsePasscode'].set(true);
    env.component['cloudPassphrase'].set(PASSCODE);
    await env.component['generateCloud']();
    env.fixture.destroy();

    env.listShares.mockResolvedValue([metadata(true)]);
    const reopened = await env.createDialog();
    await waitUntil(() => reopened.componentInstance['activeLink']() !== null);
    const restored = reopened.componentInstance['activeLink']();
    expect(restored?.hasPasscode).toBe(true);

    reopened.componentRef.setInput('markdown', '# Protected edit after reopen');
    await reopened.componentInstance['syncLatest']();
    expect(env.updateShare).not.toHaveBeenCalled();
    expect(reopened.componentInstance['cloudError']()).toContain('Passcode must be at least');

    reopened.componentInstance['cloudPassphrase'].set(PASSCODE);
    await reopened.componentInstance['syncLatest']();
    expect(env.updateShare).toHaveBeenCalledTimes(1);
    const updated = env.updateShare.mock.calls[0]?.[2];
    await expect(
      decryptManagedShare(
        {
          ciphertext: updated?.ciphertext ?? '',
          iv: updated?.iv ?? '',
          hasPasscode: updated?.hasPasscode ?? false,
        },
        restored?.fragmentKey ?? '',
        PASSCODE,
      ),
    ).resolves.toMatchObject({ markdown: '# Protected edit after reopen' });
    reopened.destroy();
  });

  it('does not restore a remembered share for a different document with the same title or filename', async () => {
    const env = await setup();
    await env.component['generateCloud']();
    expect(env.component['activeLink']()).not.toBeNull();
    env.fixture.destroy();

    env.listShares.mockResolvedValue([metadata(false)]);
    const otherDocument = await env.createDialog('note-2');
    await waitUntil(
      () =>
        otherDocument.componentInstance['shares']().length === 1 &&
        !otherDocument.componentInstance['sharesLoading'](),
    );
    expect(otherDocument.componentInstance['activeLink']()).toBeNull();
    expect(env.store.get('synthetic-slug')).not.toBeNull();
    otherDocument.destroy();
  });

  it('does not restore a session key for unsaved documents', async () => {
    const env = await setup();
    await env.component['generateCloud']();
    env.fixture.destroy();

    env.listShares.mockResolvedValue([metadata(false)]);
    const unsaved = await env.createDialog(null);
    await waitUntil(
      () =>
        unsaved.componentInstance['shares']().length === 1 &&
        !unsaved.componentInstance['sharesLoading'](),
    );
    expect(unsaved.componentInstance['activeLink']()).toBeNull();
    unsaved.destroy();
  });

  it.each(['lock', 'logout'] as const)(
    'does not restore a session key after dialog close followed by %s',
    async (action) => {
      const env = await setup();
      await env.component['generateCloud']();
      expect(env.store.get('synthetic-slug')).not.toBeNull();
      env.fixture.destroy();
      if (action === 'lock') env.lock();
      else env.logout();

      env.listShares.mockResolvedValue([metadata(false)]);
      const before = env.listShares.mock.calls.length;
      const reopened = await env.createDialog();
      if (action === 'lock') {
        await waitUntil(
          () =>
            env.listShares.mock.calls.length > before &&
            reopened.componentInstance['shares']().length === 1 &&
            !reopened.componentInstance['sharesLoading'](),
        );
      } else {
        await new Promise<void>((resolve) => setTimeout(resolve, 20));
      }
      expect(reopened.componentInstance['activeLink']()).toBeNull();
      expect(env.store.get('synthetic-slug')).toBeNull();
      reopened.destroy();
    },
  );

  it('does not upload after lock interrupts encryption or an auth retry', async () => {
    const env = await setup();
    env.component['cloudUsePasscode'].set(true);
    env.component['cloudPassphrase'].set(PASSCODE);
    const generating = env.component['generateCloud']();
    env.lock();
    await generating;
    expect(env.createShare).not.toHaveBeenCalled();
    expect(env.component['cloudPassphrase']()).toBe('');
    expect(env.component['activeLink']()).toBeNull();
    env.unlocked.set(true);
    env.component['cloudUsePasscode'].set(false);
    env.withAuth.mockImplementation(async (request) => {
      env.lock();
      return request('token');
    });
    await env.component['generateCloud']();
    expect(env.createShare).not.toHaveBeenCalled();
  });

  it.each(['close', 'destroy', 'logout'] as const)(
    'discards late upload results after %s',
    async (action) => {
      const env = await setup();
      const pending = deferred<ShareMetadata>();
      const entered = deferred<undefined>();
      env.createShare.mockImplementation(() => {
        entered.resolve(undefined);
        return pending.promise;
      });
      const generating = env.component['generateCloud']();
      await entered.promise;
      if (action === 'close') env.component['close']();
      if (action === 'destroy') env.fixture.destroy();
      if (action === 'logout') env.logout();
      pending.resolve(metadata());
      await generating;
      expect(env.component['activeLink']()).toBeNull();
      expect(env.component['shares']()).toEqual([]);
      expect(env.component['cloudNotice']()).toBeNull();
      expect(env.component['cloudAction']()).toBeNull();
    },
  );

  it('retains the offline Phase15 snapshot flow without authentication or API calls', async () => {
    const env = await setup(false);
    env.component['selectTab']('offline');
    await env.component['generate']();
    const url = env.component['shareUrl']();
    expect(url).toContain('/share#v1=');
    await expect(decodeSnapshotShare(url ?? '')).resolves.toEqual(PAYLOAD);
    expect(env.createShare).not.toHaveBeenCalled();
    expect(env.listShares).not.toHaveBeenCalled();
    env.component['close']();
    expect(env.component['shareUrl']()).toBeNull();
  });

  it('does not restore an offline link after password edits or closing during encryption', async () => {
    const env = await setup(false);
    env.component['usePassword'].set(true);
    env.component['passphrase'].set(PASSCODE);
    const generating = env.component['generate']();
    env.component['updatePassphrase'](new Event('input'));
    await generating;
    expect(env.component['shareUrl']()).toBeNull();
    expect(env.component['busy']()).toBe(false);
    env.component['passphrase'].set(PASSCODE);
    const closing = env.component['generate']();
    env.component['close']();
    await closing;
    expect(env.component['shareUrl']()).toBeNull();
    expect(env.component['passphrase']()).toBe('');
  });
});
