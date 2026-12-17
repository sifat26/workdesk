export interface JsonFormatResult {
  readonly ok: boolean;
  readonly output: string;
  readonly error: string | null;
  readonly errorLine: number | null;
  readonly errorColumn: number | null;
}

function locateJsonError(input: string, message: string): { line: number; column: number } {
  const positionMatch = /position (\d+)/u.exec(message);
  const lineMatch = /line (\d+) column (\d+)/u.exec(message);
  if (lineMatch?.[1] !== undefined && lineMatch[2] !== undefined) {
    return {
      line: Number.parseInt(lineMatch[1], 10),
      column: Number.parseInt(lineMatch[2], 10),
    };
  }
  if (positionMatch?.[1] === undefined) return { line: 1, column: 1 };
  const position = Number.parseInt(positionMatch[1], 10);
  const prefix = input.slice(0, position);
  const lines = prefix.split('\n');
  return { line: lines.length, column: (lines[lines.length - 1]?.length ?? 0) + 1 };
}

export function formatJson(input: string, minify = false): JsonFormatResult {
  if (input.trim().length === 0) {
    return { ok: true, output: '', error: null, errorLine: null, errorColumn: null };
  }
  try {
    const parsed: unknown = JSON.parse(input);
    const output = minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
    return { ok: true, output, error: null, errorLine: null, errorColumn: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON.';
    const location = locateJsonError(input, message);
    return {
      ok: false,
      output: '',
      error: message,
      errorLine: location.line,
      errorColumn: location.column,
    };
  }
}

export interface CodecResult {
  readonly ok: boolean;
  readonly output: string;
  readonly error: string | null;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

export function encodeBase64Utf8(input: string): string {
  const bytes = textEncoder.encode(input);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
}

export function decodeBase64Utf8(input: string): CodecResult {
  try {
    const normalized = input.trim().replace(/-/gu, '+').replace(/_/gu, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const binary = globalThis.atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return { ok: true, output: textDecoder.decode(bytes), error: null };
  } catch (error) {
    return {
      ok: false,
      output: '',
      error: error instanceof Error ? error.message : 'Invalid Base64 input.',
    };
  }
}

export function encodeBase64UrlUtf8(input: string): string {
  return encodeBase64Utf8(input).replace(/\+/gu, '-').replace(/\//gu, '_').replace(/=+$/u, '');
}

export function decodeBase64UrlUtf8(input: string): CodecResult {
  return decodeBase64Utf8(input);
}

export interface JwtDecoded {
  readonly ok: boolean;
  readonly error: string | null;
  readonly header: string;
  readonly payload: string;
  readonly issuedAt: string | null;
  readonly expiresAt: string | null;
  readonly expired: boolean;
}

function formatTimestamp(seconds: unknown): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000).toISOString();
}

export function decodeJwt(token: string): JwtDecoded {
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return {
      ok: false,
      error: 'JWT must have three dot-separated segments.',
      header: '',
      payload: '',
      issuedAt: null,
      expiresAt: null,
      expired: false,
    };
  }
  try {
    const headerPart = parts[0] ?? '';
    const payloadPart = parts[1] ?? '';
    const headerObj: unknown = JSON.parse(decodeBase64UrlUtf8(headerPart).output);
    const payloadObj: unknown = JSON.parse(decodeBase64UrlUtf8(payloadPart).output);
    const payloadRecord =
      typeof payloadObj === 'object' && payloadObj !== null
        ? (payloadObj as Record<string, unknown>)
        : {};
    const expiresAt = formatTimestamp(payloadRecord['exp']);
    const issuedAt = formatTimestamp(payloadRecord['iat']);
    const exp = payloadRecord['exp'];
    const expired =
      typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 <= Date.now() : false;
    return {
      ok: true,
      error: null,
      header: JSON.stringify(headerObj, null, 2),
      payload: JSON.stringify(payloadObj, null, 2),
      issuedAt,
      expiresAt,
      expired,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Invalid JWT encoding.',
      header: '',
      payload: '',
      issuedAt: null,
      expiresAt: null,
      expired: false,
    };
  }
}

export function generateUuidV4(): string {
  return globalThis.crypto.randomUUID();
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
