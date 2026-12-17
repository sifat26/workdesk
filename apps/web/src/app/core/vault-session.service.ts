import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ApiError } from '@workdesk/api-client';
import { CryptoError, type EncryptedEnvelope, type EnvelopeContext } from '@workdesk/crypto';
import { API_CLIENT } from './api-client';
import { AuthService } from './auth.service';
import { decodeBase64Url, encodeBase64Url } from './base64url';
import { VaultCryptoService } from './vault-crypto.service';

const BOOTSTRAP_OBJECT_ID = 'vault-master-key';
const BOOTSTRAP_KEY_ID = 'vault-master-key';
const BOOTSTRAP_EPOCH = 1;
const RECORD_KEY_ID = 'vault-record-key';
const RECORD_EPOCH = 1;
const INVALID_KDF_MESSAGE = 'Invalid vault KDF parameters.';
const INVALID_MASTER_KEY_MESSAGE = 'Invalid vault master key.';
export const AUTOLOCK_STORAGE_KEY = 'workdesk.autolockMinutes';
export const AUTOLOCK_OPTIONS = [0, 5, 15, 30] as const;
export type AutoLockMinutes = (typeof AUTOLOCK_OPTIONS)[number];
export const CLIPBOARD_CLEAR_SECONDS = 20;

export type VaultLockReason = 'manual' | 'auto' | 'session' | null;

function isAutoLockMinutes(value: number): value is AutoLockMinutes {
  return (AUTOLOCK_OPTIONS as readonly number[]).includes(value);
}

function readAutoLockPreference(): AutoLockMinutes {
  try {
    const stored = globalThis.localStorage.getItem(AUTOLOCK_STORAGE_KEY);
    if (stored !== null) {
      const parsed = Number.parseInt(stored, 10);
      if (Number.isInteger(parsed) && isAutoLockMinutes(parsed)) return parsed;
    }
  } catch {
    // localStorage may be unavailable.
  }
  return 15;
}

interface BootstrapParams {
  readonly opslimit: number;
  readonly memlimit: number;
  readonly salt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBootstrapParams(json: string, fallbackSalt: string): BootstrapParams {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw new Error(INVALID_KDF_MESSAGE);
  }
  if (!isRecord(parsed)) throw new Error(INVALID_KDF_MESSAGE);
  if (parsed['algorithm'] !== 'argon2id13') throw new Error(INVALID_KDF_MESSAGE);
  const opslimit = parsed['opslimit'];
  const memlimit = parsed['memlimit'];
  if (
    typeof opslimit !== 'number' ||
    !Number.isSafeInteger(opslimit) ||
    typeof memlimit !== 'number' ||
    !Number.isSafeInteger(memlimit)
  ) {
    throw new Error(INVALID_KDF_MESSAGE);
  }
  const saltValue = parsed['salt'];
  const salt = typeof saltValue === 'string' && saltValue.length > 0 ? saltValue : fallbackSalt;
  return { opslimit, memlimit, salt };
}

@Injectable({ providedIn: 'root' })
export class VaultSessionService {
  private readonly crypto = inject(VaultCryptoService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(API_CLIENT);
  private readonly destroyRef = inject(DestroyRef);

  private masterKey: Uint8Array | null = null;
  private autoLockTimer: ReturnType<typeof setTimeout> | null = null;
  private activityHandler: (() => void) | null = null;
  private clipboardTimeout: ReturnType<typeof setTimeout> | null = null;
  private clipboardInterval: ReturnType<typeof setInterval> | null = null;
  private readonly lockListeners = new Set<() => void>();

  readonly unlocked = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly autolockMinutes = signal<AutoLockMinutes>(readAutoLockPreference());
  readonly clipboardCountdown = signal<number | null>(null);
  readonly clipboardLabel = signal<string | null>(null);
  readonly lockReason = signal<VaultLockReason>(null);
  readonly bootstrapRequired = computed(() => {
    const user = this.auth.user();
    return user !== null && !user.hasVaultBootstrap;
  });

  constructor() {
    this.auth.onSessionCleared(() => {
      this.lockInternal('session');
    });
    this.destroyRef.onDestroy(() => {
      this.clearAutoLock();
      this.clearClipboardTimers();
    });
  }

  getMasterKey(): Uint8Array | null {
    return this.masterKey;
  }

  onLock(listener: () => void): () => void {
    this.lockListeners.add(listener);
    return () => {
      this.lockListeners.delete(listener);
    };
  }

  lock(): void {
    this.lockInternal('manual');
  }

  setAutolockMinutes(minutes: number): void {
    if (!Number.isInteger(minutes) || !isAutoLockMinutes(minutes)) {
      throw new Error('Invalid auto-lock interval.');
    }
    this.autolockMinutes.set(minutes);
    try {
      globalThis.localStorage.setItem(AUTOLOCK_STORAGE_KEY, String(minutes));
    } catch {
      // Preference persistence is best-effort only.
    }
    this.resetAutoLockTimer();
  }

  async copySecret(value: string, label: string): Promise<boolean> {
    if (
      value.length === 0 ||
      typeof navigator === 'undefined' ||
      navigator.clipboard?.writeText === undefined
    ) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return false;
    }
    this.clearClipboardTimers();
    this.clipboardLabel.set(label);
    this.clipboardCountdown.set(CLIPBOARD_CLEAR_SECONDS);
    this.clipboardInterval = globalThis.setInterval(() => {
      const current = this.clipboardCountdown();
      if (current === null) return;
      const next = current - 1;
      if (next <= 0) {
        this.clipboardCountdown.set(0);
        void this.clearClipboard();
      } else {
        this.clipboardCountdown.set(next);
      }
    }, 1000);
    this.clipboardTimeout = globalThis.setTimeout(() => {
      void this.clearClipboard();
    }, CLIPBOARD_CLEAR_SECONDS * 1000);
    return true;
  }

  private lockInternal(reason: VaultLockReason): void {
    if (this.masterKey !== null) {
      this.crypto.zeroBytes(this.masterKey);
      this.masterKey = null;
    }
    this.clearAutoLock();
    this.clearClipboardTimers();
    this.clipboardCountdown.set(null);
    this.clipboardLabel.set(null);
    this.unlocked.set(false);
    this.error.set(null);
    this.lockReason.set(reason);
    for (const listener of this.lockListeners) listener();
  }

  private startAutoLock(): void {
    if (this.activityHandler === null && typeof document !== 'undefined') {
      this.activityHandler = () => {
        this.resetAutoLockTimer();
      };
      document.addEventListener('pointerdown', this.activityHandler, { passive: true });
      document.addEventListener('keydown', this.activityHandler);
    }
    this.resetAutoLockTimer();
  }

  private resetAutoLockTimer(): void {
    if (this.autoLockTimer !== null) {
      globalThis.clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }
    const minutes = this.autolockMinutes();
    if (minutes <= 0 || this.masterKey === null) return;
    this.autoLockTimer = globalThis.setTimeout(
      () => {
        this.lockInternal('auto');
      },
      minutes * 60 * 1000,
    );
  }

  private clearAutoLock(): void {
    if (this.autoLockTimer !== null) {
      globalThis.clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }
    if (this.activityHandler !== null && typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', this.activityHandler);
      document.removeEventListener('keydown', this.activityHandler);
      this.activityHandler = null;
    }
  }

  private clearClipboardTimers(): void {
    if (this.clipboardTimeout !== null) {
      globalThis.clearTimeout(this.clipboardTimeout);
      this.clipboardTimeout = null;
    }
    if (this.clipboardInterval !== null) {
      globalThis.clearInterval(this.clipboardInterval);
      this.clipboardInterval = null;
    }
  }

  private async clearClipboard(): Promise<void> {
    if (this.clipboardLabel() === null && this.clipboardCountdown() === null) return;
    this.clearClipboardTimers();
    const canClear =
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.writeText !== undefined &&
      typeof document !== 'undefined' &&
      document.hasFocus();
    if (canClear) {
      try {
        await navigator.clipboard.writeText('');
      } catch {
        // Best-effort clipboard clearing only.
      }
    }
    this.clipboardCountdown.set(null);
    this.clipboardLabel.set(null);
  }

  async bootstrap(passphrase: string): Promise<boolean> {
    if (this.busy()) return false;
    const user = this.auth.user();
    if (user === null) {
      this.error.set('Sign in to create a synced vault.');
      return false;
    }
    if (passphrase.length === 0) {
      this.error.set('Enter a vault passphrase.');
      return false;
    }
    this.busy.set(true);
    this.error.set(null);

    let salt: Uint8Array | null = null;
    let masterKey: Uint8Array | null = null;
    let wrappingKey: Uint8Array | null = null;
    try {
      salt = await this.crypto.generateSalt();
      masterKey = await this.crypto.generateKey();
      const cost = this.crypto.interactiveKdf;
      wrappingKey = await this.crypto.deriveWrappingKey(passphrase, salt, cost);
      const context: EnvelopeContext = {
        vaultId: user.id,
        objectId: BOOTSTRAP_OBJECT_ID,
        keyId: BOOTSTRAP_KEY_ID,
        epoch: BOOTSTRAP_EPOCH,
      };
      const wrappedEnvelope = await this.crypto.encryptEnvelope(
        masterKey,
        wrappingKey,
        'vault-root-wrap',
        context,
      );
      const saltEncoded = encodeBase64Url(salt);
      const paramsJson = JSON.stringify({
        algorithm: 'argon2id13',
        opslimit: cost.opslimit,
        memlimit: cost.memlimit,
        salt: saltEncoded,
      });
      const encryptedVaultKeyJson = JSON.stringify(wrappedEnvelope);
      await this.auth.withAuth((token) =>
        this.api.putVaultBootstrap(token, {
          vaultKdfSalt: saltEncoded,
          vaultKdfParamsJson: paramsJson,
          encryptedVaultKeyJson,
        }),
      );
      this.replaceMasterKey(masterKey);
      masterKey = null;
      this.auth.setVaultBootstrapped(true);
      this.unlocked.set(true);
      this.lockReason.set(null);
      this.startAutoLock();
      return true;
    } catch (error) {
      this.error.set(this.describeError(error));
      return false;
    } finally {
      if (salt !== null) this.crypto.zeroBytes(salt);
      if (masterKey !== null) this.crypto.zeroBytes(masterKey);
      if (wrappingKey !== null) this.crypto.zeroBytes(wrappingKey);
      this.busy.set(false);
    }
  }

  async unlock(passphrase: string): Promise<boolean> {
    if (this.busy()) return false;
    const user = this.auth.user();
    if (user === null) {
      this.error.set('Sign in to unlock the synced vault.');
      return false;
    }
    if (passphrase.length === 0) {
      this.error.set('Enter your vault passphrase.');
      return false;
    }
    this.busy.set(true);
    this.error.set(null);

    let salt: Uint8Array | null = null;
    let wrappingKey: Uint8Array | null = null;
    let masterKey: Uint8Array | null = null;
    try {
      const bootstrap = await this.auth.withAuth((token) => this.api.getVaultBootstrap(token));
      if (
        !bootstrap.configured ||
        bootstrap.vaultKdfSalt === null ||
        bootstrap.vaultKdfParamsJson === null ||
        bootstrap.encryptedVaultKeyJson === null
      ) {
        this.error.set('Vault bootstrap is not configured for this account.');
        return false;
      }
      const params = parseBootstrapParams(bootstrap.vaultKdfParamsJson, bootstrap.vaultKdfSalt);
      salt = decodeBase64Url(params.salt);
      wrappingKey = await this.crypto.deriveWrappingKey(passphrase, salt, {
        opslimit: params.opslimit,
        memlimit: params.memlimit,
      });
      let envelope: EncryptedEnvelope;
      try {
        envelope = JSON.parse(bootstrap.encryptedVaultKeyJson) as EncryptedEnvelope;
      } catch {
        throw new Error(INVALID_KDF_MESSAGE);
      }
      const context: EnvelopeContext = {
        vaultId: user.id,
        objectId: BOOTSTRAP_OBJECT_ID,
        keyId: BOOTSTRAP_KEY_ID,
        epoch: BOOTSTRAP_EPOCH,
      };
      masterKey = await this.crypto.decryptEnvelope(
        envelope,
        wrappingKey,
        'vault-root-wrap',
        context,
      );
      if (masterKey.length !== 32) throw new Error(INVALID_MASTER_KEY_MESSAGE);
      this.replaceMasterKey(masterKey);
      masterKey = null;
      this.unlocked.set(true);
      this.lockReason.set(null);
      this.startAutoLock();
      return true;
    } catch (error) {
      this.error.set(this.describeError(error));
      return false;
    } finally {
      if (salt !== null) this.crypto.zeroBytes(salt);
      if (wrappingKey !== null) this.crypto.zeroBytes(wrappingKey);
      if (masterKey !== null) this.crypto.zeroBytes(masterKey);
      this.busy.set(false);
    }
  }

  async encryptRecord(plaintext: Uint8Array, itemId: string): Promise<string> {
    const key = this.masterKey;
    const user = this.auth.user();
    if (key === null || user === null) throw new Error('Vault is locked.');
    const context: EnvelopeContext = {
      vaultId: user.id,
      objectId: itemId,
      keyId: RECORD_KEY_ID,
      epoch: RECORD_EPOCH,
    };
    const envelope = await this.crypto.encryptEnvelope(plaintext, key, 'vault-record', context);
    return JSON.stringify(envelope);
  }

  async decryptRecord(envelopeJson: string, itemId: string): Promise<Uint8Array> {
    const key = this.masterKey;
    const user = this.auth.user();
    if (key === null || user === null) throw new Error('Vault is locked.');
    let envelope: EncryptedEnvelope;
    try {
      envelope = JSON.parse(envelopeJson) as EncryptedEnvelope;
    } catch {
      throw new Error(INVALID_KDF_MESSAGE);
    }
    const context: EnvelopeContext = {
      vaultId: user.id,
      objectId: itemId,
      keyId: RECORD_KEY_ID,
      epoch: RECORD_EPOCH,
    };
    return this.crypto.decryptEnvelope(envelope, key, 'vault-record', context);
  }

  private replaceMasterKey(next: Uint8Array): void {
    if (this.masterKey !== null) this.crypto.zeroBytes(this.masterKey);
    this.masterKey = next;
  }

  private describeError(error: unknown): string {
    if (error instanceof CryptoError) {
      switch (error.code) {
        case 'auth_failed':
          return 'Incorrect vault passphrase or tampered vault key.';
        case 'invalid_kdf_params':
          return INVALID_KDF_MESSAGE;
        case 'invalid_input':
          return 'The vault data is invalid.';
        case 'not_ready':
          return 'The encryption provider is not ready.';
        case 'unsupported_version':
          return 'Unsupported vault envelope version or suite.';
      }
    }
    if (error instanceof Error && error.message === INVALID_KDF_MESSAGE) return INVALID_KDF_MESSAGE;
    if (error instanceof Error && error.message === INVALID_MASTER_KEY_MESSAGE) {
      return INVALID_MASTER_KEY_MESSAGE;
    }
    if (error instanceof ApiError) {
      if (error.status === 401) return 'Your session expired. Sign in again.';
      return 'The vault service request failed.';
    }
    return 'The vault operation failed.';
  }
}
