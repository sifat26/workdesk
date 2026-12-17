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

export function encodeUrlComponent(input: string): string {
  return encodeURIComponent(input);
}

export function decodeUrlComponent(input: string): CodecResult {
  try {
    return { ok: true, output: decodeURIComponent(input), error: null };
  } catch {
    return { ok: false, output: '', error: 'Invalid percent-encoding in input.' };
  }
}

export interface QueryParam {
  readonly key: string;
  readonly value: string;
}

export function parseQueryParams(input: string): QueryParam[] {
  let raw = input.trim();
  if (raw.length === 0) return [];
  try {
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//u.test(raw)) raw = new URL(raw).search;
  } catch {
    return [];
  }
  if (raw.startsWith('?')) raw = raw.slice(1);
  if (raw.length === 0) return [];
  const params = new URLSearchParams(raw);
  const result: QueryParam[] = [];
  for (const [key, value] of params) result.push({ key, value });
  return result;
}

export interface RegexMatchResult {
  readonly index: number;
  readonly value: string;
  readonly groups: (string | null)[];
}

export interface RegexTestResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly matches: RegexMatchResult[];
}

export function testRegex(pattern: string, flags: string, input: string): RegexTestResult {
  if (pattern.length === 0) return { ok: true, error: null, matches: [] };
  try {
    const regex = new RegExp(pattern, flags);
    const matches: RegexMatchResult[] = [];
    if (flags.includes('g')) {
      let match = regex.exec(input);
      let guard = 0;
      while (match !== null && guard < 1000) {
        matches.push({
          index: match.index,
          value: match[0],
          groups: match.slice(1).map((group) => group ?? null),
        });
        if (match[0].length === 0) regex.lastIndex += 1;
        if (regex.lastIndex > input.length) break;
        match = regex.exec(input);
        guard += 1;
      }
    } else {
      const match = regex.exec(input);
      if (match !== null) {
        matches.push({
          index: match.index,
          value: match[0],
          groups: match.slice(1).map((group) => group ?? null),
        });
      }
    }
    return { ok: true, error: null, matches };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Invalid regular expression.',
      matches: [],
    };
  }
}

export interface HighlightSegment {
  readonly text: string;
  readonly matched: boolean;
}

export function buildRegexSegments(
  input: string,
  matches: readonly RegexMatchResult[],
): HighlightSegment[] {
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.value.length === 0) continue;
    if (match.index > cursor) {
      segments.push({ text: input.slice(cursor, match.index), matched: false });
    }
    segments.push({ text: match.value, matched: true });
    cursor = Math.min(input.length, match.index + match.value.length);
  }
  if (cursor < input.length) segments.push({ text: input.slice(cursor), matched: false });
  return segments;
}

export type TimestampUnit = 'auto' | 'seconds' | 'milliseconds';

export interface TimestampResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly iso: string | null;
  readonly local: string | null;
  readonly seconds: number | null;
  readonly milliseconds: number | null;
}

export function convertTimestamp(raw: string, unit: TimestampUnit = 'auto'): TimestampResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: 'Enter a Unix timestamp or ISO 8601 date.',
      iso: null,
      local: null,
      seconds: null,
      milliseconds: null,
    };
  }
  let milliseconds: number;
  if (/^-?\d+(?:\.\d+)?$/u.test(trimmed)) {
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric)) {
      return {
        ok: false,
        error: 'Timestamp must be a finite number.',
        iso: null,
        local: null,
        seconds: null,
        milliseconds: null,
      };
    }
    const resolvedUnit =
      unit === 'auto' ? (Math.abs(numeric) >= 100_000_000_000 ? 'milliseconds' : 'seconds') : unit;
    milliseconds = resolvedUnit === 'seconds' ? numeric * 1000 : numeric;
  } else {
    milliseconds = Date.parse(trimmed);
    if (Number.isNaN(milliseconds)) {
      return {
        ok: false,
        error: 'Unrecognized timestamp or date format.',
        iso: null,
        local: null,
        seconds: null,
        milliseconds: null,
      };
    }
  }
  const date = new Date(milliseconds);
  if (Number.isNaN(date.getTime())) {
    return {
      ok: false,
      error: 'Timestamp is outside the supported date range.',
      iso: null,
      local: null,
      seconds: null,
      milliseconds: null,
    };
  }
  return {
    ok: true,
    error: null,
    iso: date.toISOString(),
    local: date.toLocaleString(),
    seconds: milliseconds / 1000,
    milliseconds,
  };
}

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface HslColor {
  readonly h: number;
  readonly s: number;
  readonly l: number;
}

export interface ColorResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly hex: string | null;
  readonly rgb: RgbColor | null;
  readonly hsl: HslColor | null;
}

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function rgbToHexValue(rgb: RgbColor): string {
  const hex = [rgb.r, rgb.g, rgb.b]
    .map((channel) => clampChannel(channel).toString(16).padStart(2, '0'))
    .join('');
  return `#${hex}`;
}

function rgbToHslValue(rgb: RgbColor): HslColor {
  const red = rgb.r / 255;
  const green = rgb.g / 255;
  const blue = rgb.b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;
  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return {
    h: Math.round(hue) % 360,
    s: Math.round(saturation * 100),
    l: Math.round(lightness * 100),
  };
}

function hslToRgbValue(hsl: HslColor): RgbColor {
  const hue = ((hsl.h % 360) + 360) % 360;
  const saturation = Math.min(100, Math.max(0, hsl.s)) / 100;
  const lightness = Math.min(100, Math.max(0, hsl.l)) / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const match = lightness - chroma / 2;
  let channels: readonly [number, number, number];
  if (hue < 60) channels = [chroma, x, 0];
  else if (hue < 120) channels = [x, chroma, 0];
  else if (hue < 180) channels = [0, chroma, x];
  else if (hue < 240) channels = [0, x, chroma];
  else if (hue < 300) channels = [x, 0, chroma];
  else channels = [chroma, 0, x];
  const [red, green, blue] = channels;
  return {
    r: clampChannel((red + match) * 255),
    g: clampChannel((green + match) * 255),
    b: clampChannel((blue + match) * 255),
  };
}

export function rgbToString(rgb: RgbColor): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

export function hslToString(hsl: HslColor): string {
  return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

export function parseColor(input: string): ColorResult {
  const raw = input.trim();
  if (raw.length === 0) {
    return { ok: false, error: 'Enter a color value.', hex: null, rgb: null, hsl: null };
  }
  let rgb: RgbColor | null = null;
  const hexMatch = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/u.exec(raw);
  if (hexMatch?.[1] !== undefined) {
    let digits = hexMatch[1];
    if (digits.length === 3) {
      digits = digits
        .split('')
        .map((digit) => `${digit}${digit}`)
        .join('');
    }
    rgb = {
      r: Number.parseInt(digits.slice(0, 2), 16),
      g: Number.parseInt(digits.slice(2, 4), 16),
      b: Number.parseInt(digits.slice(4, 6), 16),
    };
  } else {
    const rgbMatch = /^rgba?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)/iu.exec(raw);
    if (rgbMatch !== null) {
      const red = Number(rgbMatch[1]);
      const green = Number(rgbMatch[2]);
      const blue = Number(rgbMatch[3]);
      if (
        [red, green, blue].every(
          (channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255,
        )
      ) {
        rgb = { r: Math.round(red), g: Math.round(green), b: Math.round(blue) };
      }
    } else {
      const hslMatch = /^hsla?\(\s*([0-9.]+)\s*[,\s]\s*([0-9.]+)%?\s*[,\s]\s*([0-9.]+)%?/iu.exec(
        raw,
      );
      if (hslMatch !== null) {
        const h = Number(hslMatch[1]);
        const s = Number(hslMatch[2]);
        const l = Number(hslMatch[3]);
        if ([h, s, l].every(Number.isFinite) && s >= 0 && s <= 100 && l >= 0 && l <= 100) {
          rgb = hslToRgbValue({ h, s, l });
        }
      }
    }
  }
  if (rgb === null) {
    return {
      ok: false,
      error: 'Unsupported color. Use HEX, rgb(), or hsl().',
      hex: null,
      rgb: null,
      hsl: null,
    };
  }
  return { ok: true, error: null, hex: rgbToHexValue(rgb), rgb, hsl: rgbToHslValue(rgb) };
}

export function relativeLuminance(rgb: RgbColor): number {
  const channel = (value: number): number => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(foreground: RgbColor, background: RgbColor): number {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ContrastEvaluation {
  readonly ok: boolean;
  readonly error: string | null;
  readonly ratio: number | null;
  readonly aaNormal: boolean;
  readonly aaaNormal: boolean;
  readonly foreground: RgbColor | null;
  readonly background: RgbColor | null;
}

export function evaluateContrast(
  foregroundInput: string,
  backgroundInput: string,
): ContrastEvaluation {
  const foreground = parseColor(foregroundInput);
  const background = parseColor(backgroundInput);
  if (!foreground.ok || foreground.rgb === null || !background.ok || background.rgb === null) {
    return {
      ok: false,
      error: 'Enter valid foreground and background colors.',
      ratio: null,
      aaNormal: false,
      aaaNormal: false,
      foreground: foreground.rgb,
      background: background.rgb,
    };
  }
  const ratio = contrastRatio(foreground.rgb, background.rgb);
  return {
    ok: true,
    error: null,
    ratio: Math.round(ratio * 100) / 100,
    aaNormal: ratio >= 4.5,
    aaaNormal: ratio >= 7,
    foreground: foreground.rgb,
    background: background.rgb,
  };
}

const SQL_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'OUTER',
  'CROSS',
  'GROUP',
  'BY',
  'ORDER',
  'LIMIT',
  'OFFSET',
  'HAVING',
  'INSERT',
  'INTO',
  'VALUES',
  'UPDATE',
  'SET',
  'DELETE',
  'UNION',
  'ALL',
  'AND',
  'OR',
  'ON',
  'AS',
  'ASC',
  'DESC',
  'DISTINCT',
  'IN',
  'NOT',
  'IS',
  'LIKE',
  'BETWEEN',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'TRUE',
  'FALSE',
  'NULL',
  'CREATE',
  'TABLE',
  'PRIMARY',
  'KEY',
  'FOREIGN',
  'REFERENCES',
  'DEFAULT',
]);

const SQL_MULTI_CLAUSES: readonly (readonly string[])[] = [
  ['LEFT', 'OUTER', 'JOIN'],
  ['RIGHT', 'OUTER', 'JOIN'],
  ['FULL', 'OUTER', 'JOIN'],
  ['INNER', 'JOIN'],
  ['LEFT', 'JOIN'],
  ['RIGHT', 'JOIN'],
  ['FULL', 'JOIN'],
  ['CROSS', 'JOIN'],
  ['GROUP', 'BY'],
  ['ORDER', 'BY'],
  ['INSERT', 'INTO'],
  ['DELETE', 'FROM'],
  ['UNION', 'ALL'],
];

const SQL_SINGLE_CLAUSES = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'HAVING',
  'LIMIT',
  'OFFSET',
  'UPDATE',
  'SET',
  'VALUES',
  'DELETE',
  'INSERT',
  'JOIN',
  'UNION',
]);

function tokenizeSql(input: string): string[] {
  const tokenPattern =
    /'(?:''|[^'])*'|"(?:[^"]|"")*"|`[^`]*`|[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[(),;.*=<>!+-]+/gu;
  const tokens: string[] = [];
  for (const match of input.matchAll(tokenPattern)) {
    const token = match[0];
    if (/^[A-Za-z_][A-Za-z0-9_]*$/u.test(token) && SQL_KEYWORDS.has(token.toUpperCase())) {
      tokens.push(token.toUpperCase());
    } else {
      tokens.push(token);
    }
  }
  return tokens;
}

function isSqlOperator(token: string): boolean {
  return /^(?:[-=<>!+]+|\*|<=|>=|<>|!=)$/u.test(token);
}

function joinSqlTokens(tokens: readonly string[]): string {
  let output = '';
  let previous: string | undefined;
  for (const token of tokens) {
    if (previous === undefined) {
      output = token;
    } else if (token === ',' || token === ';' || token === ')' || token === '.') {
      output += token;
    } else if (previous === '(' || previous === '.') {
      output += token;
    } else if (token === '(') {
      output += SQL_KEYWORDS.has(previous.toUpperCase()) ? ` ${token}` : token;
    } else if (isSqlOperator(previous)) {
      output += ` ${token}`;
    } else if (isSqlOperator(token)) {
      output += ` ${token}`;
    } else {
      output += ` ${token}`;
    }
    previous = token;
  }
  return output;
}

function matchSqlClause(tokens: readonly string[], index: number): number {
  for (const clause of SQL_MULTI_CLAUSES) {
    if (
      index + clause.length <= tokens.length &&
      clause.every((word, offset) => tokens[index + offset]?.toUpperCase() === word)
    ) {
      return clause.length;
    }
  }
  const first = tokens[index]?.toUpperCase();
  return first !== undefined && SQL_SINGLE_CLAUSES.has(first) ? 1 : 0;
}

export function formatSql(input: string): string {
  const tokens = tokenizeSql(input);
  if (tokens.length === 0) return '';
  const lines: string[] = [];
  let clause: string[] = [];
  let body: string[] = [];
  const flush = (): void => {
    if (clause.length === 0 && body.length === 0) return;
    if (clause.length === 0) {
      lines.push(joinSqlTokens(body));
    } else if (body.length === 0) {
      lines.push(clause.join(' '));
    } else {
      lines.push(`${clause.join(' ')}\n  ${joinSqlTokens(body)}`);
    }
    clause = [];
    body = [];
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const clauseLength = matchSqlClause(tokens, index);
    if (clauseLength > 0) {
      flush();
      clause = tokens.slice(index, index + clauseLength);
      index += clauseLength - 1;
      continue;
    }
    const token = tokens[index];
    if (token === ';' && body.length > 0) {
      body.push(token);
      continue;
    }
    if (token !== undefined) body.push(token);
  }
  flush();
  return lines.join('\n').replace(/ ;$/u, ';');
}
