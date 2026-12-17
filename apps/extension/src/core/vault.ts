import type { VaultBootstrapResponse } from '@workdesk/api-client';
import {
  decryptEnvelope,
  deriveWrappingKey,
  encryptEnvelope,
  zeroBytes,
  type EncryptedEnvelope,
  type EnvelopeContext,
} from '@workdesk/crypto';
import { buildPayloadForDraft, type CaptureDraft } from './payloads.js';
import { decodeBase64Url } from './validation.js';

const BOOTSTRAP_OBJECT_ID = 'vault-master-key';
const BOOTSTRAP_KEY_ID = 'vault-master-key';
const BOOTSTRAP_EPOCH = 1;
const RECORD_KEY_ID = 'vault-record-key';
const RECORD_EPOCH = 1;
const INVALID_KDF_MESSAGE = 'Invalid vault KDF parameters.';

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
    parsed = JSON.parse(json);
  } catch {
    throw new Error(INVALID_KDF_MESSAGE);
  }
  if (!isRecord(parsed) || parsed['algorithm'] !== 'argon2id13') {
    throw new Error(INVALID_KDF_MESSAGE);
  }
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
  const paramSalt = parsed['salt'];
  const salt = typeof paramSalt === 'string' && paramSalt.length > 0 ? paramSalt : fallbackSalt;
  return { opslimit, memlimit, salt };
}

export async function unlockVaultMasterKey(
  passphrase: string,
  bootstrap: VaultBootstrapResponse,
  userId: string,
): Promise<Uint8Array> {
  if (
    !bootstrap.configured ||
    bootstrap.vaultKdfSalt === null ||
    bootstrap.vaultKdfParamsJson === null ||
    bootstrap.encryptedVaultKeyJson === null
  ) {
    throw new Error('Vault is not bootstrapped. Create it in the WorkDesk web app first.');
  }
  const params = parseBootstrapParams(bootstrap.vaultKdfParamsJson, bootstrap.vaultKdfSalt);
  let salt: Uint8Array | null = null;
  let wrappingKey: Uint8Array | null = null;
  try {
    salt = decodeBase64Url(params.salt);
    wrappingKey = await deriveWrappingKey(passphrase, salt, {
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
      vaultId: userId,
      objectId: BOOTSTRAP_OBJECT_ID,
      keyId: BOOTSTRAP_KEY_ID,
      epoch: BOOTSTRAP_EPOCH,
    };
    const masterKey = await decryptEnvelope(envelope, wrappingKey, 'vault-root-wrap', context);
    if (masterKey.length !== 32) {
      zeroBytes(masterKey);
      throw new Error('Invalid vault master key.');
    }
    return masterKey;
  } finally {
    if (salt !== null) zeroBytes(salt);
    if (wrappingKey !== null) zeroBytes(wrappingKey);
  }
}

export interface EncryptedMutation {
  readonly id: string;
  readonly itemType: CaptureDraft['kind'];
  readonly expectedRevision: 0;
  readonly envelopeJson: string;
  readonly deleted: false;
}

export async function encryptDraftForVault(
  draft: CaptureDraft,
  masterKey: Uint8Array,
  userId: string,
  updatedAt: string = new Date().toISOString(),
): Promise<EncryptedMutation> {
  const id = globalThis.crypto.randomUUID();
  const built = buildPayloadForDraft(draft, updatedAt);
  const plaintext = new TextEncoder().encode(JSON.stringify(built.payload));
  try {
    const context: EnvelopeContext = {
      vaultId: userId,
      objectId: id,
      keyId: RECORD_KEY_ID,
      epoch: RECORD_EPOCH,
    };
    const envelope = await encryptEnvelope(plaintext, masterKey, 'vault-record', context);
    return {
      id,
      itemType: built.itemType,
      expectedRevision: 0,
      envelopeJson: JSON.stringify(envelope),
      deleted: false,
    };
  } finally {
    zeroBytes(plaintext);
  }
}
