import { CryptoError } from './errors.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const DECODE_MAP = new Map<string, number>(
  Array.from(ALPHABET, (character, index) => [character, index]),
);

export function encodeBase64Url(bytes: Uint8Array): string {
  if (!(bytes instanceof Uint8Array)) throw new CryptoError('invalid_input');
  let output = '';
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index];
    if (first === undefined) break;
    const second = bytes[index + 1];
    const third = bytes[index + 2];
    output += ALPHABET.charAt(first >> 2);
    if (second === undefined) {
      output += ALPHABET.charAt((first & 0x03) << 4);
    } else {
      output += ALPHABET.charAt(((first & 0x03) << 4) | (second >> 4));
      if (third === undefined) {
        output += ALPHABET.charAt((second & 0x0f) << 2);
      } else {
        output += ALPHABET.charAt(((second & 0x0f) << 2) | (third >> 6));
        output += ALPHABET.charAt(third & 0x3f);
      }
    }
  }
  return output;
}

export function decodeBase64Url(input: string): Uint8Array {
  if (typeof input !== 'string' || input.length % 4 === 1 || !/^[A-Za-z0-9_-]*$/.test(input)) {
    throw new CryptoError('invalid_input');
  }
  const output = new Uint8Array(Math.floor((input.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let outputIndex = 0;
  for (const character of input) {
    const value = DECODE_MAP.get(character);
    if (value === undefined) throw new CryptoError('invalid_input');
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      const byte = (buffer >> bits) & 0xff;
      if (outputIndex >= output.length) throw new CryptoError('invalid_input');
      output[outputIndex] = byte;
      outputIndex += 1;
      buffer &= (1 << bits) - 1;
    }
  }
  if (bits > 0 && (buffer & ((1 << bits) - 1)) !== 0) throw new CryptoError('invalid_input');
  if (outputIndex !== output.length) throw new CryptoError('invalid_input');
  return output;
}
