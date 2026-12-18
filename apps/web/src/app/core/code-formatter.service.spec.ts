import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FormatterSettings } from './code-formatter.service';
import {
  CodeFormatterService,
  DEFAULT_FORMATTER_SETTINGS,
  FORMATTER_STORAGE_KEY,
  MAX_FORMATTER_INPUT_BYTES,
  detectFormatterLanguage,
  formatSql,
  formatXml,
  stripJsonComments,
} from './code-formatter.service';

function withSettings(overrides: Partial<FormatterSettings> = {}): FormatterSettings {
  return { ...DEFAULT_FORMATTER_SETTINGS, ...overrides };
}

function expectSuccess(
  result: Awaited<ReturnType<CodeFormatterService['format']>>,
): Extract<Awaited<ReturnType<CodeFormatterService['format']>>, { ok: true }> {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`Expected formatting success, got: ${result.error}`);
  return result;
}

describe('CodeFormatterService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe('contract, detection and settings', () => {
    it('exposes default settings, storage key and size limit', () => {
      expect(DEFAULT_FORMATTER_SETTINGS).toEqual({
        tabWidth: 2,
        singleQuote: true,
        semi: true,
        printWidth: 100,
        trailingComma: 'all',
        htmlWhitespaceSensitivity: 'css',
        formatOnSave: false,
      });
      expect(FORMATTER_STORAGE_KEY).toBe('workdesk.formatterSettings');
      expect(MAX_FORMATTER_INPUT_BYTES).toBe(1024 * 1024);
    });

    it('detects formatter languages by extension', () => {
      const cases = [
        ['src/app.js', 'javascript'],
        ['src/app.jsx', 'javascript'],
        ['src/app.mjs', 'javascript'],
        ['src/app.cjs', 'javascript'],
        ['src/app.ts', 'typescript'],
        ['src/App.TSX', 'typescript'],
        ['data.json', 'json'],
        ['tsconfig.jsonc', 'jsonc'],
        ['styles.css', 'css'],
        ['styles.scss', 'scss'],
        ['styles.less', 'less'],
        ['index.html', 'html'],
        ['legacy.htm', 'html'],
        ['README.md', 'markdown'],
        ['GUIDE.markdown', 'markdown'],
        ['config.yaml', 'yaml'],
        ['config.yml', 'yaml'],
        ['schema.graphql', 'graphql'],
        ['query.gql', 'graphql'],
        ['C:\\temp\\data.XML', 'xml'],
        ['query.sql', 'sql'],
        ['notes.txt', 'plaintext'],
        ['README', 'plaintext'],
        ['', 'plaintext'],
      ] as const;

      for (const [filename, expected] of cases) {
        expect(detectFormatterLanguage(filename)).toBe(expected);
      }
    });

    it('loads defaults when storage is empty, malformed or invalid', () => {
      const service = TestBed.inject(CodeFormatterService);
      expect(service.settings()).toEqual(DEFAULT_FORMATTER_SETTINGS);
      expect(service.loadSettings()).toEqual(DEFAULT_FORMATTER_SETTINGS);

      localStorage.setItem(FORMATTER_STORAGE_KEY, '{not valid json');
      expect(service.loadSettings()).toEqual(DEFAULT_FORMATTER_SETTINGS);

      localStorage.setItem(
        FORMATTER_STORAGE_KEY,
        JSON.stringify({
          tabWidth: 3,
          singleQuote: 'no',
          semi: 1,
          printWidth: 90,
          trailingComma: 'sometimes',
          htmlWhitespaceSensitivity: 'weird',
          formatOnSave: 'yes',
          extra: 'ignored',
        }),
      );
      const sanitized = service.loadSettings();
      expect(sanitized).toEqual(DEFAULT_FORMATTER_SETTINGS);
      expect('extra' in sanitized).toBe(false);
    });

    it('loads and validates stored partial preferences', () => {
      localStorage.setItem(
        FORMATTER_STORAGE_KEY,
        JSON.stringify({
          tabWidth: 4,
          singleQuote: false,
          trailingComma: 'none',
          printWidth: 90,
        }),
      );

      const service = TestBed.inject(CodeFormatterService);

      expect(service.settings()).toEqual(
        withSettings({ tabWidth: 4, singleQuote: false, trailingComma: 'none' }),
      );
    });

    it('updates, saves and persists validated settings', () => {
      const service = TestBed.inject(CodeFormatterService);

      service.updateSettings({
        tabWidth: 4,
        singleQuote: false,
        printWidth: 80,
        formatOnSave: true,
        tabWidthIgnored: 99,
      } as Partial<FormatterSettings>);
      const updated = withSettings({
        tabWidth: 4,
        singleQuote: false,
        printWidth: 80,
        formatOnSave: true,
      });
      expect(service.settings()).toEqual(updated);
      expect(JSON.parse(localStorage.getItem(FORMATTER_STORAGE_KEY) ?? '{}')).toEqual(updated);

      const valid = withSettings({
        tabWidth: 2,
        singleQuote: true,
        semi: false,
        printWidth: 120,
        trailingComma: 'es5',
        htmlWhitespaceSensitivity: 'strict',
        formatOnSave: true,
      });
      service.saveSettings(valid);
      expect(service.settings()).toEqual(valid);
      expect(JSON.parse(localStorage.getItem(FORMATTER_STORAGE_KEY) ?? '{}')).toEqual(valid);

      const invalid = {
        tabWidth: 3,
        singleQuote: 'yes',
        semi: null,
        printWidth: 90,
        trailingComma: 'sometimes',
        htmlWhitespaceSensitivity: 'weird',
        formatOnSave: 1,
      } as unknown as FormatterSettings;
      service.saveSettings(invalid);
      expect(service.settings()).toEqual(DEFAULT_FORMATTER_SETTINGS);

      TestBed.resetTestingModule();
      service.saveSettings(valid);
      const restored = TestBed.inject(CodeFormatterService);
      expect(restored.settings()).toEqual(valid);
      expect(restored.loadSettings()).toEqual(valid);
    });

    it('keeps working in memory when localStorage is unavailable', () => {
      vi.stubGlobal('localStorage', {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
      });

      const service = TestBed.inject(CodeFormatterService);
      expect(service.settings()).toEqual(DEFAULT_FORMATTER_SETTINGS);

      service.updateSettings({ tabWidth: 4, singleQuote: false });
      expect(service.settings()).toEqual(withSettings({ tabWidth: 4, singleQuote: false }));
      expect(service.loadSettings()).toEqual(DEFAULT_FORMATTER_SETTINGS);
    });
  });

  describe('Prettier-backed formatting', () => {
    it('formats JavaScript with quote, semi and tab-width settings', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const single = expectSuccess(
        await service.format("const message={text:'hello'}", 'src/app.js'),
      );
      expect(single).toEqual({
        ok: true,
        formatted: "const message = { text: 'hello' };\n",
        language: 'javascript',
      });

      const double = expectSuccess(
        await service.format(
          "const message={text:'hello'}",
          'src/app.js',
          withSettings({ singleQuote: false, semi: false }),
        ),
      );
      expect(double).toEqual({
        ok: true,
        formatted: 'const message = { text: "hello" }\n',
        language: 'javascript',
      });

      const indented = expectSuccess(
        await service.format(
          "function greet(){return 'hi'}",
          'src/app.js',
          withSettings({ tabWidth: 4 }),
        ),
      );
      expect(indented.formatted).toBe("function greet() {\n    return 'hi';\n}\n");
    });

    it('formats JavaScript with the trailing comma and print width options', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const compact = expectSuccess(
        await service.format(
          'const values={first:1,second:2,third:3}',
          'values.js',
          withSettings({ trailingComma: 'none' }),
        ),
      );
      expect(compact.formatted).toBe('const values = { first: 1, second: 2, third: 3 };\n');

      const wrapped = expectSuccess(
        await service.format(
          'const values={firstValue:1111111111,secondValue:2222222222,thirdValue:3333333333}',
          'values.js',
          withSettings({ printWidth: 80, trailingComma: 'all' }),
        ),
      );
      expect(wrapped.formatted).toContain('const values = {\n');
      expect(wrapped.formatted).toContain('thirdValue: 3333333333,\n');
    });

    it('formats JSX using the babel parser', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const result = expectSuccess(
        await service.format('const view=<div className="card">Hi</div>;', 'view.jsx'),
      );

      expect(result.language).toBe('javascript');
      expect(result.formatted).toBe('const view = <div className="card">Hi</div>;\n');
    });

    it('formats TypeScript and TSX using the typescript parser', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const ts = expectSuccess(
        await service.format(
          'interface User{name:string;age:number} const user:User={name:"Ada",age:42}',
          'user.ts',
          withSettings({ singleQuote: true }),
        ),
      );
      expect(ts.language).toBe('typescript');
      expect(ts.formatted).toBe(
        "interface User {\n  name: string;\n  age: number;\n}\nconst user: User = { name: 'Ada', age: 42 };\n",
      );

      const tsx = expectSuccess(await service.format('const el=<span>Hi</span>;', 'el.tsx'));
      expect(tsx.language).toBe('typescript');
      expect(tsx.formatted).toBe('const el = <span>Hi</span>;\n');
    });

    it('formats JSON with the requested indentation', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const result = expectSuccess(
        await service.format(
          '{\n"name":"Ada",\n"items":[1,2]\n}',
          'data.json',
          withSettings({ tabWidth: 4 }),
        ),
      );

      expect(result).toEqual({
        ok: true,
        formatted: '{\n    "name": "Ada",\n    "items": [1, 2]\n}\n',
        language: 'json',
      });
    });

    it('strips comments and trailing commas safely from JSONC sources', () => {
      const source = `{
  // line comment
  "url": "https://example.com/a//b",
  "escaped": "value \\" // not comment",
  "nested": [1, 2,],
  /* block
     comment */
  "last": true,
}`;

      const stripped = stripJsonComments(source);

      expect(stripped).not.toContain('// line comment');
      expect(stripped).not.toContain('/* block');
      expect(stripped.split('\n')).toHaveLength(source.split('\n').length);
      expect(JSON.parse(stripped)).toEqual({
        url: 'https://example.com/a//b',
        escaped: 'value " // not comment',
        nested: [1, 2],
        last: true,
      });
      expect(stripJsonComments('{"a":1,}')).toBe('{"a":1}');
      expect(stripJsonComments('{"url":"https://example.com//keep"}')).toBe(
        '{"url":"https://example.com//keep"}',
      );
    });

    it('formats JSONC after safely stripping comments and trailing commas', async () => {
      const service = TestBed.inject(CodeFormatterService);
      const source = `{
  // profile
  "name": "Ada", /* inline */
  "url": "https://example.com//profile",
  "items": [1, 2,],
}`;

      const result = expectSuccess(await service.format(source, 'profile.jsonc'));

      expect(result.language).toBe('jsonc');
      expect(result.formatted).not.toContain('// profile');
      expect(result.formatted).not.toContain('/* inline */');
      expect(JSON.parse(result.formatted)).toEqual({
        name: 'Ada',
        url: 'https://example.com//profile',
        items: [1, 2],
      });
    });

    it('formats CSS, SCSS and LESS', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const css = expectSuccess(
        await service.format(
          'body{color:red;margin:0  1px}.card{display:flex;gap:4px}',
          'styles.css',
          withSettings({ tabWidth: 4 }),
        ),
      );
      expect(css).toEqual({
        ok: true,
        formatted:
          'body {\n    color: red;\n    margin: 0 1px;\n}\n.card {\n    display: flex;\n    gap: 4px;\n}\n',
        language: 'css',
      });

      const scss = expectSuccess(
        await service.format('$color:red;.a{color:$color; .b{margin:0}}', 'styles.scss'),
      );
      expect(scss.language).toBe('scss');
      expect(scss.formatted).toContain('$color: red;');
      expect(scss.formatted).toContain('color: $color;');

      const less = expectSuccess(
        await service.format('@color:red;.a{color:@color}', 'styles.less'),
      );
      expect(less.language).toBe('less');
      expect(less.formatted).toContain('@color: red;');
      expect(less.formatted).toContain('color: @color;');
    });

    it('formats HTML and respects htmlWhitespaceSensitivity', async () => {
      const service = TestBed.inject(CodeFormatterService);
      const source = '<div><span>a</span> <span>b</span></div>';

      const css = expectSuccess(await service.format(source, 'index.html'));
      expect(css).toEqual({
        ok: true,
        formatted: '<div><span>a</span> <span>b</span></div>\n',
        language: 'html',
      });

      const ignored = expectSuccess(
        await service.format(
          source,
          'index.html',
          withSettings({ htmlWhitespaceSensitivity: 'ignore' }),
        ),
      );
      expect(ignored.formatted).toBe('<div>\n  <span>a</span>\n  <span>b</span>\n</div>\n');

      const strict = expectSuccess(
        await service.format(
          source,
          'index.html',
          withSettings({ htmlWhitespaceSensitivity: 'strict' }),
        ),
      );
      expect(strict.formatted).toBe('<div><span>a</span> <span>b</span></div>\n');
    });

    it('formats HTML with embedded script and style content', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const result = expectSuccess(
        await service.format(
          '<div><script>const x={a:1}</script><style>a{color:red}</style></div>',
          'index.html',
        ),
      );

      expect(result.formatted).toContain('const x = { a: 1 };');
      expect(result.formatted).toContain('color: red;');
    });

    it('formats Markdown, YAML and GraphQL', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const markdown = expectSuccess(
        await service.format('# Title\n\n-   one\n-   two', 'README.md'),
      );
      expect(markdown).toEqual({
        ok: true,
        formatted: '# Title\n\n- one\n- two\n',
        language: 'markdown',
      });

      const yaml = expectSuccess(
        await service.format('name:   Ada\nitems:\n    -   1\n    -   2', 'config.yaml'),
      );
      expect(yaml).toEqual({
        ok: true,
        formatted: 'name: Ada\nitems:\n  - 1\n  - 2\n',
        language: 'yaml',
      });

      const graphql = expectSuccess(
        await service.format('query{user(id:1){name}}', 'schema.graphql'),
      );
      expect(graphql).toEqual({
        ok: true,
        formatted: 'query {\n  user(id: 1) {\n    name\n  }\n}\n',
        language: 'graphql',
      });
    });

    it('uses settings overrides without changing service settings', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const result = expectSuccess(
        await service.format(
          "const x={label:'value'}",
          'x.js',
          withSettings({ singleQuote: false, tabWidth: 4 }),
        ),
      );

      expect(result.formatted).toBe('const x = { label: "value" };\n');
      expect(service.settings()).toEqual(DEFAULT_FORMATTER_SETTINGS);
    });
  });

  describe('XML and SQL fallbacks', () => {
    it('formats XML with nested tags, attributes, comments, CDATA, PI and self-closing tags', async () => {
      const service = TestBed.inject(CodeFormatterService);
      const source =
        '<?xml version="1.0"?><root id="1"><!-- note --><item name="a"/><item name="b">text</item><data><![CDATA[<raw> & text]]></data></root>';
      const expected =
        '<?xml version="1.0"?>\n<root id="1">\n  <!-- note -->\n  <item name="a"/>\n  <item name="b">\n    text\n  </item>\n  <data>\n    <![CDATA[<raw> & text]]>\n  </data>\n</root>\n';

      expect(formatXml(source)).toBe(expected);

      const result = expectSuccess(await service.format(source, 'data.xml'));
      expect(result).toEqual({ ok: true, formatted: expected, language: 'xml' });

      const indented = expectSuccess(
        await service.format(source, 'data.xml', withSettings({ tabWidth: 4 })),
      );
      expect(indented.formatted).toContain('\n    <item name="a"/>\n');
      expect(indented.formatted).toContain('\n        text\n');
    });

    it('preserves XML doctypes and returns empty output for whitespace-only input', () => {
      expect(formatXml('<!DOCTYPE note [<!ENTITY x "y">]><note><child/></note>')).toBe(
        '<!DOCTYPE note [<!ENTITY x "y">]>\n<note>\n  <child/>\n</note>\n',
      );
      expect(formatXml('   \n\t ')).toBe('');
    });

    it('formats SQL with uppercase keywords, clauses, indentation and preserved literals', async () => {
      const service = TestBed.inject(CodeFormatterService);
      const source =
        "select id, name, 'select from where' as label from users u left join orders o on o.user_id = u.id and o.status = 'paid' where u.active = 1 and u.name = 'O''Brien' -- keep this\n order by u.name desc limit 10";
      const expected =
        "SELECT id, name, 'select from where' AS label\nFROM users u\nLEFT JOIN orders o ON o.user_id = u.id\n  AND o.status = 'paid'\nWHERE u.active = 1\n  AND u.name = 'O''Brien' -- keep this\nORDER BY u.name DESC\nLIMIT 10\n";

      expect(formatSql(source)).toBe(expected);

      const result = expectSuccess(await service.format(source, 'query.sql'));
      expect(result).toEqual({ ok: true, formatted: expected, language: 'sql' });
    });

    it('formats SQL subqueries, aggregate calls, comments and DML statements', () => {
      expect(
        formatSql(
          'select id from users where id in (select user_id from orders where total > 10) order by id',
        ),
      ).toBe(
        'SELECT id\nFROM users\nWHERE id IN (\n  SELECT user_id\n  FROM orders\n  WHERE total > 10\n)\nORDER BY id\n',
      );

      expect(formatSql('select count(*) as total, /* keep */ upper(name) from users')).toBe(
        'SELECT COUNT(*) AS total, /* keep */ upper(name)\nFROM users\n',
      );

      expect(formatSql("insert into users (id,name) values (1,'Ada'),(2,'Bob')")).toBe(
        "INSERT INTO users (id, name)\nVALUES (1, 'Ada'), (2, 'Bob')\n",
      );

      expect(formatSql("update users set name='Ada', age=30 where id=1")).toBe(
        "UPDATE users\nSET name = 'Ada', age = 30\nWHERE id = 1\n",
      );

      expect(formatSql('delete from users where id = 1')).toBe('DELETE FROM users\nWHERE id = 1\n');
    });

    it('applies tabWidth to SQL fallback indentation and handles empty input', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const result = expectSuccess(
        await service.format(
          'select id from items where active = 1 and hidden = 0',
          'items.sql',
          withSettings({ tabWidth: 4 }),
        ),
      );
      expect(result.formatted).toBe(
        'SELECT id\nFROM items\nWHERE active = 1\n    AND hidden = 0\n',
      );
      expect(formatSql('  \n ')).toBe('');
    });
  });

  describe('errors, guards and plaintext', () => {
    it('returns a sanitized syntax error and location for invalid JavaScript', async () => {
      const service = TestBed.inject(CodeFormatterService);
      const source = 'const = ;';

      const result = await service.format(source, 'broken.js');

      expect(result.ok).toBe(false);
      if (result.ok) throw new Error('Expected syntax failure');
      expect(result.error).toContain('Unexpected token');
      expect(result.error).not.toContain(source);
      expect(result.error.length).toBeLessThanOrEqual(300);
      expect(result.location).toEqual({ line: 1, column: 7 });
    });

    it('reports locations for invalid JSON and JSONC sources', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const json = await service.format('{"a": }', 'broken.json');
      expect(json.ok).toBe(false);
      if (!json.ok) {
        expect(json.location).toEqual({ line: 1, column: 7 });
        expect(json.error).not.toContain('{"a": }');
      }

      const jsonc = await service.format('{\n  // comment\n  "a": 1,\n  "b":\n}', 'broken.jsonc');
      expect(jsonc.ok).toBe(false);
      if (!jsonc.ok) {
        expect(jsonc.location).toEqual({ line: 5, column: 1 });
        expect(jsonc.error.length).toBeLessThanOrEqual(300);
      }
    });

    it('reports locations for invalid GraphQL and CSS sources', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const graphql = await service.format('query {', 'broken.graphql');
      expect(graphql.ok).toBe(false);
      if (!graphql.ok) expect(graphql.location).toEqual({ line: 1, column: 8 });

      const css = await service.format('a { color: red;', 'broken.css');
      expect(css.ok).toBe(false);
      if (!css.ok) expect(css.location).toEqual({ line: 1, column: 1 });
    });

    it('rejects inputs over the 1 MB UTF-8 byte limit', async () => {
      const service = TestBed.inject(CodeFormatterService);

      const ascii = await service.format('a'.repeat(MAX_FORMATTER_INPUT_BYTES + 1), 'big.txt');
      expect(ascii.ok).toBe(false);
      if (!ascii.ok) {
        expect(ascii.error).toContain('1 MB');
        expect(ascii.error).toContain('1048576');
        expect(ascii.location).toBeUndefined();
      }

      const multibyte = 'é'.repeat(Math.floor(MAX_FORMATTER_INPUT_BYTES / 2) + 1);
      expect(multibyte.length).toBeLessThan(MAX_FORMATTER_INPUT_BYTES);
      const multiResult = await service.format(multibyte, 'big.txt');
      expect(multiResult.ok).toBe(false);

      const exact = 'a'.repeat(MAX_FORMATTER_INPUT_BYTES);
      const exactResult = await service.format(exact, 'exact.txt');
      expect(exactResult).toEqual({ ok: true, formatted: exact, language: 'plaintext' });
    });

    it('returns plaintext unchanged without loading Prettier', async () => {
      const service = TestBed.inject(CodeFormatterService);
      const source = '  plain text\r\nwith lines  ';

      const result = await service.format(source, 'notes.unknown');

      expect(result).toEqual({ ok: true, formatted: source, language: 'plaintext' });
      expect(await service.format(source, 'README')).toEqual({
        ok: true,
        formatted: source,
        language: 'plaintext',
      });
    });
  });
});
