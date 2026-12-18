import { describe, expect, it } from 'vitest';
import { decodeBase64Url, encodeBase64Url } from './base64url';
import {
  buildSnapshotShareUrl,
  decodeSnapshotShare,
  encodeSnapshotShare,
  generateQrDataUrl,
  isEncryptedSnapshotLink,
  SNAPSHOT_MAX_MARKDOWN_CHARS,
  SNAPSHOT_PBKDF2_ITERATIONS,
  SNAPSHOT_QR_WARN_LENGTH,
  SNAPSHOT_SHARE_MIN_PASSPHRASE_LENGTH,
  SnapshotShareError,
  validateSnapshotData,
  type SnapshotShareData,
  type SnapshotShareErrorCode,
} from './snapshot-share';

const SAMPLE_SNAPSHOT: SnapshotShareData = {
  title: 'Offline Note',
  filename: 'offline-note.md',
  markdown: '# Offline Note\n\n- First item\n- Unicode check \u2713',
  language: 'markdown',
};

const PASSPHRASE = 'twelve-chars';

function captureSyncError(action: () => unknown): SnapshotShareError {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(SnapshotShareError);
    return error as SnapshotShareError;
  }
  throw new Error('Expected action to throw a SnapshotShareError.');
}

async function captureAsyncError(promise: Promise<unknown>): Promise<SnapshotShareError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(SnapshotShareError);
    return error as SnapshotShareError;
  }
  throw new Error('Expected promise to reject with a SnapshotShareError.');
}

function expectCode(error: SnapshotShareError, code: SnapshotShareErrorCode): void {
  expect(error.code).toBe(code);
  expect(error.name).toBe('SnapshotShareError');
}

interface TestContainer {
  v: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function parseTestContainer(encoded: string): TestContainer {
  expect(encoded.startsWith('v1e=')).toBe(true);
  const json = new TextDecoder('utf-8', { fatal: true }).decode(decodeBase64Url(encoded.slice(4)));
  return JSON.parse(json) as TestContainer;
}

function encodeTestContainer(container: unknown): string {
  const json = JSON.stringify(container);
  return `v1e=${encodeBase64Url(new TextEncoder().encode(json))}`;
}

function flipFirstByte(value: string): string {
  const bytes = decodeBase64Url(value);
  const first = bytes[0] ?? 0;
  bytes[0] = first ^ 0xff;
  return encodeBase64Url(bytes);
}

describe('snapshot share validation', () => {
  it('normalizes defaults, filename, language and trimming', () => {
    expect(
      validateSnapshotData({
        title: '  Hello World  ',
        markdown: '# Body',
      }),
    ).toEqual({
      title: 'Hello World',
      filename: 'note.md',
      markdown: '# Body',
      language: 'markdown',
    });

    expect(
      validateSnapshotData({
        title: 'Code',
        filename: '  folder/example.txt  ',
        markdown: 'const x = 1;',
        language: 'typescript',
      }),
    ).toEqual({
      title: 'Code',
      filename: 'example.txt',
      markdown: 'const x = 1;',
      language: 'typescript',
    });

    expect(
      validateSnapshotData({
        title: 'Plain',
        filename: '../unknown.txt',
        markdown: 'text',
        language: 'not-a-language',
      }),
    ).toEqual({
      title: 'Plain',
      filename: 'unknown.txt',
      markdown: 'text',
      language: 'plaintext',
    });

    expect(
      validateSnapshotData({
        title: 'Nested',
        filename: '..',
        markdown: '',
        language: 'MARKDOWN',
      }),
    ).toEqual({
      title: 'Nested',
      filename: 'note.md',
      markdown: '',
      language: 'markdown',
    });
  });

  it('rejects invalid types, control characters and oversized markdown', () => {
    const invalidInputs: unknown[] = [
      null,
      undefined,
      'text',
      42,
      [],
      { title: 1, markdown: 'body' },
      { title: 'ok', filename: 5, markdown: 'body' },
      { title: 'ok', language: [], markdown: 'body' },
      { title: 'ok', markdown: 7 },
      { title: 'bad\u0000title', markdown: 'body' },
      { title: 'ok', filename: 'bad\nname.md', markdown: 'body' },
      { title: 'ok', markdown: 'body', language: 'mark\tdown' },
    ];
    for (const input of invalidInputs) {
      expectCode(
        captureSyncError(() => validateSnapshotData(input)),
        'invalid-input',
      );
    }

    const atLimit = validateSnapshotData({
      title: 'Limit',
      markdown: 'a'.repeat(SNAPSHOT_MAX_MARKDOWN_CHARS),
    });
    expect(atLimit.markdown).toHaveLength(SNAPSHOT_MAX_MARKDOWN_CHARS);

    const tooLarge = captureSyncError(() =>
      validateSnapshotData({
        title: 'Too large',
        markdown: 'a'.repeat(SNAPSHOT_MAX_MARKDOWN_CHARS + 1),
      }),
    );
    expectCode(tooLarge, 'too-large');

    expect(SNAPSHOT_SHARE_MIN_PASSPHRASE_LENGTH).toBe(12);
    expect(SNAPSHOT_PBKDF2_ITERATIONS).toBe(310000);
    expect(SNAPSHOT_QR_WARN_LENGTH).toBe(1800);
  });
});

describe('snapshot share encoding', () => {
  it('round-trips an unprotected v1 snapshot through fragments, hashes and URLs', async () => {
    const encoded = await encodeSnapshotShare(SAMPLE_SNAPSHOT);
    expect(encoded.startsWith('v1=')).toBe(true);
    expect(encoded).not.toContain('#');
    expect(isEncryptedSnapshotLink(encoded)).toBe(false);

    await expect(decodeSnapshotShare(encoded)).resolves.toEqual(SAMPLE_SNAPSHOT);
    await expect(decodeSnapshotShare(`#${encoded}`)).resolves.toEqual(SAMPLE_SNAPSHOT);

    const url = await buildSnapshotShareUrl(SAMPLE_SNAPSHOT);
    expect(url.startsWith('/share#v1=')).toBe(true);
    await expect(decodeSnapshotShare(url)).resolves.toEqual(SAMPLE_SNAPSHOT);

    const fragment = url.slice(url.indexOf('#') + 1);
    await expect(decodeSnapshotShare(fragment)).resolves.toEqual(SAMPLE_SNAPSHOT);

    const customUrl = await buildSnapshotShareUrl(
      SAMPLE_SNAPSHOT,
      undefined,
      'https://workdesk.test/share#stale',
    );
    expect(customUrl.startsWith('https://workdesk.test/share#v1=')).toBe(true);
    await expect(decodeSnapshotShare(customUrl)).resolves.toEqual(SAMPLE_SNAPSHOT);

    const emptyPassphrase = await encodeSnapshotShare(SAMPLE_SNAPSHOT, '');
    expect(emptyPassphrase.startsWith('v1=')).toBe(true);
    await expect(decodeSnapshotShare(emptyPassphrase)).resolves.toEqual(SAMPLE_SNAPSHOT);
  });

  it('round-trips the maximum markdown size', async () => {
    const snapshot: SnapshotShareData = {
      title: 'Max',
      filename: 'max.md',
      markdown: 'a'.repeat(SNAPSHOT_MAX_MARKDOWN_CHARS),
      language: 'markdown',
    };
    const encoded = await encodeSnapshotShare(snapshot);
    expect(encoded.startsWith('v1=')).toBe(true);
    await expect(decodeSnapshotShare(encoded)).resolves.toEqual(snapshot);
  });

  it('encrypts with a 12-code-point passphrase and decrypts the v1e payload', async () => {
    expect(PASSPHRASE).toHaveLength(12);
    const encoded = await encodeSnapshotShare(SAMPLE_SNAPSHOT, PASSPHRASE);
    expect(encoded.startsWith('v1e=')).toBe(true);
    expect(isEncryptedSnapshotLink(encoded)).toBe(true);
    expect(isEncryptedSnapshotLink(`#${encoded}`)).toBe(true);
    expect(isEncryptedSnapshotLink(`https://workdesk.test/share#${encoded}`)).toBe(true);
    expect(isEncryptedSnapshotLink(`#v1=abc&${encoded}`)).toBe(false);

    await expect(decodeSnapshotShare(encoded, PASSPHRASE)).resolves.toEqual(SAMPLE_SNAPSHOT);
    await expect(decodeSnapshotShare(`#${encoded}`, PASSPHRASE)).resolves.toEqual(SAMPLE_SNAPSHOT);

    const url = await buildSnapshotShareUrl(
      SAMPLE_SNAPSHOT,
      PASSPHRASE,
      'https://workdesk.test/share#old',
    );
    expect(url.startsWith('https://workdesk.test/share#v1e=')).toBe(true);
    await expect(decodeSnapshotShare(url, PASSPHRASE)).resolves.toEqual(SAMPLE_SNAPSHOT);

    const container = parseTestContainer(encoded);
    expect(container.v).toBe(1);
    expect(decodeBase64Url(container.salt)).toHaveLength(16);
    expect(decodeBase64Url(container.iv)).toHaveLength(12);
    expect(decodeBase64Url(container.ciphertext).length).toBeGreaterThan(0);

    const shortUnicode = await captureAsyncError(
      encodeSnapshotShare(SAMPLE_SNAPSHOT, '\u{1f600}'.repeat(11)),
    );
    expectCode(shortUnicode, 'passphrase-too-short');
  });

  it('requires a passphrase for encrypted links and rejects short passphrases', async () => {
    const encoded = await encodeSnapshotShare(SAMPLE_SNAPSHOT, PASSPHRASE);
    const missing = await captureAsyncError(decodeSnapshotShare(encoded));
    expectCode(missing, 'password-required');
    const empty = await captureAsyncError(decodeSnapshotShare(encoded, ''));
    expectCode(empty, 'password-required');
    expect(missing.message).not.toContain(SAMPLE_SNAPSHOT.markdown);
    expect(missing.message).not.toContain(SAMPLE_SNAPSHOT.title);

    const short = await captureAsyncError(encodeSnapshotShare(SAMPLE_SNAPSHOT, 'short'));
    expectCode(short, 'passphrase-too-short');
    const eleven = await captureAsyncError(encodeSnapshotShare(SAMPLE_SNAPSHOT, '12345678901'));
    expectCode(eleven, 'passphrase-too-short');
  });

  it('rejects wrong passphrases and tampered ciphertext, salt or IV', async () => {
    const encoded = await encodeSnapshotShare(SAMPLE_SNAPSHOT, PASSPHRASE);
    const wrong = await captureAsyncError(decodeSnapshotShare(encoded, 'wrong-passphrase'));
    expectCode(wrong, 'wrong-password');
    expect(wrong.message).not.toContain(SAMPLE_SNAPSHOT.title);
    expect(wrong.message).not.toContain(SAMPLE_SNAPSHOT.markdown);

    const original = parseTestContainer(encoded);

    const tamperedCiphertext = encodeTestContainer({
      ...original,
      ciphertext: flipFirstByte(original.ciphertext),
    });
    const ciphertextError = await captureAsyncError(
      decodeSnapshotShare(tamperedCiphertext, PASSPHRASE),
    );
    expect(['wrong-password', 'invalid-format']).toContain(ciphertextError.code);

    const tamperedSalt = encodeTestContainer({
      ...original,
      salt: flipFirstByte(original.salt),
    });
    const saltError = await captureAsyncError(decodeSnapshotShare(tamperedSalt, PASSPHRASE));
    expect(['wrong-password', 'invalid-format']).toContain(saltError.code);

    const tamperedIv = encodeTestContainer({
      ...original,
      iv: flipFirstByte(original.iv),
    });
    const ivError = await captureAsyncError(decodeSnapshotShare(tamperedIv, PASSPHRASE));
    expect(['wrong-password', 'invalid-format']).toContain(ivError.code);
  });

  it('rejects malformed encrypted containers as invalid format', async () => {
    const encoded = await encodeSnapshotShare(SAMPLE_SNAPSHOT, PASSPHRASE);
    const original = parseTestContainer(encoded);

    const badSaltLength = encodeTestContainer({
      ...original,
      salt: encodeBase64Url(new Uint8Array(8)),
    });
    expectCode(
      await captureAsyncError(decodeSnapshotShare(badSaltLength, PASSPHRASE)),
      'invalid-format',
    );

    const badIvLength = encodeTestContainer({
      ...original,
      iv: encodeBase64Url(new Uint8Array(8)),
    });
    expectCode(
      await captureAsyncError(decodeSnapshotShare(badIvLength, PASSPHRASE)),
      'invalid-format',
    );

    const emptyCiphertext = encodeTestContainer({ ...original, ciphertext: '' });
    expectCode(
      await captureAsyncError(decodeSnapshotShare(emptyCiphertext, PASSPHRASE)),
      'invalid-format',
    );

    const missingField = encodeTestContainer({ v: 1, salt: original.salt, iv: original.iv });
    expectCode(
      await captureAsyncError(decodeSnapshotShare(missingField, PASSPHRASE)),
      'invalid-format',
    );

    const invalidBase64 = encodeTestContainer({ ...original, ciphertext: '!!!' });
    expectCode(
      await captureAsyncError(decodeSnapshotShare(invalidBase64, PASSPHRASE)),
      'invalid-format',
    );

    const unsupportedContainer = encodeTestContainer({ ...original, v: 2 });
    expectCode(
      await captureAsyncError(decodeSnapshotShare(unsupportedContainer, PASSPHRASE)),
      'unsupported',
    );

    const emptyEncryptedPayload = await captureAsyncError(decodeSnapshotShare('#v1e=', PASSPHRASE));
    expectCode(emptyEncryptedPayload, 'invalid-format');

    const malformedOuter = await captureAsyncError(decodeSnapshotShare('v1e=!!!', PASSPHRASE));
    expectCode(malformedOuter, 'invalid-format');

    const encryptedCorruptPayload = await captureAsyncError(
      decodeSnapshotShare('v1e=AAAA', PASSPHRASE),
    );
    expectCode(encryptedCorruptPayload, 'invalid-format');
  });

  it('rejects malformed, conflicting, duplicate and unsupported fragments', async () => {
    const cases: readonly [string, SnapshotShareErrorCode][] = [
      ['', 'invalid-format'],
      ['   ', 'invalid-format'],
      ['#', 'invalid-format'],
      ['https://workdesk.test/share', 'invalid-format'],
      ['https://workdesk.test/share#', 'invalid-format'],
      ['not-a-snapshot', 'invalid-format'],
      ['#v1=', 'invalid-format'],
      ['#v1=!!!', 'invalid-format'],
      ['#v1=AAAA', 'invalid-format'],
      ['#v1e=', 'password-required'],
      ['#v1=abc&v1e=def', 'invalid-format'],
      ['#v1=abc&v1=def', 'invalid-format'],
      ['#v2=abc', 'unsupported'],
      ['#v2e=abc', 'unsupported'],
      ['https://workdesk.test/share#v3=payload', 'unsupported'],
    ];
    for (const [fragment, code] of cases) {
      const error = await captureAsyncError(decodeSnapshotShare(fragment));
      expectCode(error, code);
    }

    expect(isEncryptedSnapshotLink('')).toBe(false);
    expect(isEncryptedSnapshotLink('#v1=abc')).toBe(false);
    expect(isEncryptedSnapshotLink('#v1e=')).toBe(false);
    expect(isEncryptedSnapshotLink('not-a-link')).toBe(false);
  });

  it('generates a PNG data URL for QR content and validates inputs', async () => {
    const dataUrl = await generateQrDataUrl('https://workdesk.test/share#v1=abc', 160);
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(dataUrl.length).toBeGreaterThan(100);

    expectCode(await captureAsyncError(generateQrDataUrl('')), 'invalid-input');
    expectCode(await captureAsyncError(generateQrDataUrl('x'.repeat(2400))), 'too-large');
    expectCode(await captureAsyncError(generateQrDataUrl('ok', 0)), 'invalid-input');
  });
});
