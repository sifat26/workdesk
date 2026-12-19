import { DestroyRef, Injectable, effect, inject } from '@angular/core';
import { AuthService } from './auth.service';
import type { ManagedShareEncryptedPayload } from './managed-share';
import { VaultSessionService } from './vault-session.service';

export interface ManagedShareSessionEntry {
  readonly fragmentKey: string;
  readonly hasPasscode: boolean;
  readonly encrypted: ManagedShareEncryptedPayload;
  readonly documentId: string | null;
  readonly filename: string;
  readonly title: string;
}

@Injectable({ providedIn: 'root' })
export class ManagedShareSessionStore {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly entriesBySlug = new Map<string, ManagedShareSessionEntry>();
  private observedIdentity = this.identity();

  constructor() {
    const removeLock = this.vaultSession.onLock(() => this.clear());
    const removeSession = this.auth.onSessionCleared(() => this.clear());
    this.destroyRef.onDestroy(() => {
      this.clear();
      removeLock();
      removeSession();
    });
    effect(() => {
      const identity = this.identity();
      if (identity === this.observedIdentity) return;
      this.observedIdentity = identity;
      this.clear();
    });
  }

  remember(slug: string, entry: ManagedShareSessionEntry): void {
    if (slug.length === 0 || entry.fragmentKey.length === 0) return;
    this.entriesBySlug.set(slug, entry);
  }

  get(slug: string): ManagedShareSessionEntry | null {
    return this.entriesBySlug.get(slug) ?? null;
  }

  list(): readonly [string, ManagedShareSessionEntry][] {
    return [...this.entriesBySlug.entries()];
  }

  forget(slug: string): void {
    this.entriesBySlug.delete(slug);
  }

  clear(): void {
    this.entriesBySlug.clear();
  }

  private identity(): string {
    const user = this.auth.user();
    return `${this.auth.status()}:${user?.id ?? ''}:${user?.deviceId ?? ''}`;
  }
}
