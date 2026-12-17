import { computed, inject, Injectable, signal } from '@angular/core';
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

  private masterKey: Uint8Array | null = null;

  readonly unlocked = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly bootstrapRequired = computed(() => {
    const user = this.auth.user();
    return user !== null && !user.hasVaultBootstrap;
  });

  constructor() {
    this.auth.onSessionCleared(() => {
      this.lock();
    });
  }

  getMasterKey(): Uint8Array | null {
    return this.masterKey;
  }

  lock(): void {
    if (this.masterKey !== null) {
      this.crypto.zeroBytes(this.masterKey);
      this.masterKey = null;
    }
    this.unlocked.set(false);
    this.error.set(null);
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
