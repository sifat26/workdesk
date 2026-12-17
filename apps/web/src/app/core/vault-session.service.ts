import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { ApiError } from '@workdesk/api-client';
import { CryptoError, type EncryptedEnvelope, type EnvelopeContext } from '@workdesk/crypto';
import { API_CLIENT } from './api-client';
import { AuthService } from './auth.service';
import { decodeBase64Url, encodeBase64Url } from './base64url';
import { VaultCryptoService } from './vault-crypto.service';
import {
  generateRecoveryKey as createRecoveryKey,
  InvalidRecoveryKeyError,
  parseRecoveryKey,
} from './recovery-key';

const BOOTSTRAP_OBJECT_ID = 'vault-master-key';
const BOOTSTRAP_KEY_ID = 'vault-master-key';
const BOOTSTRAP_EPOCH = 1;
const RECORD_KEY_ID = 'vault-record-key';
const RECORD_EPOCH = 1;
const INVALID_KDF_MESSAGE = 'Invalid vault KDF parameters.';
const INVALID_MASTER_KEY_MESSAGE = 'Invalid vault master key.';
const RECOVERY_UNAVAILABLE = 'No supported recovery key is configured for this vault.';
const SESSION_CHANGED = 'Vault session changed. Try again.';

function recoveryContext(vaultId: string): EnvelopeContext {
  return { vaultId, objectId: 'vault-master-key-recovery', keyId: 'vault-recovery-key', epoch: 1 };
}

function bootstrapMetadata(json: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw new Error(INVALID_KDF_MESSAGE);
  }
  if (!isRecord(parsed)) throw new Error(INVALID_KDF_MESSAGE);
  return parsed;
}

function recoveryEnvelope(metadata: Record<string, unknown>): EncryptedEnvelope | null {
  const recovery = metadata['recovery'];
  if (!isRecord(recovery) || recovery['version'] !== 1 || !isRecord(recovery['wrappedKeyEnvelope']))
    return null;
  // The crypto adapter validates the full untrusted envelope and authenticated context before use.
  return recovery['wrappedKeyEnvelope'] as unknown as EncryptedEnvelope;
}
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
  private sessionVersion = 0;
  private readonly recoveryBuffers = new Set<Uint8Array>();
  private autoLockTimer: ReturnType<typeof setTimeout> | null = null;
  private activityHandler: (() => void) | null = null;
  private clipboardTimeout: ReturnType<typeof setTimeout> | null = null;
  private clipboardInterval: ReturnType<typeof setInterval> | null = null;
  private readonly lockListeners = new Set<() => void>();

  readonly unlocked = signal(false);
  readonly hasRecoveryKey = signal(false);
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
      this.hasRecoveryKey.set(false);
    });
    this.destroyRef.onDestroy(() => {
      this.lockInternal('session');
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
    this.sessionVersion += 1;
    for (const buffer of this.recoveryBuffers) this.crypto.zeroBytes(buffer);
    this.recoveryBuffers.clear();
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
      this.hasRecoveryKey.set(false);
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
      this.hasRecoveryKey.set(
        recoveryEnvelope(bootstrapMetadata(bootstrap.vaultKdfParamsJson)) !== null,
      );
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

  async generateRecoveryKey(): Promise<string | null> {
    if (this.busy()) return null;
    const user = this.auth.user();
    if (user === null || this.masterKey === null || !this.unlocked()) {
      this.error.set('Unlock your signed-in vault to generate a recovery key.');
      return null;
    }
    const version = this.sessionVersion;
    const masterKey = this.trackRecoveryBuffer(this.masterKey.slice(), user.id, version);
    let recoveryBytes: Uint8Array | null = null;
    let uploadStarted = false;
    this.busy.set(true);
    this.error.set(null);
    try {
      const bootstrap = await this.auth.withAuth((token) => this.api.getVaultBootstrap(token));
      this.assertRecoverySession(user.id, version);
      if (
        !bootstrap.configured ||
        bootstrap.vaultKdfSalt === null ||
        bootstrap.vaultKdfParamsJson === null ||
        bootstrap.encryptedVaultKeyJson === null
      ) {
        throw new Error(INVALID_KDF_MESSAGE);
      }
      const metadata = bootstrapMetadata(bootstrap.vaultKdfParamsJson);
      parseBootstrapParams(bootstrap.vaultKdfParamsJson, bootstrap.vaultKdfSalt);
      const vaultKdfSalt = bootstrap.vaultKdfSalt;
      const encryptedVaultKeyJson = bootstrap.encryptedVaultKeyJson;
      const recoveryKey = createRecoveryKey();
      recoveryBytes = this.trackRecoveryBuffer(parseRecoveryKey(recoveryKey), user.id, version);
      const wrappedKeyEnvelope = await this.crypto.encryptEnvelope(
        masterKey,
        recoveryBytes,
        'vault-root-wrap',
        recoveryContext(user.id),
      );
      this.assertRecoverySession(user.id, version);
      await this.auth.withAuth((token) => {
        this.assertRecoverySession(user.id, version);
        uploadStarted = true;
        return this.api.putVaultBootstrap(token, {
          vaultKdfSalt,
          encryptedVaultKeyJson,
          vaultKdfParamsJson: JSON.stringify({
            ...metadata,
            recovery: { version: 1, wrappedKeyEnvelope },
          }),
        });
      });
      this.assertRecoverySession(user.id, version);
      this.hasRecoveryKey.set(true);
      return recoveryKey;
    } catch (error) {
      this.error.set(
        uploadStarted
          ? 'Recovery key update could not be confirmed. Unlock with your passphrase and generate a new Recovery Kit before relying on recovery.'
          : this.describeError(error),
      );
      return null;
    } finally {
      this.crypto.zeroBytes(masterKey);
      this.recoveryBuffers.delete(masterKey);
      if (recoveryBytes !== null) {
        this.crypto.zeroBytes(recoveryBytes);
        this.recoveryBuffers.delete(recoveryBytes);
      }
      this.busy.set(false);
    }
  }

  async recoverWithKey(recoveryKeyInput: string, newPassphrase: string): Promise<boolean> {
    if (this.busy()) return false;
    const user = this.auth.user();
    if (user === null || this.unlocked()) {
      this.error.set('Sign in and lock your vault before recovering it.');
      return false;
    }
    if (newPassphrase.length === 0) {
      this.error.set('Enter a new vault passphrase.');
      return false;
    }
    const version = this.sessionVersion;
    let recoveryBytes: Uint8Array | null = null;
    let masterKey: Uint8Array | null = null;
    let salt: Uint8Array | null = null;
    let wrappingKey: Uint8Array | null = null;
    this.busy.set(true);
    this.error.set(null);
    try {
      recoveryBytes = this.trackRecoveryBuffer(
        parseRecoveryKey(recoveryKeyInput),
        user.id,
        version,
      );
      const bootstrap = await this.auth.withAuth((token) => this.api.getVaultBootstrap(token));
      this.assertRecoverySession(user.id, version);
      if (!bootstrap.configured || bootstrap.vaultKdfParamsJson === null)
        throw new Error(RECOVERY_UNAVAILABLE);
      const metadata = bootstrapMetadata(bootstrap.vaultKdfParamsJson);
      const envelope = recoveryEnvelope(metadata);
      this.hasRecoveryKey.set(envelope !== null);
      if (envelope === null) throw new Error(RECOVERY_UNAVAILABLE);
      masterKey = this.trackRecoveryBuffer(
        await this.crypto.decryptEnvelope(
          envelope,
          recoveryBytes,
          'vault-root-wrap',
          recoveryContext(user.id),
        ),
        user.id,
        version,
      );
      if (masterKey.length !== 32) throw new Error(INVALID_MASTER_KEY_MESSAGE);
      salt = this.trackRecoveryBuffer(await this.crypto.generateSalt(), user.id, version);
      const cost = this.crypto.interactiveKdf;
      wrappingKey = this.trackRecoveryBuffer(
        await this.crypto.deriveWrappingKey(newPassphrase, salt, cost),
        user.id,
        version,
      );
      const wrapped = await this.crypto.encryptEnvelope(masterKey, wrappingKey, 'vault-root-wrap', {
        vaultId: user.id,
        objectId: BOOTSTRAP_OBJECT_ID,
        keyId: BOOTSTRAP_KEY_ID,
        epoch: BOOTSTRAP_EPOCH,
      });
      const saltEncoded = encodeBase64Url(salt);
      this.assertRecoverySession(user.id, version);
      await this.auth.withAuth((token) => {
        this.assertRecoverySession(user.id, version);
        return this.api.putVaultBootstrap(token, {
          vaultKdfSalt: saltEncoded,
          vaultKdfParamsJson: JSON.stringify({
            ...metadata,
            algorithm: 'argon2id13',
            opslimit: cost.opslimit,
            memlimit: cost.memlimit,
            salt: saltEncoded,
          }),
          encryptedVaultKeyJson: JSON.stringify(wrapped),
        });
      });
      this.assertRecoverySession(user.id, version);
      this.replaceMasterKey(masterKey);
      this.recoveryBuffers.delete(masterKey);
      masterKey = null;
      this.unlocked.set(true);
      this.auth.setVaultBootstrapped(true);
      this.lockReason.set(null);
      this.startAutoLock();
      return true;
    } catch (error) {
      this.error.set(
        error instanceof CryptoError && error.code === 'auth_failed'
          ? 'Incorrect recovery key or tampered recovery data.'
          : this.describeError(error),
      );
      return false;
    } finally {
      for (const buffer of [recoveryBytes, masterKey, salt, wrappingKey]) {
        if (buffer !== null) {
          this.crypto.zeroBytes(buffer);
          this.recoveryBuffers.delete(buffer);
        }
      }
      this.busy.set(false);
    }
  }

  private assertRecoverySession(userId: string, version: number): void {
    if (this.auth.user()?.id !== userId || this.sessionVersion !== version)
      throw new Error(SESSION_CHANGED);
  }

  private trackRecoveryBuffer(buffer: Uint8Array, userId: string, version: number): Uint8Array {
    try {
      this.assertRecoverySession(userId, version);
    } catch (error) {
      this.crypto.zeroBytes(buffer);
      throw error;
    }
    this.recoveryBuffers.add(buffer);
    return buffer;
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
    if (error instanceof InvalidRecoveryKeyError) return error.message;
    if (
      error instanceof Error &&
      (error.message === RECOVERY_UNAVAILABLE || error.message === SESSION_CHANGED)
    )
      return error.message;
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
