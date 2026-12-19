import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CryptoError, type EncryptedEnvelope, type EnvelopeContext } from '@workdesk/crypto';
import {
  LucideCheck,
  LucideCloud,
  LucideCopy,
  LucideFileText,
  LucideInfo,
  LucideKeyRound,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucideRotateCcw,
  LucideShieldCheck,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { VaultCryptoService } from '../../core/vault-crypto.service';
import { SyncedVault } from './synced-vault';

const SANDBOX_CONTEXT: EnvelopeContext = Object.freeze({
  vaultId: 'local-sandbox',
  objectId: 'sample-secret-note',
  keyId: 'sandbox-key-1',
  epoch: 1,
  revision: 1,
});

const SAMPLE_NOTE = 'Synthetic sample secret for the WorkDesk local vault sandbox.';

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target.value;
  }
  return '';
}

@Component({
  selector: 'app-vault-page',
  imports: [
    SyncedVault,
    LucideCheck,
    LucideCloud,
    LucideCopy,
    LucideFileText,
    LucideInfo,
    LucideKeyRound,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucideRotateCcw,
    LucideShieldCheck,
  ],
  templateUrl: './vault.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VaultPage {
  private readonly crypto = inject(VaultCryptoService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  private salt: Uint8Array | null = null;
  private key: Uint8Array | null = null;
  private copyResetTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly selectedMode = signal<'local' | 'synced' | null>(null);

  protected readonly authStatus = this.auth.status;
  protected readonly mode = computed<'local' | 'synced'>(
    () => this.selectedMode() ?? (this.auth.status() === 'authenticated' ? 'synced' : 'local'),
  );

  protected readonly kdf = this.crypto.interactiveKdf;
  protected readonly kdfMemMiB = this.crypto.interactiveKdf.memlimit / (1024 * 1024);
  protected readonly context = SANDBOX_CONTEXT;

  protected readonly passphrase = signal('');
  protected readonly noteDraft = signal(SAMPLE_NOTE);
  protected readonly decryptedNote = signal('');
  protected readonly envelope = signal<EncryptedEnvelope | null>(null);
  protected readonly unlocked = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly copied = signal(false);

  protected readonly hasEnvelope = computed(() => this.envelope() !== null);
  protected readonly envelopeJson = computed(() => {
    const value = this.envelope();
    return value === null ? '' : JSON.stringify(value, null, 2);
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearCopyTimer();
      this.zeroSensitive();
    });
  }

  protected setMode(mode: 'local' | 'synced'): void {
    this.selectedMode.set(mode);
  }

  protected onPassphraseInput(event: Event): void {
    this.passphrase.set(fieldValue(event));
  }

  protected onNoteDraftInput(event: Event): void {
    this.noteDraft.set(fieldValue(event));
  }

  protected onDecryptedNoteInput(event: Event): void {
    this.decryptedNote.set(fieldValue(event));
  }

  protected async createSandbox(): Promise<void> {
    if (this.busy()) return;
    const passphrase = this.passphrase();
    if (passphrase.length === 0) {
      this.error.set('Enter a temporary local passphrase first.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    let salt: Uint8Array | null = null;
    let key: Uint8Array | null = null;
    let plaintext: Uint8Array | null = null;
    try {
      salt = await this.crypto.generateSalt();
      key = await this.crypto.deriveWrappingKey(passphrase, salt);
      plaintext = new TextEncoder().encode(this.noteDraft());
      const envelope = await this.crypto.encryptEnvelope(
        plaintext,
        key,
        'vault-record',
        SANDBOX_CONTEXT,
      );
      this.zeroKey();
      this.salt = salt;
      salt = null;
      this.key = key;
      key = null;
      this.envelope.set(envelope);
      this.decryptedNote.set(this.noteDraft());
      this.unlocked.set(true);
      this.passphrase.set('');
      this.notice.set('Sandbox encrypted locally with Argon2id13 + XChaCha20-Poly1305-IETF.');
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      if (salt !== null) this.crypto.zeroBytes(salt);
      if (key !== null) this.crypto.zeroBytes(key);
      if (plaintext !== null) this.crypto.zeroBytes(plaintext);
      this.busy.set(false);
    }
  }

  protected async unlock(): Promise<void> {
    if (this.busy()) return;
    const envelope = this.envelope();
    const salt = this.salt;
    if (envelope === null || salt === null) {
      this.error.set('Create a sandbox before unlocking.');
      return;
    }
    const passphrase = this.passphrase();
    if (passphrase.length === 0) {
      this.error.set('Enter the passphrase to unlock the sandbox.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    let candidateKey: Uint8Array | null = null;
    let plaintext: Uint8Array | null = null;
    try {
      candidateKey = await this.crypto.deriveWrappingKey(passphrase, salt);
      plaintext = await this.crypto.decryptEnvelope(
        envelope,
        candidateKey,
        'vault-record',
        SANDBOX_CONTEXT,
      );
      this.zeroKey();
      this.key = candidateKey;
      candidateKey = null;
      this.decryptedNote.set(new TextDecoder().decode(plaintext));
      this.unlocked.set(true);
      this.passphrase.set('');
      this.notice.set('Envelope authenticated and decrypted locally.');
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      if (candidateKey !== null) this.crypto.zeroBytes(candidateKey);
      if (plaintext !== null) this.crypto.zeroBytes(plaintext);
      this.busy.set(false);
    }
  }

  protected async encryptChanges(): Promise<void> {
    if (this.busy()) return;
    const envelope = this.envelope();
    const key = this.key;
    if (envelope === null || key === null) {
      this.error.set('Unlock the sandbox before encrypting changes.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    let plaintext: Uint8Array | null = null;
    try {
      plaintext = new TextEncoder().encode(this.decryptedNote());
      const next = await this.crypto.encryptEnvelope(
        plaintext,
        key,
        'vault-record',
        SANDBOX_CONTEXT,
      );
      this.envelope.set(next);
      this.noteDraft.set(this.decryptedNote());
      this.notice.set('Updated envelope encrypted with a fresh 24-byte nonce.');
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      if (plaintext !== null) this.crypto.zeroBytes(plaintext);
      this.busy.set(false);
    }
  }

  protected lock(): void {
    this.zeroKey();
    this.unlocked.set(false);
    this.decryptedNote.set('');
    this.passphrase.set('');
    this.error.set(null);
    this.clearCopyTimer();
    this.copied.set(false);
    this.notice.set('Sandbox locked. The ciphertext envelope remains available to inspect.');
  }

  protected reset(): void {
    this.zeroSensitive();
    this.envelope.set(null);
    this.decryptedNote.set('');
    this.passphrase.set('');
    this.unlocked.set(false);
    this.error.set(null);
    this.notice.set(null);
    this.clearCopyTimer();
    this.copied.set(false);
  }

  protected async copyCiphertext(): Promise<void> {
    const text = this.envelopeJson();
    if (text === '' || typeof navigator === 'undefined' || navigator.clipboard === undefined) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
      this.clearCopyTimer();
      this.copyResetTimer = globalThis.setTimeout(() => {
        this.copied.set(false);
        this.copyResetTimer = null;
      }, 2000);
    } catch {
      this.copied.set(false);
    }
  }

  private clearCopyTimer(): void {
    if (this.copyResetTimer !== null) {
      globalThis.clearTimeout(this.copyResetTimer);
      this.copyResetTimer = null;
    }
  }

  private zeroKey(): void {
    if (this.key !== null) {
      this.crypto.zeroBytes(this.key);
      this.key = null;
    }
  }

  private zeroSensitive(): void {
    this.zeroKey();
    if (this.salt !== null) {
      this.crypto.zeroBytes(this.salt);
      this.salt = null;
    }
  }

  private describeError(error: unknown): string {
    if (error instanceof CryptoError) {
      switch (error.code) {
        case 'auth_failed':
          return 'Incorrect passphrase or tampered envelope. Decryption was rejected.';
        case 'invalid_input':
          return 'Invalid vault input.';
        case 'invalid_kdf_params':
          return 'Invalid KDF parameters.';
        case 'not_ready':
          return 'The local encryption provider is not ready.';
        case 'unsupported_version':
          return 'Unsupported envelope version or suite.';
      }
    }
    return 'The local encryption operation failed.';
  }
}
