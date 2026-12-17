import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError } from '@workdesk/api-client';
import {
  LucideCloud,
  LucideCloudOff,
  LucideFileText,
  LucideInfo,
  LucideKeyRound,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideSave,
  LucideShieldCheck,
  LucideTrash,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import type { LocalItemRecord } from '../../core/local-store.service';
import { SyncEngineService } from '../../core/sync-engine.service';
import { VaultCryptoService } from '../../core/vault-crypto.service';
import { VaultSessionService } from '../../core/vault-session.service';

interface DecryptedItem {
  readonly id: string;
  readonly itemType: string;
  readonly title: string;
  readonly body: string;
  readonly envelopeJson: string;
  readonly updatedAt: string;
  readonly revision: number;
  readonly unreadable: boolean;
}

function fieldValue(event: Event): string {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return target.value;
  }
  return '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Component({
  selector: 'app-synced-vault',
  imports: [
    RouterLink,
    LucideCloud,
    LucideCloudOff,
    LucideFileText,
    LucideInfo,
    LucideKeyRound,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideSave,
    LucideShieldCheck,
    LucideTrash,
  ],
  templateUrl: './synced-vault.html',
})
export class SyncedVault {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly syncEngine = inject(SyncEngineService);
  private readonly crypto = inject(VaultCryptoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly authStatus = this.auth.status;
  protected readonly user = this.auth.user;
  protected readonly unlocked = this.vaultSession.unlocked;
  protected readonly vaultBusy = this.vaultSession.busy;
  protected readonly vaultError = this.vaultSession.error;
  protected readonly bootstrapRequired = this.vaultSession.bootstrapRequired;

  protected readonly syncing = this.syncEngine.syncing;
  protected readonly pendingCount = this.syncEngine.pendingCount;
  protected readonly lastSyncedAt = this.syncEngine.lastSyncedAt;
  protected readonly conflicts = this.syncEngine.conflicts;
  protected readonly syncError = this.syncEngine.error;

  protected readonly passphrase = signal('');
  protected readonly items = signal<readonly DecryptedItem[]>([]);
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftTitle = signal('');
  protected readonly draftBody = signal('');
  protected readonly draftType = signal<'note' | 'secret'>('note');
  protected readonly itemBusy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly error = computed(
    () => this.localError() ?? this.syncError() ?? this.vaultError(),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.passphrase.set('');
    });
    if (this.vaultSession.unlocked() && this.auth.user() !== null) {
      void this.loadItems();
    }
  }

  protected onPassphraseInput(event: Event): void {
    this.passphrase.set(fieldValue(event));
  }

  protected onDraftTitleInput(event: Event): void {
    this.draftTitle.set(fieldValue(event));
  }

  protected onDraftBodyInput(event: Event): void {
    this.draftBody.set(fieldValue(event));
  }

  protected onDraftTypeChange(event: Event): void {
    this.draftType.set(fieldValue(event) === 'secret' ? 'secret' : 'note');
  }

  protected async createVault(): Promise<void> {
    if (this.vaultBusy()) return;
    this.localError.set(null);
    this.notice.set(null);
    const passphrase = this.passphrase();
    if (passphrase.length === 0) {
      this.localError.set('Enter a vault passphrase.');
      return;
    }
    const created = await this.vaultSession.bootstrap(passphrase);
    if (created) {
      this.passphrase.set('');
      this.notice.set('Vault created. Only the wrapped master key was uploaded.');
      await this.loadItems();
    }
  }

  protected async unlockVault(): Promise<void> {
    if (this.vaultBusy()) return;
    this.localError.set(null);
    this.notice.set(null);
    const passphrase = this.passphrase();
    if (passphrase.length === 0) {
      this.localError.set('Enter your vault passphrase.');
      return;
    }
    const unlocked = await this.vaultSession.unlock(passphrase);
    if (unlocked) {
      this.passphrase.set('');
      this.notice.set('Vault unlocked in memory.');
      await this.loadItems();
    }
  }

  protected lockVault(): void {
    this.vaultSession.lock();
    this.items.set([]);
    this.resetEditor();
    this.localError.set(null);
    this.notice.set('Vault locked and master key zeroed.');
  }

  protected async syncNow(): Promise<void> {
    if (this.syncing() || !this.vaultSession.unlocked()) return;
    this.localError.set(null);
    this.notice.set(null);
    try {
      await this.syncEngine.syncNow();
      await this.loadItems();
      if (this.syncError() === null) this.notice.set('Sync complete.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    }
  }

  protected editItem(item: DecryptedItem): void {
    if (item.unreadable) return;
    this.editingId.set(item.id);
    this.draftTitle.set(item.title);
    this.draftBody.set(item.body);
    this.draftType.set(item.itemType === 'secret' ? 'secret' : 'note');
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelEdit(): void {
    this.resetEditor();
  }

  protected async saveItem(): Promise<void> {
    if (this.itemBusy()) return;
    if (!this.vaultSession.unlocked()) {
      this.localError.set('Unlock the synced vault first.');
      return;
    }
    this.itemBusy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    const itemId = this.editingId() ?? globalThis.crypto.randomUUID();
    const plaintext = new TextEncoder().encode(
      JSON.stringify({ title: this.draftTitle().trim(), body: this.draftBody() }),
    );
    try {
      const envelopeJson = await this.vaultSession.encryptRecord(plaintext, itemId);
      await this.syncEngine.queueMutation({
        id: itemId,
        itemType: this.draftType(),
        envelopeJson,
      });
      this.resetEditor();
      this.notice.set('Encrypted note saved locally. Sync to upload ciphertext.');
      await this.loadItems();
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.crypto.zeroBytes(plaintext);
      this.itemBusy.set(false);
    }
  }

  protected async deleteItem(item: DecryptedItem): Promise<void> {
    if (this.itemBusy()) return;
    if (!this.vaultSession.unlocked()) {
      this.localError.set('Unlock the synced vault first.');
      return;
    }
    this.itemBusy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      await this.syncEngine.queueMutation({
        id: item.id,
        itemType: item.itemType,
        envelopeJson: item.envelopeJson,
        deleted: true,
      });
      if (this.editingId() === item.id) this.resetEditor();
      this.notice.set('Deletion queued locally as an encrypted tombstone.');
      await this.loadItems();
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.itemBusy.set(false);
    }
  }

  protected async resolveKeepServer(id: string): Promise<void> {
    this.localError.set(null);
    try {
      await this.syncEngine.resolveConflictKeepServer(id);
      await this.loadItems();
      this.notice.set('Kept the server version of the conflicted item.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    }
  }

  protected async resolveOverwriteLocal(id: string): Promise<void> {
    this.localError.set(null);
    try {
      await this.syncEngine.resolveConflictOverwriteLocal(id);
      await this.loadItems();
      this.notice.set('Local version queued to overwrite the server version.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    }
  }

  private async loadItems(): Promise<void> {
    if (!this.vaultSession.unlocked()) {
      this.items.set([]);
      return;
    }
    try {
      await this.syncEngine.loadLocalState();
      const activeRows = this.syncEngine.items().filter((item) => item.deletedAt === null);
      const decrypted: DecryptedItem[] = [];
      for (const row of activeRows) {
        decrypted.push(await this.decryptItem(row));
      }
      this.items.set(decrypted);
    } catch (error) {
      this.localError.set(this.describeError(error));
    }
  }

  private async decryptItem(row: LocalItemRecord): Promise<DecryptedItem> {
    let plaintext: Uint8Array | null = null;
    try {
      plaintext = await this.vaultSession.decryptRecord(row.envelopeJson, row.id);
      const text = new TextDecoder().decode(plaintext);
      try {
        const parsed: unknown = JSON.parse(text);
        if (
          isRecord(parsed) &&
          typeof parsed['title'] === 'string' &&
          typeof parsed['body'] === 'string'
        ) {
          return {
            id: row.id,
            itemType: row.itemType,
            title: parsed['title'],
            body: parsed['body'],
            envelopeJson: row.envelopeJson,
            updatedAt: row.updatedAt,
            revision: row.revision,
            unreadable: false,
          };
        }
      } catch {
        // Fall through to the plain-text fallback below.
      }
      return {
        id: row.id,
        itemType: row.itemType,
        title: 'Untitled note',
        body: text,
        envelopeJson: row.envelopeJson,
        updatedAt: row.updatedAt,
        revision: row.revision,
        unreadable: false,
      };
    } catch {
      return {
        id: row.id,
        itemType: row.itemType,
        title: 'Unreadable item',
        body: '',
        envelopeJson: row.envelopeJson,
        updatedAt: row.updatedAt,
        revision: row.revision,
        unreadable: true,
      };
    } finally {
      if (plaintext !== null) this.crypto.zeroBytes(plaintext);
    }
  }

  private resetEditor(): void {
    this.editingId.set(null);
    this.draftTitle.set('');
    this.draftBody.set('');
    this.draftType.set('note');
  }

  private describeError(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 401) return 'Your session expired. Sign in again.';
      return 'The sync request failed. Please try again.';
    }
    if (error instanceof Error && error.message === 'Vault is locked.') return error.message;
    return 'The vault operation failed.';
  }
}
