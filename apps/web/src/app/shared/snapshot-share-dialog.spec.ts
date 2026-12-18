import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CreateShareInput, ShareMetadata, UpdateShareInput } from '@workdesk/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from '../core/api-client';
import { AuthService } from '../core/auth.service';
import { decryptManagedShare, parseManagedShareKey } from '../core/managed-share';
import { decodeSnapshotShare } from '../core/snapshot-share';
import { VaultSessionService } from '../core/vault-session.service';
import { SnapshotShareDialog } from './snapshot-share-dialog';

const PAYLOAD = {
  title: 'Synthetic share',
  filename: 'sample.md',
  markdown: '# Synthetic content',
  language: 'markdown',
};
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

async function setup(authenticated = true) {
  const status = signal<'authenticated' | 'unauthenticated'>(
    authenticated ? 'authenticated' : 'unauthenticated',
  );
  const user = signal(authenticated ? { id: 'user-1', deviceId: 'device-1' } : null);
  const unlocked = signal(authenticated);
  let lockListener = vi.fn<() => void>();
  let sessionListener = vi.fn<() => void>();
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
            sessionListener = vi.fn(listener);
            return vi.fn();
          },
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
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(SnapshotShareDialog);
  for (const [key, value] of Object.entries(PAYLOAD)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  await fixture.whenStable();
  return {
    fixture,
    component: fixture.componentInstance,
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
      lockListener();
    },
    logout: () => {
      status.set('unauthenticated');
      user.set(null);
      sessionListener();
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
  });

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
