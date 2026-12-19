import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService, type AuthStatus, type AuthUser } from './auth.service';
import {
  ManagedShareSessionStore,
  type ManagedShareSessionEntry,
} from './managed-share-session.store';
import { VaultSessionService } from './vault-session.service';

const AUTH_USER: AuthUser = {
  id: 'user-1',
  email: 'synthetic@example.test',
  deviceId: 'device-1',
  hasVaultBootstrap: true,
};

const ENTRY: ManagedShareSessionEntry = {
  fragmentKey: 'k'.repeat(43),
  hasPasscode: false,
  encrypted: {
    ciphertext: 'synthetic ciphertext',
    iv: 'synthetic iv',
    hasPasscode: false,
  },
  documentId: 'note-1',
  filename: 'note.md',
  title: 'Synthetic note',
};

function setup() {
  const status = signal<AuthStatus>('authenticated');
  const user = signal<AuthUser | null>(AUTH_USER);
  const sessionListeners = new Set<() => void>();
  const lockListeners = new Set<() => void>();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthService,
        useValue: {
          status: status.asReadonly(),
          user: user.asReadonly(),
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
          onLock: (listener: () => void) => {
            lockListeners.add(listener);
            return () => {
              lockListeners.delete(listener);
            };
          },
        },
      },
    ],
  });
  const store = TestBed.inject(ManagedShareSessionStore);
  return {
    store,
    status,
    user,
    lock: () => {
      for (const listener of [...lockListeners]) listener();
    },
    clearSession: () => {
      for (const listener of [...sessionListeners]) listener();
    },
  };
}

afterEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

describe('ManagedShareSessionStore', () => {
  it('remembers and forgets fragment keys in memory without web storage', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const { store } = setup();

    store.remember('slug-one', ENTRY);

    expect(store.get('slug-one')).toEqual(ENTRY);
    expect(store.list()).toEqual([['slug-one', ENTRY]]);
    expect(setItem).not.toHaveBeenCalled();

    store.forget('slug-one');
    expect(store.get('slug-one')).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('clears remembered keys when the vault locks', () => {
    const { store, lock } = setup();
    store.remember('slug-one', ENTRY);

    lock();

    expect(store.get('slug-one')).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('clears remembered keys on sign-out', () => {
    const { store, status, user, clearSession } = setup();
    store.remember('slug-one', ENTRY);

    status.set('unauthenticated');
    user.set(null);
    clearSession();

    expect(store.get('slug-one')).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('clears remembered keys when the authenticated account changes', () => {
    const { store, user } = setup();
    store.remember('slug-one', ENTRY);

    user.set({ ...AUTH_USER, id: 'user-2', deviceId: 'device-2' });
    TestBed.tick();

    expect(store.get('slug-one')).toBeNull();
    expect(store.list()).toEqual([]);
  });
});
