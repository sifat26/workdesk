import sodium from 'libsodium-wrappers-sumo';
import { CryptoError } from './errors.js';

export type Sodium = typeof sodium;

let readySodium: Sodium | undefined;
let pending: Promise<Sodium> | undefined;

export function zeroBytes(buffer: Uint8Array): void {
  if (!(buffer instanceof Uint8Array)) throw new CryptoError('invalid_input');
  buffer.fill(0);
}

function verifyReady(instance: Sodium): void {
  if (
    typeof instance.randombytes_buf !== 'function' ||
    typeof instance.crypto_pwhash !== 'function' ||
    typeof instance.crypto_aead_xchacha20poly1305_ietf_encrypt !== 'function' ||
    typeof instance.crypto_aead_xchacha20poly1305_ietf_decrypt !== 'function' ||
    typeof instance.is_zero !== 'function'
  ) {
    throw new CryptoError('not_ready');
  }
  const probe = instance.randombytes_buf(32);
  if (!(probe instanceof Uint8Array) || probe.length !== 32 || instance.is_zero(probe)) {
    throw new CryptoError('not_ready');
  }
  zeroBytes(probe);
}

export async function getSodium(): Promise<Sodium> {
  if (readySodium !== undefined) return readySodium;
  if (pending === undefined) {
    pending = (async () => {
      try {
        await sodium.ready;
        verifyReady(sodium);
        readySodium = sodium;
        return sodium;
      } catch (error) {
        pending = undefined;
        if (error instanceof CryptoError) throw error;
        throw new CryptoError('not_ready');
      }
    })();
  }
  return pending;
}
