import { Injectable, signal } from '@angular/core';
import type { Options, Plugin } from 'prettier';

export type FormatterLanguage =
  | 'javascript'
  | 'typescript'
  | 'json'
  | 'jsonc'
  | 'css'
  | 'scss'
  | 'less'
  | 'html'
  | 'markdown'
  | 'yaml'
  | 'graphql'
  | 'xml'
  | 'sql'
  | 'plaintext';

export type TabWidth = 2 | 4;
export type PrintWidth = 80 | 100 | 120;
export type TrailingComma = 'all' | 'es5' | 'none';
export type HtmlWhitespaceSensitivity = 'css' | 'strict' | 'ignore';

export interface FormatterSettings {
  tabWidth: TabWidth;
  singleQuote: boolean;
  semi: boolean;
  printWidth: PrintWidth;
  trailingComma: TrailingComma;
  htmlWhitespaceSensitivity: HtmlWhitespaceSensitivity;
  formatOnSave: boolean;
}

export const DEFAULT_FORMATTER_SETTINGS: FormatterSettings = {
  tabWidth: 2,
  singleQuote: true,
  semi: true,
  printWidth: 100,
  trailingComma: 'all',
  htmlWhitespaceSensitivity: 'css',
  formatOnSave: false,
};

export interface FormatterErrorLocation {
  line: number;
  column: number;
}

export type FormatterResult =
  | { ok: true; formatted: string; language: string }
  | { ok: false; error: string; location?: FormatterErrorLocation };

export const FORMATTER_STORAGE_KEY = 'workdesk.formatterSettings';
export const MAX_FORMATTER_INPUT_BYTES = 1024 * 1024;

type PrettierLanguage = Exclude<FormatterLanguage, 'xml' | 'sql' | 'plaintext'>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTabWidth(value: unknown): value is TabWidth {
  return value === 2 || value === 4;
}

function isPrintWidth(value: unknown): value is PrintWidth {
  return value === 80 || value === 100 || value === 120;
}

function isTrailingComma(value: unknown): value is TrailingComma {
  return value === 'all' || value === 'es5' || value === 'none';
}

function isHtmlWhitespaceSensitivity(value: unknown): value is HtmlWhitespaceSensitivity {
  return value === 'css' || value === 'strict' || value === 'ignore';
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function sanitizeSettings(input: unknown, base: FormatterSettings): FormatterSettings {
  if (!isRecord(input)) return { ...base };
  const tabWidth = input['tabWidth'];
  const singleQuote = input['singleQuote'];
  const semi = input['semi'];
  const printWidth = input['printWidth'];
  const trailingComma = input['trailingComma'];
  const htmlWhitespaceSensitivity = input['htmlWhitespaceSensitivity'];
  const formatOnSave = input['formatOnSave'];
  return {
    tabWidth: isTabWidth(tabWidth) ? tabWidth : base.tabWidth,
    singleQuote: isBoolean(singleQuote) ? singleQuote : base.singleQuote,
    semi: isBoolean(semi) ? semi : base.semi,
    printWidth: isPrintWidth(printWidth) ? printWidth : base.printWidth,
    trailingComma: isTrailingComma(trailingComma) ? trailingComma : base.trailingComma,
    htmlWhitespaceSensitivity: isHtmlWhitespaceSensitivity(htmlWhitespaceSensitivity)
      ? htmlWhitespaceSensitivity
      : base.htmlWhitespaceSensitivity,
    formatOnSave: isBoolean(formatOnSave) ? formatOnSave : base.formatOnSave,
  };
}

export function detectFormatterLanguage(filename: string): FormatterLanguage {
  const base = filename.split(/[\\/]/u).pop() ?? '';
  const dotIndex = base.lastIndexOf('.');
  const extension = dotIndex >= 0 ? base.slice(dotIndex + 1).toLowerCase() : '';
  switch (extension) {
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'cjs':
      return 'javascript';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'json':
      return 'json';
    case 'jsonc':
      return 'jsonc';
    case 'css':
      return 'css';
    case 'scss':
      return 'scss';
    case 'less':
      return 'less';
    case 'html':
    case 'htm':
      return 'html';
    case 'md':
    case 'markdown':
      return 'markdown';
    case 'yaml':
    case 'yml':
      return 'yaml';
    case 'graphql':
    case 'gql':
      return 'graphql';
    case 'xml':
      return 'xml';
    case 'sql':
      return 'sql';
    default:
      return 'plaintext';
  }
}

function stripJsonCommentsPass(source: string): string {
  let result = '';
  let inString = false;
  let index = 0;
  while (index < source.length) {
    const char = source[index] ?? '';
    const next = source[index + 1] ?? '';
    if (inString) {
      result += char;
      if (char === '\\' && index + 1 < source.length) {
        result += next;
        index += 2;
        continue;
      }
      if (char === '"') inString = false;
      index += 1;
      continue;
    }
    if (char === '"') {
      inString = true;
      result += char;
      index += 1;
      continue;
    }
    if (char === '/' && next === '/') {
      result += '  ';
      index += 2;
      while (index < source.length) {
        const current = source[index] ?? '';
        if (current === '\n' || current === '\r') break;
        result += ' ';
        index += 1;
      }
      continue;
    }
    if (char === '/' && next === '*') {
      result += '  ';
      index += 2;
      while (index < source.length) {
        const current = source[index] ?? '';
        const following = source[index + 1] ?? '';
        if (current === '*' && following === '/') {
          result += '  ';
          index += 2;
          break;
        }
        result += current === '\n' || current === '\r' ? current : ' ';
        index += 1;
      }
      continue;
    }
    result += char;
    index += 1;
  }
  return result;
}

function stripTrailingJsonCommas(source: string): string {
  let result = '';
  let inString = false;
  let index = 0;
  while (index < source.length) {
    const char = source[index] ?? '';
    const next = source[index + 1] ?? '';
    if (inString) {
      result += char;
      if (char === '\\' && index + 1 < source.length) {
        result += next;
        index += 2;
        continue;
      }
      if (char === '"') inString = false;
      index += 1;
      continue;
    }
    if (char === '"') {
      inString = true;
      result += char;
      index += 1;
      continue;
    }
    if (char === ',') {
      let lookahead = index + 1;
      while (lookahead < source.length) {
        const current = source[lookahead] ?? '';
        if (current === ' ' || current === '\t' || current === '\n' || current === '\r') {
          lookahead += 1;
          continue;
        }
        break;
      }
      const nextSignificant = source[lookahead];
      if (nextSignificant === '}' || nextSignificant === ']') {
        index += 1;
        continue;
      }
    }
    result += char;
    index += 1;
  }
  return result;
}

export function stripJsonComments(source: string): string {
  return stripTrailingJsonCommas(stripJsonCommentsPass(source));
}

function tokenizeXml(source: string): XmlToken[] {
  const normalized = source.replace(/\r\n?/gu, '\n');
  const tokens: XmlToken[] = [];
  let index = 0;
  while (index < normalized.length) {
    if (normalized[index] !== '<') {
      const nextOpen = normalized.indexOf('<', index);
      const end = nextOpen === -1 ? normalized.length : nextOpen;
      tokens.push({ kind: 'text', value: normalized.slice(index, end) });
      index = end;
      continue;
    }
    if (normalized.startsWith('<!--', index)) {
      const end = readUntilTerminator(normalized, index + 4, '-->');
      tokens.push({ kind: 'comment', value: normalized.slice(index, end) });
      index = end;
      continue;
    }
    if (normalized.startsWith('<![CDATA[', index)) {
      const end = readUntilTerminator(normalized, index + 9, ']]>');
      tokens.push({ kind: 'cdata', value: normalized.slice(index, end) });
      index = end;
      continue;
    }
    if (normalized.startsWith('<?', index)) {
      const terminatorIndex = normalized.indexOf('?>', index + 2);
      const end =
        terminatorIndex === -1
          ? readUntilTerminator(normalized, index + 2, '>')
          : terminatorIndex + 2;
      tokens.push({ kind: 'pi', value: normalized.slice(index, end) });
      index = end;
      continue;
    }
    if (normalized.startsWith('<!', index)) {
      const end = findDoctypeEnd(normalized, index);
      const safeEnd = end === -1 ? normalized.length : end + 1;
      tokens.push({ kind: 'doctype', value: normalized.slice(index, safeEnd) });
      index = safeEnd;
      continue;
    }
    const tagEnd = findTagEnd(normalized, index + 1);
    if (tagEnd === -1) {
      tokens.push({ kind: 'text', value: normalized.slice(index) });
      break;
    }
    const raw = normalized.slice(index, tagEnd + 1);
    if (raw.startsWith('</')) {
      tokens.push({ kind: 'close', value: raw });
    } else if (/\/\s*>$/u.test(raw)) {
      tokens.push({ kind: 'self', value: raw });
    } else {
      tokens.push({ kind: 'open', value: raw });
    }
    index = tagEnd + 1;
  }
  return tokens;
}

type XmlTokenKind = 'open' | 'close' | 'self' | 'comment' | 'cdata' | 'pi' | 'doctype' | 'text';

interface XmlToken {
  readonly kind: XmlTokenKind;
  readonly value: string;
}

function readUntilTerminator(source: string, start: number, terminator: string): number {
  const found = source.indexOf(terminator, start);
  return found === -1 ? source.length : found + terminator.length;
}

function findTagEnd(source: string, start: number): number {
  let quote: string | null = null;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index] ?? '';
    if (quote !== null) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '>') return index;
  }
  return -1;
}

function findDoctypeEnd(source: string, start: number): number {
  let quote: string | null = null;
  let bracketDepth = 0;
  for (let index = start + 2; index < source.length; index += 1) {
    const char = source[index] ?? '';
    if (quote !== null) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '[') {
      bracketDepth += 1;
      continue;
    }
    if (char === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      continue;
    }
    if (char === '>' && bracketDepth === 0) return index;
  }
  return -1;
}

function formatXmlSource(source: string, tabWidth: TabWidth): string {
  const tokens = tokenizeXml(source);
  const indentUnit = ' '.repeat(tabWidth);
  const lines: string[] = [];
  let depth = 0;
  for (const token of tokens) {
    if (token.kind === 'text') {
      const text = token.value.trim();
      if (text.length > 0) lines.push(`${indentUnit.repeat(depth)}${text}`);
      continue;
    }
    if (token.kind === 'close') {
      depth = Math.max(0, depth - 1);
      lines.push(`${indentUnit.repeat(depth)}${token.value}`);
      continue;
    }
    lines.push(`${indentUnit.repeat(depth)}${token.value}`);
    if (token.kind === 'open') depth += 1;
  }
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

export function formatXml(source: string): string {
  return formatXmlSource(source, 2);
}

type SqlTokenKind =
  'word' | 'number' | 'string' | 'quoted' | 'lineComment' | 'blockComment' | 'operator' | 'symbol';

interface SqlToken {
  readonly kind: SqlTokenKind;
  value: string;
}

const SQL_KEYWORDS = new Set<string>([
  'ALL',
  'ALTER',
  'AND',
  'AS',
  'ASC',
  'AVG',
  'BETWEEN',
  'BY',
  'CASE',
  'CAST',
  'CHECK',
  'COALESCE',
  'CONSTRAINT',
  'COUNT',
  'CREATE',
  'CROSS',
  'DEFAULT',
  'DELETE',
  'DESC',
  'DISTINCT',
  'DROP',
  'ELSE',
  'END',
  'EXCEPT',
  'EXISTS',
  'FALSE',
  'FETCH',
  'FIRST',
  'FOREIGN',
  'FROM',
  'FULL',
  'GREATEST',
  'GROUP',
  'HAVING',
  'IF',
  'IN',
  'INDEX',
  'INNER',
  'INSERT',
  'INTERSECT',
  'INTO',
  'IS',
  'JOIN',
  'KEY',
  'LEAST',
  'LEFT',
  'LIKE',
  'LIMIT',
  'MAX',
  'MIN',
  'NATURAL',
  'NEXT',
  'NOT',
  'NULL',
  'OFFSET',
  'ON',
  'ONLY',
  'OR',
  'ORDER',
  'OUTER',
  'OVER',
  'PARTITION',
  'PRIMARY',
  'REFERENCES',
  'RETURNING',
  'RIGHT',
  'ROWS',
  'SELECT',
  'SET',
  'SUM',
  'TABLE',
  'THEN',
  'TRUE',
  'TRUNCATE',
  'UNION',
  'UNIQUE',
  'UPDATE',
  'USING',
  'VALUES',
  'VIEW',
  'WHEN',
  'WHERE',
  'WINDOW',
  'WITH',
]);

const SQL_BREAK_PHRASES: readonly (readonly string[])[] = [
  ['LEFT', 'OUTER', 'JOIN'],
  ['RIGHT', 'OUTER', 'JOIN'],
  ['FULL', 'OUTER', 'JOIN'],
  ['LEFT', 'JOIN'],
  ['RIGHT', 'JOIN'],
  ['FULL', 'JOIN'],
  ['INNER', 'JOIN'],
  ['CROSS', 'JOIN'],
  ['NATURAL', 'JOIN'],
  ['GROUP', 'BY'],
  ['ORDER', 'BY'],
  ['UNION', 'ALL'],
  ['INSERT', 'INTO'],
  ['DELETE', 'FROM'],
  ['CREATE', 'TABLE'],
  ['ALTER', 'TABLE'],
  ['DROP', 'TABLE'],
  ['SELECT'],
  ['FROM'],
  ['WHERE'],
  ['HAVING'],
  ['LIMIT'],
  ['OFFSET'],
  ['FETCH'],
  ['UNION'],
  ['INTERSECT'],
  ['EXCEPT'],
  ['JOIN'],
  ['INSERT'],
  ['UPDATE'],
  ['DELETE'],
  ['VALUES'],
  ['SET'],
  ['RETURNING'],
  ['WITH'],
  ['CREATE'],
  ['ALTER'],
  ['DROP'],
  ['TRUNCATE'],
];

const SQL_FUNCTION_NAMES = new Set<string>([
  'AVG',
  'CAST',
  'CEIL',
  'CEILING',
  'COALESCE',
  'CONCAT',
  'COUNT',
  'DATE_TRUNC',
  'DENSE_RANK',
  'EXTRACT',
  'FLOOR',
  'GREATEST',
  'LAG',
  'LEAD',
  'LEAST',
  'LENGTH',
  'LOWER',
  'LTRIM',
  'MAX',
  'MIN',
  'NOW',
  'NULLIF',
  'RANK',
  'ROUND',
  'ROW_NUMBER',
  'RTRIM',
  'SUBSTR',
  'SUBSTRING',
  'SUM',
  'TRIM',
  'UPPER',
]);

const SQL_MULTI_CHAR_OPERATORS: readonly string[] = [
  '->>',
  '#>>',
  '!~~*',
  '!~~',
  '~~*',
  '~~',
  '<=',
  '>=',
  '<>',
  '!=',
  '||',
  '::',
  '->',
  '#>',
  ':=',
  '<<',
  '>>',
  '&&',
  '@>',
  '<@',
  '?|',
  '?&',
  '#-',
];

function isSqlWhitespace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f';
}

function isAsciiLetter(char: string): boolean {
  const code = char.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isSqlDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

function isSqlWordStart(char: string): boolean {
  return isAsciiLetter(char) || char === '_' || (char.length > 0 && char.charCodeAt(0) > 127);
}

function isSqlWordPart(char: string): boolean {
  return isSqlWordStart(char) || isSqlDigit(char) || char === '$';
}

function readDollarTag(source: string, index: number): string | null {
  if (source[index] !== '$') return null;
  let cursor = index + 1;
  while (cursor < source.length) {
    const char = source[cursor] ?? '';
    if (isAsciiLetter(char) || isSqlDigit(char) || char === '_') {
      cursor += 1;
      continue;
    }
    break;
  }
  if (source[cursor] !== '$') return null;
  return source.slice(index, cursor + 1);
}

function readQuotedSqlToken(
  source: string,
  start: number,
  quote: string,
): { end: number; value: string } {
  let cursor = start + 1;
  while (cursor < source.length) {
    const char = source[cursor] ?? '';
    if (char === quote) {
      if (source[cursor + 1] === quote) {
        cursor += 2;
        continue;
      }
      cursor += 1;
      break;
    }
    cursor += 1;
  }
  return { end: cursor, value: source.slice(start, cursor) };
}

function readBracketSqlToken(source: string, start: number): { end: number; value: string } {
  let cursor = start + 1;
  while (cursor < source.length) {
    const char = source[cursor] ?? '';
    if (char === ']') {
      if (source[cursor + 1] === ']') {
        cursor += 2;
        continue;
      }
      cursor += 1;
      break;
    }
    cursor += 1;
  }
  return { end: cursor, value: source.slice(start, cursor) };
}

function tokenizeSql(source: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index] ?? '';
    const next = source[index + 1] ?? '';
    if (isSqlWhitespace(char)) {
      index += 1;
      continue;
    }
    if (char === '-' && next === '-') {
      const start = index;
      index += 2;
      while (index < source.length) {
        const current = source[index] ?? '';
        if (current === '\n' || current === '\r') break;
        index += 1;
      }
      tokens.push({ kind: 'lineComment', value: source.slice(start, index).trimEnd() });
      continue;
    }
    if (char === '/' && next === '*') {
      const start = index;
      index += 2;
      while (index < source.length) {
        const current = source[index] ?? '';
        const following = source[index + 1] ?? '';
        if (current === '*' && following === '/') {
          index += 2;
          break;
        }
        index += 1;
      }
      tokens.push({ kind: 'blockComment', value: source.slice(start, index) });
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      const quoted = readQuotedSqlToken(source, index, char);
      tokens.push({ kind: char === "'" ? 'string' : 'quoted', value: quoted.value });
      index = quoted.end;
      continue;
    }
    if (char === '[') {
      const quoted = readBracketSqlToken(source, index);
      tokens.push({ kind: 'quoted', value: quoted.value });
      index = quoted.end;
      continue;
    }
    if (char === '$') {
      const tag = readDollarTag(source, index);
      if (tag !== null) {
        const closingIndex = source.indexOf(tag, index + tag.length);
        const end = closingIndex === -1 ? source.length : closingIndex + tag.length;
        tokens.push({ kind: 'string', value: source.slice(index, end) });
        index = end;
        continue;
      }
    }
    if (isSqlDigit(char) || (char === '.' && isSqlDigit(next))) {
      const start = index;
      while (index < source.length && isSqlDigit(source[index] ?? '')) index += 1;
      if (source[index] === '.') {
        index += 1;
        while (index < source.length && isSqlDigit(source[index] ?? '')) index += 1;
      }
      if (source[index] === 'e' || source[index] === 'E') {
        const exponentStart = index;
        index += 1;
        if (source[index] === '+' || source[index] === '-') index += 1;
        let hasDigits = false;
        while (index < source.length && isSqlDigit(source[index] ?? '')) {
          hasDigits = true;
          index += 1;
        }
        if (!hasDigits) index = exponentStart;
      }
      tokens.push({ kind: 'number', value: source.slice(start, index) });
      continue;
    }
    if (isSqlWordStart(char)) {
      const start = index;
      index += 1;
      while (index < source.length && isSqlWordPart(source[index] ?? '')) index += 1;
      tokens.push({ kind: 'word', value: source.slice(start, index) });
      continue;
    }
    const multiOperator = SQL_MULTI_CHAR_OPERATORS.find((operator) =>
      source.startsWith(operator, index),
    );
    if (multiOperator !== undefined) {
      tokens.push({ kind: 'operator', value: multiOperator });
      index += multiOperator.length;
      continue;
    }
    if (char === ',' || char === ';' || char === '(' || char === ')' || char === '.') {
      tokens.push({ kind: 'symbol', value: char });
    } else if ('=<>+-*/%!~&|^?:'.includes(char)) {
      tokens.push({ kind: 'operator', value: char });
    } else {
      tokens.push({ kind: 'symbol', value: char });
    }
    index += 1;
  }
  return tokens;
}

function matchSqlPhrase(
  tokens: readonly SqlToken[],
  index: number,
  phrase: readonly string[],
): boolean {
  for (let offset = 0; offset < phrase.length; offset += 1) {
    const token = tokens[index + offset];
    const word = phrase[offset];
    if (token === undefined || token.kind !== 'word' || word === undefined) return false;
    if (token.value.toUpperCase() !== word) return false;
  }
  return true;
}

function isSqlSubqueryStart(tokens: readonly SqlToken[], index: number): boolean {
  for (let cursor = index + 1; cursor < tokens.length; cursor += 1) {
    const token = tokens[cursor];
    if (token === undefined) return false;
    if (token.kind === 'lineComment' || token.kind === 'blockComment') continue;
    if (token.kind !== 'word') return false;
    const upper = token.value.toUpperCase();
    return upper === 'SELECT' || upper === 'WITH';
  }
  return false;
}

interface SqlParenFrame {
  readonly subquery: boolean;
  readonly outerClause: string;
}

function sqlNeedsSpace(last: SqlToken | null, next: SqlToken): boolean {
  if (last === null) return false;
  if (
    next.kind === 'symbol' &&
    (next.value === ',' || next.value === ';' || next.value === ')' || next.value === '.')
  ) {
    return false;
  }
  if (last.kind === 'symbol' && (last.value === '(' || last.value === '.')) return false;
  if (next.kind === 'operator' && next.value === '::') return false;
  if (last.kind === 'operator' && last.value === '::') return false;
  if (next.kind === 'symbol' && next.value === '(') {
    if (last.kind === 'word') {
      return !SQL_FUNCTION_NAMES.has(last.value.toUpperCase());
    }
    if (last.kind === 'quoted') return true;
    if (last.kind === 'symbol' && last.value === '(') return false;
    return true;
  }
  return true;
}

function formatSqlSource(source: string, tabWidth: TabWidth): string {
  const tokens = tokenizeSql(source);
  if (tokens.length === 0) return '';
  const indentUnit = ' '.repeat(tabWidth);
  const lines: string[] = [];
  const parenStack: SqlParenFrame[] = [];
  let current = '';
  let currentIndent = 0;
  let subqueryDepth = 0;
  let inlineParenDepth = 0;
  let clause = '';
  let lastToken: SqlToken | null = null;

  const flushLine = (): void => {
    const trimmed = current.trim();
    if (trimmed.length > 0) {
      lines.push(`${indentUnit.repeat(currentIndent)}${trimmed}`);
    }
    current = '';
    lastToken = null;
  };

  const startLine = (indent: number): void => {
    flushLine();
    currentIndent = Math.max(0, indent);
  };

  const writeToken = (token: SqlToken, value: string): void => {
    if (current.length > 0 && sqlNeedsSpace(lastToken, token)) {
      current += ' ';
    }
    current += value;
    lastToken = { kind: token.kind, value };
  };

  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === undefined) break;
    if (token.kind === 'lineComment') {
      if (current.length > 0) {
        current += ` ${token.value}`;
      } else {
        current = token.value;
      }
      flushLine();
      currentIndent = subqueryDepth;
      index += 1;
      continue;
    }
    if (token.kind === 'blockComment') {
      writeToken(token, token.value);
      index += 1;
      continue;
    }
    if (token.kind === 'word') {
      const upper = token.value.toUpperCase();
      let matchedPhrase: readonly string[] | null = null;
      for (const phrase of SQL_BREAK_PHRASES) {
        if (matchSqlPhrase(tokens, index, phrase)) {
          matchedPhrase = phrase;
          break;
        }
      }
      if (matchedPhrase !== null) {
        clause = matchedPhrase.join(' ');
        startLine(subqueryDepth);
        for (const word of matchedPhrase) {
          writeToken({ kind: 'word', value: word }, word);
        }
        index += matchedPhrase.length;
        continue;
      }
      if (
        (upper === 'AND' || upper === 'OR') &&
        inlineParenDepth === 0 &&
        (clause === 'WHERE' || clause === 'HAVING' || clause.endsWith('JOIN'))
      ) {
        startLine(subqueryDepth + 1);
        writeToken(token, upper);
        index += 1;
        continue;
      }
      writeToken(token, SQL_KEYWORDS.has(upper) ? upper : token.value);
      index += 1;
      continue;
    }
    if (token.kind === 'symbol' && token.value === '(') {
      const subquery = isSqlSubqueryStart(tokens, index);
      writeToken(token, token.value);
      parenStack.push({ subquery, outerClause: clause });
      if (subquery) {
        clause = '';
        subqueryDepth += 1;
        startLine(subqueryDepth);
      } else {
        inlineParenDepth += 1;
      }
      index += 1;
      continue;
    }
    if (token.kind === 'symbol' && token.value === ')') {
      const frame = parenStack.pop();
      if (frame?.subquery === true) {
        flushLine();
        subqueryDepth = Math.max(0, subqueryDepth - 1);
        currentIndent = subqueryDepth;
        clause = frame.outerClause;
        writeToken(token, token.value);
      } else {
        inlineParenDepth = Math.max(0, inlineParenDepth - 1);
        if (frame !== undefined) clause = frame.outerClause;
        writeToken(token, token.value);
      }
      index += 1;
      continue;
    }
    if (token.kind === 'symbol' && token.value === ';') {
      writeToken(token, token.value);
      flushLine();
      currentIndent = subqueryDepth;
      clause = '';
      index += 1;
      continue;
    }
    writeToken(token, token.value);
    index += 1;
  }
  flushLine();
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

export function formatSql(source: string): string {
  return formatSqlSource(source, 2);
}

async function loadBabelPlugins(): Promise<Plugin[]> {
  const [babel, estree] = await Promise.all([
    import('prettier/plugins/babel'),
    import('prettier/plugins/estree'),
  ]);
  return [babel, estree];
}

async function loadTypeScriptPlugins(): Promise<Plugin[]> {
  const [typescript, estree] = await Promise.all([
    import('prettier/plugins/typescript'),
    import('prettier/plugins/estree'),
  ]);
  return [typescript, estree];
}

async function loadPostcssPlugin(): Promise<Plugin[]> {
  return [await import('prettier/plugins/postcss')];
}

async function loadHtmlPlugins(source: string): Promise<Plugin[]> {
  const plugins: Plugin[] = [await import('prettier/plugins/html')];
  if (/<script\b/iu.test(source)) {
    const [babel, estree] = await Promise.all([
      import('prettier/plugins/babel'),
      import('prettier/plugins/estree'),
    ]);
    plugins.push(babel, estree);
  }
  if (/<style\b/iu.test(source)) {
    plugins.push(await import('prettier/plugins/postcss'));
  }
  return plugins;
}

interface PrettierFormatPlan {
  readonly input: string;
  readonly parser: string;
  readonly plugins: Plugin[];
}

async function createFormatPlan(
  source: string,
  language: PrettierLanguage,
): Promise<PrettierFormatPlan> {
  switch (language) {
    case 'javascript':
      return { input: source, parser: 'babel', plugins: await loadBabelPlugins() };
    case 'typescript':
      return { input: source, parser: 'typescript', plugins: await loadTypeScriptPlugins() };
    case 'json':
      return { input: source, parser: 'json', plugins: await loadBabelPlugins() };
    case 'jsonc':
      return {
        input: stripJsonComments(source),
        parser: 'json',
        plugins: await loadBabelPlugins(),
      };
    case 'css':
      return { input: source, parser: 'css', plugins: await loadPostcssPlugin() };
    case 'scss':
      return { input: source, parser: 'scss', plugins: await loadPostcssPlugin() };
    case 'less':
      return { input: source, parser: 'less', plugins: await loadPostcssPlugin() };
    case 'html':
      return { input: source, parser: 'html', plugins: await loadHtmlPlugins(source) };
    case 'markdown':
      return {
        input: source,
        parser: 'markdown',
        plugins: [await import('prettier/plugins/markdown')],
      };
    case 'yaml':
      return { input: source, parser: 'yaml', plugins: [await import('prettier/plugins/yaml')] };
    case 'graphql':
      return {
        input: source,
        parser: 'graphql',
        plugins: [await import('prettier/plugins/graphql')],
      };
  }
}

async function formatWithPrettier(
  source: string,
  filename: string,
  language: PrettierLanguage,
  settings: FormatterSettings,
): Promise<string> {
  const prettier = await import('prettier/standalone');
  const plan = await createFormatPlan(source, language);
  const options: Options = {
    parser: plan.parser,
    plugins: plan.plugins,
    filepath: filename,
    tabWidth: settings.tabWidth,
    singleQuote: settings.singleQuote,
    semi: settings.semi,
    printWidth: settings.printWidth,
    trailingComma: settings.trailingComma,
    htmlWhitespaceSensitivity: settings.htmlWhitespaceSensitivity,
  };
  return prettier.format(plan.input, options);
}

function toPositiveInteger(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined;
  return Math.trunc(value);
}

function extractErrorLocation(
  error: unknown,
  rawMessage: string,
): FormatterErrorLocation | undefined {
  if (isRecord(error)) {
    const loc = error['loc'];
    if (isRecord(loc)) {
      const start = loc['start'];
      if (isRecord(start)) {
        const line = toPositiveInteger(start['line']);
        if (line !== undefined) {
          const column = toPositiveInteger(start['column']) ?? 1;
          return { line, column };
        }
      }
      const line = toPositiveInteger(loc['line']);
      if (line !== undefined) {
        const column = toPositiveInteger(loc['column']) ?? 1;
        return { line, column };
      }
    }
  }
  const normalized = rawMessage.replace(/\r\n?/gu, '\n');
  const parenthesized = /\((\d+):(\d+)\)/u.exec(normalized);
  if (parenthesized?.[1] !== undefined && parenthesized[2] !== undefined) {
    const line = Number.parseInt(parenthesized[1], 10);
    const column = Number.parseInt(parenthesized[2], 10);
    if (line > 0 && column > 0) return { line, column };
  }
  const lineColumn = /\bline\s+(\d+)(?:,?\s+column\s+(\d+))?/iu.exec(normalized);
  if (lineColumn?.[1] !== undefined) {
    const line = Number.parseInt(lineColumn[1], 10);
    const column = lineColumn[2] === undefined ? 1 : Number.parseInt(lineColumn[2], 10);
    if (line > 0 && column > 0) return { line, column };
  }
  const bare = /\b(\d+):(\d+)\b/u.exec(normalized);
  if (bare?.[1] !== undefined && bare[2] !== undefined) {
    const line = Number.parseInt(bare[1], 10);
    const column = Number.parseInt(bare[2], 10);
    if (line > 0 && column > 0) return { line, column };
  }
  return undefined;
}

function rawErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (isRecord(error) && typeof error['message'] === 'string') return error['message'];
  return '';
}

function sanitizeErrorMessage(raw: string, source: string): string {
  const normalized = raw.replace(/\r\n?/gu, '\n');
  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  let message = lines.find((line) => !line.startsWith('>')) ?? 'Unable to format source.';
  const trimmedSource = source.trim();
  if (trimmedSource.length >= 8 && message.includes(trimmedSource)) {
    message = message.replaceAll(trimmedSource, '[source omitted]');
  }
  if (message.length > 300) message = `${message.slice(0, 297)}...`;
  return message.length > 0 ? message : 'Unable to format source.';
}

function createFailure(error: unknown, source: string): FormatterResult {
  const raw = rawErrorMessage(error);
  const errorMessage = sanitizeErrorMessage(raw, source);
  const location = extractErrorLocation(error, raw);
  return location === undefined
    ? { ok: false, error: errorMessage }
    : { ok: false, error: errorMessage, location };
}

const textEncoder = new TextEncoder();

function utf8ByteLength(value: string): number {
  return textEncoder.encode(value).length;
}

@Injectable({ providedIn: 'root' })
export class CodeFormatterService {
  private readonly settingsState = signal<FormatterSettings>(this.readStoredSettings());

  readonly settings = this.settingsState.asReadonly();

  updateSettings(patch: Partial<FormatterSettings>): void {
    const current = this.settingsState();
    const next = sanitizeSettings({ ...current, ...patch }, current);
    this.applySettings(next);
  }

  saveSettings(value: FormatterSettings): void {
    const next = sanitizeSettings(value, DEFAULT_FORMATTER_SETTINGS);
    this.applySettings(next);
  }

  loadSettings(): FormatterSettings {
    const next = this.readStoredSettings();
    this.settingsState.set(next);
    return next;
  }

  async format(
    source: string,
    filename: string,
    settingsOverride?: FormatterSettings,
  ): Promise<FormatterResult> {
    const language = detectFormatterLanguage(filename);
    if (utf8ByteLength(source) > MAX_FORMATTER_INPUT_BYTES) {
      return {
        ok: false,
        error: 'Input exceeds the maximum size of 1048576 bytes (1 MB).',
      };
    }
    const settings =
      settingsOverride === undefined
        ? this.settingsState()
        : sanitizeSettings(settingsOverride, DEFAULT_FORMATTER_SETTINGS);
    if (language === 'plaintext') {
      return { ok: true, formatted: source, language };
    }
    try {
      if (language === 'xml') {
        return { ok: true, formatted: formatXmlSource(source, settings.tabWidth), language };
      }
      if (language === 'sql') {
        return { ok: true, formatted: formatSqlSource(source, settings.tabWidth), language };
      }
      const formatted = await formatWithPrettier(source, filename, language, settings);
      return { ok: true, formatted, language };
    } catch (error) {
      return createFailure(error, source);
    }
  }

  private applySettings(next: FormatterSettings): void {
    this.settingsState.set(next);
    this.persistSettings(next);
  }

  private readStoredSettings(): FormatterSettings {
    try {
      const raw = globalThis.localStorage.getItem(FORMATTER_STORAGE_KEY);
      if (raw === null) return { ...DEFAULT_FORMATTER_SETTINGS };
      const parsed: unknown = JSON.parse(raw);
      return sanitizeSettings(parsed, DEFAULT_FORMATTER_SETTINGS);
    } catch {
      return { ...DEFAULT_FORMATTER_SETTINGS };
    }
  }

  private persistSettings(value: FormatterSettings): void {
    try {
      globalThis.localStorage.setItem(FORMATTER_STORAGE_KEY, JSON.stringify(value));
    } catch {
      return;
    }
  }
}
