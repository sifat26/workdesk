import { describe, expect, it } from 'vitest';
import {
  decodeBase64UrlUtf8,
  decodeBase64Utf8,
  decodeJwt,
  encodeBase64UrlUtf8,
  encodeBase64Utf8,
  formatJson,
  generateUuidV4,
  sha256Hex,
} from './toolbox-utils';

describe('Dev Toolbox utilities', () => {
  it('formats, minifies and reports JSON syntax errors with line information', () => {
    const formatted = formatJson('{"a":1,"b":[true]}');
    expect(formatted.ok).toBe(true);
    expect(formatted.output).toBe('{\n  "a": 1,\n  "b": [\n    true\n  ]\n}');

    const minified = formatJson('{\n  "a": 1,\n  "b": [true]\n}', true);
    expect(minified.output).toBe('{"a":1,"b":[true]}');

    const broken = formatJson('{\n  "a": \n}');
    expect(broken.ok).toBe(false);
    expect(broken.error).not.toBeNull();
    expect(broken.errorLine).toBeGreaterThanOrEqual(1);
    expect(broken.errorColumn).toBeGreaterThanOrEqual(1);
    expect(broken.output).toBe('');
  });

  it('round-trips UTF-8 text through Base64 and Base64URL', () => {
    const text = 'HÃ©llo â€” æ—¥æœ¬èªž âœ“';
    const encoded = encodeBase64Utf8(text);
    const decoded = decodeBase64Utf8(encoded);
    expect(decoded.ok).toBe(true);
    expect(decoded.output).toBe(text);

    const urlEncoded = encodeBase64UrlUtf8('hello?>world');
    expect(urlEncoded).not.toMatch(/[+/=]/u);
    const urlDecoded = decodeBase64UrlUtf8(urlEncoded);
    expect(urlDecoded.ok).toBe(true);
    expect(urlDecoded.output).toBe('hello?>world');

    expect(decodeBase64Utf8('***').ok).toBe(false);
  });

  it('decodes JWT header, payload and timestamps without verifying signatures', () => {
    const header = encodeBase64UrlUtf8(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const issuedAt = 1_700_000_000;
    const expiresAt = 4_000_000_000;
    const payload = encodeBase64UrlUtf8(
      JSON.stringify({ sub: 'user-1', iat: issuedAt, exp: expiresAt }),
    );
    const decoded = decodeJwt(`${header}.${payload}.signature`);

    expect(decoded.ok).toBe(true);
    expect(decoded.header).toContain('"alg": "HS256"');
    expect(decoded.payload).toContain('"sub": "user-1"');
    expect(decoded.issuedAt).toBe(new Date(issuedAt * 1000).toISOString());
    expect(decoded.expiresAt).toBe(new Date(expiresAt * 1000).toISOString());
    expect(decoded.expired).toBe(false);
    expect(decodeJwt('not-a-jwt').ok).toBe(false);
  });

  it('generates RFC 4122 v4 UUIDs', () => {
    const uuid = generateUuidV4();
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(generateUuidV4()).not.toBe(uuid);
  });

  it('computes a known SHA-256 vector in lowercase hex', async () => {
    await expect(sha256Hex('abc')).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
