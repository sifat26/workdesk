import { describe, expect, it } from 'vitest';
import { zlibSync } from 'fflate';
import { decodeBase64Url, encodeBase64Url } from './base64url';
import {
  buildManagedShareUrl,
  decryptManagedShare,
  encryptManagedShare,
  MANAGED_SHARE_ALGORITHM,
  MANAGED_SHARE_MIN_PASSPHRASE_LENGTH,
  ManagedShareError,
  parseManagedShareKey,
  type ManagedShareErrorCode,
} from './managed-share';
import {
  SNAPSHOT_MAX_MARKDOWN_CHARS,
  type SnapshotShareData,
  validateSnapshotData,
} from './snapshot-share';

const SAMPLE_SNAPSHOT: SnapshotShareData = {
  title: 'Managed Note',
  filename: 'managed-note.md',
  markdown: '# Managed Note\n\n- First item\n- Unicode check \u2713',
  language: 'markdown',
};

const PASSPHRASE = 'twelve-chars';

function flipFirstByte(value: string): string {
  const bytes = decodeBase64Url(value);
  const first = bytes[0] ?? 0;
  bytes[0] = first ^ 0xff;
  return encodeBase64Url(bytes);
}

async function captureAsyncError(promise: Promise<unknown>): Promise<ManagedShareError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ManagedShareError);
    return error as ManagedShareError;
  }
  throw new Error('Expected promise to reject with a ManagedShareError.');
}

function captureSyncError(action: () => unknown): ManagedShareError {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(ManagedShareError);
    return error as ManagedShareError;
  }
  throw new Error('Expected action to throw a ManagedShareError.');
}

function expectCode(error: ManagedShareError, code: ManagedShareErrorCode): void {
  expect(error.code).toBe(code);
  expect(error.name).toBe('ManagedShareError');
}

describe('managed share encryption', () => {
  it('round-trips a payload without a passcode using a 256-bit fragment key', async () => {
    const encrypted = await encryptManagedShare(SAMPLE_SNAPSHOT);
    expect(encrypted.algorithm).toBe(MANAGED_SHARE_ALGORITHM);
    expect(encrypted.hasPasscode).toBe(false);
    expect(decodeBase64Url(encrypted.fragmentKey)).toHaveLength(32);
    expect(decodeBase64Url(encrypted.iv)).toHaveLength(12);
    expect(decodeBase64Url(encrypted.ciphertext).length).toBeGreaterThan(16);

    await expect(decryptManagedShare(encrypted, encrypted.fragmentKey)).resolves.toEqual(
      SAMPLE_SNAPSHOT,
    );
    await expect(
      decryptManagedShare(
        { ciphertext: encrypted.ciphertext, iv: encrypted.iv, hasPasscode: false },
        encrypted.fragmentKey,
      ),
    ).resolves.toEqual(SAMPLE_SNAPSHOT);
  });

  it('round-trips a payload with a passcode and requires the passcode to decrypt', async () => {
    expect(PASSPHRASE).toHaveLength(MANAGED_SHARE_MIN_PASSPHRASE_LENGTH);
    const encrypted = await encryptManagedShare(SAMPLE_SNAPSHOT, PASSPHRASE);
    expect(encrypted.hasPasscode).toBe(true);
    expect(encrypted.algorithm).toBe(MANAGED_SHARE_ALGORITHM);
    const raw = decodeBase64Url(encrypted.ciphertext);
    expect(raw.length).toBeGreaterThan(16 + 16);

    await expect(
      decryptManagedShare(encrypted, encrypted.fragmentKey, PASSPHRASE),
    ).resolves.toEqual(SAMPLE_SNAPSHOT);

    const missing = await captureAsyncError(decryptManagedShare(encrypted, encrypted.fragmentKey));
    expectCode(missing, 'passcode-required');
    const empty = await captureAsyncError(
      decryptManagedShare(encrypted, encrypted.fragmentKey, ''),
    );
    expectCode(empty, 'passcode-required');
    expect(missing.message).not.toContain(SAMPLE_SNAPSHOT.markdown);
    expect(missing.message).not.toContain(SAMPLE_SNAPSHOT.title);

    const wrong = await captureAsyncError(
      decryptManagedShare(encrypted, encrypted.fragmentKey, 'wrong-passphrase'),
    );
    expectCode(wrong, 'wrong-passcode');
    expect(wrong.message).not.toContain(SAMPLE_SNAPSHOT.title);
    expect(wrong.message).not.toContain(SAMPLE_SNAPSHOT.markdown);
  });

  it('rejects short passcodes by Unicode code point count', async () => {
    const short = await captureAsyncError(encryptManagedShare(SAMPLE_SNAPSHOT, 'short'));
    expectCode(short, 'passcode-too-short');
    const eleven = await captureAsyncError(encryptManagedShare(SAMPLE_SNAPSHOT, '12345678901'));
    expectCode(eleven, 'passcode-too-short');
    const elevenEmoji = await captureAsyncError(
      encryptManagedShare(SAMPLE_SNAPSHOT, '\u{1f600}'.repeat(11)),
    );
    expectCode(elevenEmoji, 'passcode-too-short');

    const twelveEmoji = await encryptManagedShare(SAMPLE_SNAPSHOT, '\u{1f600}'.repeat(12));
    expect(twelveEmoji.hasPasscode).toBe(true);
    await expect(
      decryptManagedShare(twelveEmoji, twelveEmoji.fragmentKey, '\u{1f600}'.repeat(12)),
    ).resolves.toEqual(SAMPLE_SNAPSHOT);
  });

  it('reuses an existing fragment key so old and new payloads stay decryptable', async () => {
    const first = await encryptManagedShare(SAMPLE_SNAPSHOT);
    const updated: SnapshotShareData = {
      ...SAMPLE_SNAPSHOT,
      title: 'Updated note',
      markdown: '# Updated\n\nLatest edits.',
    };
    const second = await encryptManagedShare(updated, undefined, first.fragmentKey);
    expect(second.fragmentKey).toBe(first.fragmentKey);
    await expect(decryptManagedShare(second, first.fragmentKey)).resolves.toEqual(updated);
    await expect(decryptManagedShare(first, second.fragmentKey)).resolves.toEqual(SAMPLE_SNAPSHOT);

    const protectedUpdate = await encryptManagedShare(updated, PASSPHRASE, first.fragmentKey);
    expect(protectedUpdate.fragmentKey).toBe(first.fragmentKey);
    expect(protectedUpdate.hasPasscode).toBe(true);
    await expect(
      decryptManagedShare(protectedUpdate, first.fragmentKey, PASSPHRASE),
    ).resolves.toEqual(updated);

    const invalidExisting = await captureAsyncError(
      encryptManagedShare(updated, undefined, encodeBase64Url(new Uint8Array(16))),
    );
    expectCode(invalidExisting, 'invalid-input');
  });

  it('rejects tampered ciphertext, IV, tag and invalid keys or algorithms', async () => {
    const encrypted = await encryptManagedShare(SAMPLE_SNAPSHOT);
    const tamperedCiphertext = await captureAsyncError(
      decryptManagedShare(
        { ...encrypted, ciphertext: flipFirstByte(encrypted.ciphertext) },
        encrypted.fragmentKey,
      ),
    );
    expectCode(tamperedCiphertext, 'invalid-format');

    const tamperedIv = await captureAsyncError(
      decryptManagedShare({ ...encrypted, iv: flipFirstByte(encrypted.iv) }, encrypted.fragmentKey),
    );
    expectCode(tamperedIv, 'invalid-format');

    const wrongKey = await captureAsyncError(
      decryptManagedShare(encrypted, encodeBase64Url(new Uint8Array(32))),
    );
    expectCode(wrongKey, 'invalid-format');

    const badKeyLength = await captureAsyncError(
      decryptManagedShare(encrypted, encodeBase64Url(new Uint8Array(16))),
    );
    expectCode(badKeyLength, 'invalid-format');

    const badAlgorithm = await captureAsyncError(
      decryptManagedShare({ ...encrypted, algorithm: 'AES-128-GCM' }, encrypted.fragmentKey),
    );
    expectCode(badAlgorithm, 'invalid-format');

    const badIvLength = await captureAsyncError(
      decryptManagedShare(
        { ...encrypted, iv: encodeBase64Url(new Uint8Array(8)) },
        encrypted.fragmentKey,
      ),
    );
    expectCode(badIvLength, 'invalid-format');

    const protectedShare = await encryptManagedShare(SAMPLE_SNAPSHOT, PASSPHRASE);
    const tamperedProtected = await captureAsyncError(
      decryptManagedShare(
        { ...protectedShare, ciphertext: flipFirstByte(protectedShare.ciphertext) },
        protectedShare.fragmentKey,
        PASSPHRASE,
      ),
    );
    expectCode(tamperedProtected, 'wrong-passcode');
  });

  it('validates payloads and enforces the maximum markdown size', async () => {
    const tooLarge = await captureAsyncError(
      encryptManagedShare({
        ...SAMPLE_SNAPSHOT,
        markdown: 'a'.repeat(SNAPSHOT_MAX_MARKDOWN_CHARS + 1),
      }),
    );
    expectCode(tooLarge, 'too-large');

    const invalid = await captureAsyncError(
      encryptManagedShare({ ...SAMPLE_SNAPSHOT, title: 'bad\u0000title' }),
    );
    expectCode(invalid, 'invalid-input');

    const atLimit: SnapshotShareData = {
      ...SAMPLE_SNAPSHOT,
      title: 'Max',
      markdown: 'a'.repeat(SNAPSHOT_MAX_MARKDOWN_CHARS),
    };
    expect(validateSnapshotData(atLimit).markdown).toHaveLength(SNAPSHOT_MAX_MARKDOWN_CHARS);
    const encrypted = await encryptManagedShare(atLimit);
    await expect(decryptManagedShare(encrypted, encrypted.fragmentKey)).resolves.toEqual(atLimit);
  });

  it('rejects an authenticated decompression bomb and excessive encoded input', async () => {
    const keyBytes = crypto.getRandomValues(new Uint8Array(32));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
    const bomb = zlibSync(new Uint8Array(16 * 1024 * 1024));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bomb);
    await expect(
      decryptManagedShare(
        {
          ciphertext: encodeBase64Url(new Uint8Array(ciphertext)),
          iv: encodeBase64Url(iv),
          hasPasscode: false,
        },
        encodeBase64Url(keyBytes),
      ),
    ).rejects.toMatchObject({ code: 'invalid-format' });
    await expect(
      decryptManagedShare(
        {
          ciphertext: 'a'.repeat(6 * 1024 * 1024),
          iv: encodeBase64Url(iv),
          hasPasscode: false,
        },
        encodeBase64Url(keyBytes),
      ),
    ).rejects.toMatchObject({ code: 'invalid-format' });
  });

  it('bounds the full serialized payload, and changes IV and ciphertext for same-key updates', async () => {
    await expect(
      encryptManagedShare({ ...SAMPLE_SNAPSHOT, title: 'a'.repeat(4 * 1024 * 1024) }),
    ).rejects.toMatchObject({ code: 'too-large' });
    const first = await encryptManagedShare(SAMPLE_SNAPSHOT, PASSPHRASE);
    const second = await encryptManagedShare(SAMPLE_SNAPSHOT, PASSPHRASE, first.fragmentKey);
    expect(second.iv).not.toBe(first.iv);
    expect(second.ciphertext).not.toBe(first.ciphertext);
    await expect(decryptManagedShare(second, first.fragmentKey, PASSPHRASE)).resolves.toEqual(
      SAMPLE_SNAPSHOT,
    );
    await expect(
      decryptManagedShare(second, encodeBase64Url(new Uint8Array(32)), PASSPHRASE),
    ).rejects.toMatchObject({ code: 'wrong-passcode' });
  });

  it('builds managed share URLs and parses the fragment key', () => {
    expect(buildManagedShareUrl('abc123', 'key_abc', 'https://workdesk.test')).toBe(
      'https://workdesk.test/s/abc123#k=key_abc',
    );
    expect(buildManagedShareUrl('abc123', 'key_abc', 'https://workdesk.test/')).toBe(
      'https://workdesk.test/s/abc123#k=key_abc',
    );
    expect(buildManagedShareUrl('abc123', 'key_abc', '')).toBe('/s/abc123#k=key_abc');
    expect(buildManagedShareUrl('a b/c', 'key_abc', '/app/')).toBe('/app/s/a%20b%2Fc#k=key_abc');

    const url = buildManagedShareUrl('slug-1', 'fragment_key-1', 'https://workdesk.test');
    expect(parseManagedShareKey(url)).toBe('fragment_key-1');
    expect(parseManagedShareKey('#k=fragment_key-1')).toBe('fragment_key-1');
    expect(parseManagedShareKey('k=fragment_key-1')).toBe('fragment_key-1');
    expect(parseManagedShareKey('#k=fragment_key-1&other=1')).toBe('fragment_key-1');
    expect(parseManagedShareKey('#k=fragment%20key')).toBe('fragment key');
    expect(parseManagedShareKey('')).toBeNull();
    expect(parseManagedShareKey('#k=')).toBeNull();
    expect(parseManagedShareKey('https://workdesk.test/s/abc123')).toBeNull();
    expect(parseManagedShareKey('#other=1')).toBeNull();

    expectCode(
      captureSyncError(() => buildManagedShareUrl('', 'key')),
      'invalid-input',
    );
    expectCode(
      captureSyncError(() => buildManagedShareUrl('slug', '')),
      'invalid-input',
    );
  });
});
