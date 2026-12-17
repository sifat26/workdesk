import { Injectable } from '@angular/core';
import {
  KDF_INTERACTIVE,
  decryptEnvelope,
  deriveWrappingKey,
  encryptEnvelope,
  generateKey,
  generateSalt,
  zeroBytes,
  type EncryptedEnvelope,
  type EnvelopeContext,
  type EnvelopePurpose,
  type KdfCost,
} from '@workdesk/crypto';

@Injectable({ providedIn: 'root' })
export class VaultCryptoService {
  readonly interactiveKdf: KdfCost = KDF_INTERACTIVE;

  generateSalt(): Promise<Uint8Array> {
    return generateSalt();
  }

  deriveWrappingKey(
    password: string,
    salt: Uint8Array,
    cost: KdfCost = KDF_INTERACTIVE,
  ): Promise<Uint8Array> {
    return deriveWrappingKey(password, salt, cost);
  }

  generateKey(): Promise<Uint8Array> {
    return generateKey();
  }

  encryptEnvelope(
    plaintext: Uint8Array,
    key: Uint8Array,
    purpose: EnvelopePurpose,
    context: EnvelopeContext,
  ): Promise<EncryptedEnvelope> {
    return encryptEnvelope(plaintext, key, purpose, context);
  }

  decryptEnvelope(
    envelope: EncryptedEnvelope,
    key: Uint8Array,
    purpose: EnvelopePurpose,
    context: EnvelopeContext,
  ): Promise<Uint8Array> {
    return decryptEnvelope(envelope, key, purpose, context);
  }

  zeroBytes(buffer: Uint8Array): void {
    zeroBytes(buffer);
  }
}
