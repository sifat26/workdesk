import { describe, expect, it } from 'vitest';
import {
  buildRegexSegments,
  convertTimestamp,
  decodeBase64UrlUtf8,
  decodeBase64Utf8,
  decodeJwt,
  decodeUrlComponent,
  encodeBase64UrlUtf8,
  encodeBase64Utf8,
  encodeUrlComponent,
  evaluateContrast,
  formatJson,
  formatSql,
  generateUuidV4,
  parseColor,
  parseQueryParams,
  sha256Hex,
  testRegex,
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

  it('encodes, decodes and parses URL components and query parameters', () => {
    const encoded = encodeUrlComponent('a b&c=d/é');
    expect(encoded).toBe('a%20b%26c%3Dd%2F%C3%A9');
    expect(decodeUrlComponent(encoded)).toEqual({ ok: true, output: 'a b&c=d/é', error: null });
    expect(decodeUrlComponent('%E0%A4%A').ok).toBe(false);

    expect(parseQueryParams('https://example.com/path?foo=bar&x=hello+world&x=two')).toEqual([
      { key: 'foo', value: 'bar' },
      { key: 'x', value: 'hello world' },
      { key: 'x', value: 'two' },
    ]);
    expect(parseQueryParams('?a=1&b=two%20words')).toEqual([
      { key: 'a', value: '1' },
      { key: 'b', value: 'two words' },
    ]);
    expect(parseQueryParams('plain text')).toEqual([{ key: 'plain text', value: '' }]);
    expect(parseQueryParams('')).toEqual([]);
  });

  it('tests regexes with flags, captures, matches and highlighted segments', () => {
    const result = testRegex('(\\w+)-(\\d+)', 'g', 'a-1 b-22');
    expect(result.ok).toBe(true);
    expect(result.error).toBeNull();
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0]).toEqual({ index: 0, value: 'a-1', groups: ['a', '1'] });
    expect(result.matches[1]).toEqual({ index: 4, value: 'b-22', groups: ['b', '22'] });

    const insensitive = testRegex('hello', 'i', 'HELLO world');
    expect(insensitive.matches).toHaveLength(1);

    const invalid = testRegex('(', 'g', 'abc');
    expect(invalid.ok).toBe(false);
    expect(invalid.error).not.toBeNull();
    expect(invalid.matches).toEqual([]);

    expect(
      buildRegexSegments('foo bar foo', [
        { index: 0, value: 'foo', groups: [] },
        { index: 8, value: 'foo', groups: [] },
      ]),
    ).toEqual([
      { text: 'foo', matched: true },
      { text: ' bar ', matched: false },
      { text: 'foo', matched: true },
    ]);
  });

  it('converts Unix timestamps between seconds, milliseconds and ISO/local formats', () => {
    const seconds = convertTimestamp('1700000000', 'seconds');
    expect(seconds.ok).toBe(true);
    expect(seconds.iso).toBe('2023-11-14T22:13:20.000Z');
    expect(seconds.milliseconds).toBe(1700000000000);
    expect(seconds.seconds).toBe(1700000000);
    expect(seconds.local).not.toBeNull();

    const milliseconds = convertTimestamp('1700000000000', 'milliseconds');
    expect(milliseconds.iso).toBe(seconds.iso);
    expect(convertTimestamp('1700000000', 'auto').iso).toBe(seconds.iso);
    expect(convertTimestamp('1700000000000', 'auto').iso).toBe(seconds.iso);
    expect(convertTimestamp('2023-11-14T22:13:20.000Z').iso).toBe(seconds.iso);

    expect(convertTimestamp('not-a-timestamp').ok).toBe(false);
    expect(convertTimestamp('').ok).toBe(false);
  });

  it('converts HEX/RGB/HSL colors and evaluates WCAG contrast ratios', () => {
    const red = parseColor('#f00');
    expect(red.ok).toBe(true);
    expect(red.hex).toBe('#ff0000');
    expect(red.rgb).toEqual({ r: 255, g: 0, b: 0 });
    expect(red.hsl).toEqual({ h: 0, s: 100, l: 50 });

    const blue = parseColor('rgb(0, 128, 255)');
    expect(blue.hex).toBe('#0080ff');
    expect(blue.rgb).toEqual({ r: 0, g: 128, b: 255 });

    const green = parseColor('hsl(120, 100%, 50%)');
    expect(green.hex).toBe('#00ff00');
    expect(green.rgb).toEqual({ r: 0, g: 255, b: 0 });

    expect(parseColor('not-a-color').ok).toBe(false);
    expect(parseColor('rgb(300, 0, 0)').ok).toBe(false);

    const blackOnWhite = evaluateContrast('#000000', '#ffffff');
    expect(blackOnWhite.ok).toBe(true);
    expect(blackOnWhite.ratio).toBe(21);
    expect(blackOnWhite.aaNormal).toBe(true);
    expect(blackOnWhite.aaaNormal).toBe(true);
    expect(evaluateContrast('#777777', '#777777').ratio).toBe(1);
    expect(evaluateContrast('nope', '#fff').ok).toBe(false);
  });

  it('formats SQL keywords with uppercase clauses and indented bodies', () => {
    expect(
      formatSql('select id, name from users where active = true order by name desc limit 10'),
    ).toBe(
      'SELECT\n  id, name\nFROM\n  users\nWHERE\n  active = TRUE\nORDER BY\n  name DESC\nLIMIT\n  10',
    );
    expect(formatSql("update users set name = 'Ada' where id = 1")).toBe(
      "UPDATE\n  users\nSET\n  name = 'Ada'\nWHERE\n  id = 1",
    );
    expect(formatSql('delete from users where id = 7')).toBe(
      'DELETE FROM\n  users\nWHERE\n  id = 7',
    );
    expect(formatSql("insert into users (id, name) values (1, 'a')")).toContain('INSERT INTO');
    expect(
      formatSql(
        'select u.id from users u left join orders o on o.user_id = u.id group by u.id order by u.id',
      ),
    ).toBe(
      'SELECT\n  u.id\nFROM\n  users u\nLEFT JOIN\n  orders o ON o.user_id = u.id\nGROUP BY\n  u.id\nORDER BY\n  u.id',
    );
    expect(formatSql("select 'from where' from users")).toBe(
      "SELECT\n  'from where'\nFROM\n  users",
    );
    expect(formatSql('   ')).toBe('');
  });
});
