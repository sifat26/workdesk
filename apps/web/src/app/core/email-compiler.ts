export interface EmailTemplate {
  id: string;
  name: string;
  description: string;
  html: string;
}

export interface EmailSnippet {
  id: string;
  name: string;
  description: string;
  html: string;
}

export interface EmailLintWarning {
  code: string;
  severity: 'warning' | 'error';
  message: string;
}

const PREHEADER_ATTRIBUTE = 'data-workdesk-preheader';
const HIDDEN_PREHEADER_STYLE =
  'display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;';
const GMAIL_CLIPPING_BYTES = 102 * 1024;
const BASE_EMAIL_STYLES = [
  'body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}',
  'table{border-collapse:collapse;border-spacing:0;mso-table-lspace:0pt;mso-table-rspace:0pt;}',
  'img{border:0;height:auto;line-height:100%;max-width:100%;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}',
  'a{text-decoration:underline;}',
  '@media only screen and (max-width:600px){.wd-stack{display:block!important;width:100%!important;}.wd-mobile-padding{padding-left:16px!important;padding-right:16px!important;}}',
].join('\n');
const MSO_CONDITIONAL =
  '[if mso]><style type="text/css">table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}img{-ms-interpolation-mode:bicubic;}</style><![endif]';
const URL_ATTRIBUTES = new Set([
  'href',
  'src',
  'action',
  'formaction',
  'xlink:href',
  'poster',
  'background',
  'cite',
  'data',
  'srcset',
  'longdesc',
]);

interface CssDeclaration {
  property: string;
  value: string;
  important: boolean;
}

interface CssStyleRule {
  selector: string;
  declarations: CssDeclaration[];
  order: number;
}

interface ParsedCss {
  rules: CssStyleRule[];
  atRules: string[];
}

type Specificity = [number, number, number];

interface WinningDeclaration extends CssDeclaration {
  rank: number;
  specificity: Specificity;
  order: number;
}

function stripCssComments(css: string): string {
  let output = '';
  let index = 0;
  let quote = '';
  while (index < css.length) {
    const char = css[index] ?? '';
    if (quote.length > 0) {
      output += char;
      if (char === '\\' && index + 1 < css.length) {
        output += css[index + 1] ?? '';
        index += 2;
        continue;
      }
      if (char === quote) quote = '';
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      output += char;
      index += 1;
      continue;
    }
    if (char === '/' && css[index + 1] === '*') {
      index += 2;
      while (index < css.length && !(css[index] === '*' && css[index + 1] === '/')) {
        index += 1;
      }
      index = Math.min(index + 2, css.length);
      output += ' ';
      continue;
    }
    output += char;
    index += 1;
  }
  return output;
}

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote = '';
  let parenDepth = 0;
  let bracketDepth = 0;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index] ?? '';
    if (quote.length > 0) {
      current += char;
      if (char === '\\' && index + 1 < input.length) {
        current += input[index + 1] ?? '';
        index += 1;
        continue;
      }
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') parenDepth += 1;
    else if (char === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (char === '[') bracketDepth += 1;
    else if (char === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    if (char === delimiter && parenDepth === 0 && bracketDepth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

function findDeclarationColon(declaration: string): number {
  let quote = '';
  let parenDepth = 0;
  let bracketDepth = 0;
  for (let index = 0; index < declaration.length; index += 1) {
    const char = declaration[index] ?? '';
    if (quote.length > 0) {
      if (char === '\\') {
        index += 1;
        continue;
      }
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(') parenDepth += 1;
    else if (char === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (char === '[') bracketDepth += 1;
    else if (char === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    if (char === ':' && parenDepth === 0 && bracketDepth === 0) return index;
  }
  return -1;
}

function isUnsafeCssValue(value: string): boolean {
  return (
    /url\s*\(\s*['"]?\s*(?:javascript|vbscript):/i.test(value) ||
    /^\s*(?:javascript|vbscript):/i.test(value) ||
    /expression\s*\(/i.test(value)
  );
}

function parseDeclarations(block: string): CssDeclaration[] {
  const declarations: CssDeclaration[] = [];
  for (const rawDeclaration of splitTopLevel(block, ';')) {
    const text = rawDeclaration.trim();
    if (text.length === 0) continue;
    const colonIndex = findDeclarationColon(text);
    if (colonIndex <= 0) continue;
    let property = text.slice(0, colonIndex).trim();
    let value = text.slice(colonIndex + 1).trim();
    if (property.length === 0 || value.length === 0) continue;
    property = property.startsWith('--') ? property : property.toLowerCase();
    if (!/^(?:--[A-Za-z0-9_-]+|-?[A-Za-z][A-Za-z0-9-]*)$/.test(property)) continue;
    let important = false;
    const importantPattern = /!\s*important\s*$/i;
    if (importantPattern.test(value)) {
      important = true;
      value = value.replace(importantPattern, '').trim();
    }
    if (value.length === 0 || isUnsafeCssValue(value)) continue;
    declarations.push({ property, value, important });
  }
  return declarations;
}

function parseCss(css: string): ParsedCss {
  const source = stripCssComments(css);
  const rules: CssStyleRule[] = [];
  const atRules: string[] = [];
  let index = 0;
  let order = 0;
  while (index < source.length) {
    while (index < source.length && /\s/.test(source[index] ?? '')) index += 1;
    if (index >= source.length) break;
    const start = index;
    let quote = '';
    let parenDepth = 0;
    let bracketDepth = 0;
    let boundary = -1;
    while (index < source.length) {
      const char = source[index] ?? '';
      if (quote.length > 0) {
        if (char === '\\') {
          index += 2;
          continue;
        }
        if (char === quote) quote = '';
        index += 1;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        index += 1;
        continue;
      }
      if (char === '(') {
        parenDepth += 1;
        index += 1;
        continue;
      }
      if (char === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
        index += 1;
        continue;
      }
      if (char === '[') {
        bracketDepth += 1;
        index += 1;
        continue;
      }
      if (char === ']') {
        bracketDepth = Math.max(0, bracketDepth - 1);
        index += 1;
        continue;
      }
      if (parenDepth === 0 && bracketDepth === 0 && (char === ';' || char === '{')) {
        boundary = index;
        break;
      }
      if (char === '}' && parenDepth === 0 && bracketDepth === 0) {
        break;
      }
      index += 1;
    }
    if (boundary === -1) {
      const rest = source.slice(start).trim();
      if (rest.startsWith('@') && rest.length > 0) {
        atRules.push(rest.endsWith(';') ? rest : `${rest};`);
      }
      break;
    }
    const prelude = source.slice(start, boundary).trim();
    if (source[boundary] === ';') {
      if (prelude.startsWith('@') && prelude.length > 0) atRules.push(`${prelude};`);
      index = boundary + 1;
      continue;
    }
    let depth = 1;
    let blockIndex = boundary + 1;
    const blockStart = blockIndex;
    quote = '';
    while (blockIndex < source.length && depth > 0) {
      const char = source[blockIndex] ?? '';
      if (quote.length > 0) {
        if (char === '\\') {
          blockIndex += 2;
          continue;
        }
        if (char === quote) quote = '';
        blockIndex += 1;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        blockIndex += 1;
        continue;
      }
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      if (depth === 0) break;
      blockIndex += 1;
    }
    const block = source.slice(blockStart, blockIndex);
    if (prelude.startsWith('@')) {
      if (prelude.length > 0) atRules.push(`${prelude}{${block}}`);
    } else if (prelude.length > 0) {
      const selectors = splitTopLevel(prelude, ',')
        .map((selector) => selector.trim())
        .filter((selector) => selector.length > 0);
      const declarations = parseDeclarations(block);
      if (selectors.length > 0) {
        if (declarations.length > 0) {
          for (const selector of selectors) {
            rules.push({ selector, declarations, order });
          }
        }
        order += 1;
      }
    }
    index = blockIndex < source.length ? blockIndex + 1 : source.length;
  }
  return { rules, atRules };
}

function isIdentStart(char: string): boolean {
  return /[A-Za-z_-]/.test(char) || (char.length > 0 && (char.charCodeAt(0) ?? 0) >= 0x80);
}

function isIdentChar(char: string): boolean {
  return /[A-Za-z0-9_-]/.test(char) || (char.length > 0 && (char.charCodeAt(0) ?? 0) >= 0x80);
}

function readIdentifier(input: string, start: number): number {
  let index = start;
  while (index < input.length && isIdentChar(input[index] ?? '')) index += 1;
  return index;
}

function skipParens(input: string, openIndex: number): number {
  let depth = 0;
  let quote = '';
  for (let index = openIndex; index < input.length; index += 1) {
    const char = input[index] ?? '';
    if (quote.length > 0) {
      if (char === '\\') {
        index += 1;
        continue;
      }
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return index + 1;
    }
  }
  return input.length;
}

function skipBrackets(input: string, openIndex: number): number {
  let quote = '';
  for (let index = openIndex + 1; index < input.length; index += 1) {
    const char = input[index] ?? '';
    if (quote.length > 0) {
      if (char === '\\') {
        index += 1;
        continue;
      }
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === ']') return index + 1;
  }
  return input.length;
}

function compareSpecificity(left: Specificity, right: Specificity): number {
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function computeSpecificity(selector: string): Specificity {
  let ids = 0;
  let classes = 0;
  let elements = 0;
  let index = 0;
  while (index < selector.length) {
    const char = selector[index] ?? '';
    if (/\s/.test(char) || char === '>' || char === '+' || char === '~' || char === ',') {
      index += 1;
      continue;
    }
    if (char === '#') {
      const end = readIdentifier(selector, index + 1);
      if (end > index + 1) ids += 1;
      index = end > index + 1 ? end : index + 1;
      continue;
    }
    if (char === '.') {
      const end = readIdentifier(selector, index + 1);
      if (end > index + 1) classes += 1;
      index = end > index + 1 ? end : index + 1;
      continue;
    }
    if (char === '[') {
      classes += 1;
      index = skipBrackets(selector, index);
      continue;
    }
    if (char === ':') {
      if (selector[index + 1] === ':') {
        const end = readIdentifier(selector, index + 2);
        index = end;
        if (selector[index] === '(') index = skipParens(selector, index);
        elements += 1;
        continue;
      }
      const nameStart = index + 1;
      const end = readIdentifier(selector, nameStart);
      const name = selector.slice(nameStart, end).toLowerCase();
      index = end;
      if (name === 'where') {
        if (selector[index] === '(') index = skipParens(selector, index);
        continue;
      }
      if (
        (name === 'is' ||
          name === 'not' ||
          name === 'has' ||
          name === 'matches' ||
          name === 'any') &&
        selector[index] === '('
      ) {
        const openIndex = index;
        const closeIndex = skipParens(selector, openIndex);
        const inner = selector.slice(openIndex + 1, Math.max(openIndex + 1, closeIndex - 1));
        let best: Specificity = [0, 0, 0];
        for (const part of splitTopLevel(inner, ',')) {
          const candidate = computeSpecificity(part.trim());
          if (compareSpecificity(candidate, best) > 0) best = candidate;
        }
        ids += best[0];
        classes += best[1];
        elements += best[2];
        index = closeIndex;
        continue;
      }
      classes += 1;
      if (selector[index] === '(') index = skipParens(selector, index);
      continue;
    }
    if (char === '*') {
      index += 1;
      continue;
    }
    if (isIdentStart(char)) {
      const end = readIdentifier(selector, index);
      elements += 1;
      index = end;
      continue;
    }
    index += 1;
  }
  return [ids, classes, elements];
}

function createInlineState(element: Element): Map<string, WinningDeclaration> {
  const state = new Map<string, WinningDeclaration>();
  const declarations = parseDeclarations(element.getAttribute('style') ?? '');
  let order = 0;
  for (const declaration of declarations) {
    const candidate: WinningDeclaration = {
      ...declaration,
      rank: declaration.important ? 4 : 2,
      specificity: [0, 0, 0],
      order,
    };
    order += 1;
    const existing = state.get(declaration.property);
    if (existing === undefined || outranks(candidate, existing)) {
      state.set(declaration.property, candidate);
    }
  }
  return state;
}

function outranks(candidate: WinningDeclaration, existing: WinningDeclaration): boolean {
  if (candidate.rank !== existing.rank) return candidate.rank > existing.rank;
  if (candidate.rank === 1 || candidate.rank === 3) {
    const specificityDifference = compareSpecificity(candidate.specificity, existing.specificity);
    if (specificityDifference !== 0) return specificityDifference > 0;
  }
  return candidate.order >= existing.order;
}

function applyCssRules(
  document: Document,
  rules: CssStyleRule[],
  states: Map<Element, Map<string, WinningDeclaration>>,
  touched: Set<Element>,
): void {
  for (const rule of rules) {
    let matches: Element[];
    try {
      matches = Array.from(document.querySelectorAll(rule.selector));
    } catch {
      continue;
    }
    const specificity = computeSpecificity(rule.selector);
    for (const element of matches) {
      let state = states.get(element);
      if (state === undefined) {
        state = createInlineState(element);
        states.set(element, state);
      }
      let changed = false;
      for (const declaration of rule.declarations) {
        const candidate: WinningDeclaration = {
          ...declaration,
          rank: declaration.important ? 3 : 1,
          specificity,
          order: rule.order,
        };
        const existing = state.get(declaration.property);
        if (existing === undefined || outranks(candidate, existing)) {
          state.set(declaration.property, candidate);
          changed = true;
        }
      }
      if (changed) touched.add(element);
    }
  }
}

function serializeInlineStyles(
  states: Map<Element, Map<string, WinningDeclaration>>,
  touched: Set<Element>,
): void {
  for (const element of touched) {
    const state = states.get(element);
    if (state === undefined) continue;
    const css = Array.from(state.values())
      .map(
        (declaration) =>
          `${declaration.property}: ${declaration.value}${declaration.important ? ' !important' : ''};`,
      )
      .join(' ');
    element.setAttribute('style', css);
  }
}

function compactUrlValue(value: string): string {
  let output = '';
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code > 0x20 && code !== 0x7f) output += value[index] ?? '';
  }
  return output.toLowerCase();
}

function isUnsafeUrlValue(value: string): boolean {
  const compact = compactUrlValue(value);
  return (
    compact.startsWith('javascript:') ||
    compact.startsWith('vbscript:') ||
    /url\(['"]?(?:javascript|vbscript):/.test(compact)
  );
}

function sanitizeAttributes(root: ParentNode): void {
  for (const element of Array.from(root.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith('on')) {
        element.removeAttribute(attribute.name);
        continue;
      }
      if (
        name === 'style' &&
        /(?:javascript|vbscript)\s*:|expression\s*\(/i.test(attribute.value)
      ) {
        const safe = parseDeclarations(attribute.value)
          .map(
            (declaration) =>
              `${declaration.property}: ${declaration.value}${declaration.important ? ' !important' : ''};`,
          )
          .join(' ');
        if (safe.length > 0) element.setAttribute('style', safe);
        else element.removeAttribute('style');
        continue;
      }
      if (URL_ATTRIBUTES.has(name) && isUnsafeUrlValue(attribute.value)) {
        element.removeAttribute(attribute.name);
      }
    }
  }
}

function getDocumentParts(document: Document): { head: HTMLElement; body: HTMLElement } {
  let html = document.documentElement;
  if (html === null) {
    html = document.createElement('html');
    document.appendChild(html);
  }
  let head = document.head;
  if (head === null) {
    head = document.createElement('head');
    html.insertBefore(head, html.firstChild);
  }
  let body = document.body;
  if (body === null) {
    body = document.createElement('body');
    html.appendChild(body);
  }
  return { head, body };
}

function ensureMetaTags(document: Document, head: HTMLElement): void {
  let charset = head.querySelector('meta[charset]');
  if (charset === null) {
    charset = document.createElement('meta');
    charset.setAttribute('charset', 'utf-8');
    head.insertBefore(charset, head.firstChild);
  } else {
    charset.setAttribute('charset', 'utf-8');
  }
  let viewport: Element | null = null;
  for (const meta of Array.from(head.querySelectorAll('meta'))) {
    if ((meta.getAttribute('name') ?? '').toLowerCase() === 'viewport') {
      viewport = meta;
      break;
    }
  }
  if (viewport === null) {
    viewport = document.createElement('meta');
    viewport.setAttribute('name', 'viewport');
    viewport.setAttribute('content', 'width=device-width, initial-scale=1');
    if (charset.nextSibling !== null) head.insertBefore(viewport, charset.nextSibling);
    else head.appendChild(viewport);
  } else {
    viewport.setAttribute('content', 'width=device-width, initial-scale=1');
  }
}

function injectHeadExtras(document: Document, head: HTMLElement, atRules: string[]): void {
  ensureMetaTags(document, head);
  const baseStyle = document.createElement('style');
  baseStyle.setAttribute('data-workdesk-base-styles', '');
  baseStyle.textContent = BASE_EMAIL_STYLES;
  head.appendChild(baseStyle);
  if (atRules.length > 0) {
    const atRuleStyle = document.createElement('style');
    atRuleStyle.setAttribute('data-workdesk-at-rules', '');
    atRuleStyle.textContent = atRules.join('\n');
    head.appendChild(atRuleStyle);
  }
  head.appendChild(document.createComment(MSO_CONDITIONAL));
}

function applyPreheader(document: Document, body: HTMLElement, preheader?: string): void {
  if (preheader === undefined) return;
  for (const existing of Array.from(document.querySelectorAll(`[${PREHEADER_ATTRIBUTE}]`))) {
    existing.remove();
  }
  const text = preheader.trim();
  if (text.length === 0) return;
  const div = document.createElement('div');
  div.setAttribute(PREHEADER_ATTRIBUTE, '');
  div.setAttribute('style', HIDDEN_PREHEADER_STYLE);
  div.textContent = text;
  body.insertBefore(div, body.firstChild);
}

function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && index + 1 < value.length) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else bytes += 3;
  }
  return bytes;
}

export function compileEmailHtml(sourceHtml: string, preheader?: string): string {
  if (typeof DOMParser === 'undefined') return sourceHtml;
  const document = new DOMParser().parseFromString(sourceHtml, 'text/html');
  const { head, body } = getDocumentParts(document);
  for (const script of Array.from(document.querySelectorAll('script'))) script.remove();
  sanitizeAttributes(document);
  const styleElements = Array.from(document.querySelectorAll('style'));
  const cssTexts = styleElements.map((style) => style.textContent ?? '');
  for (const style of styleElements) style.remove();
  const rules: CssStyleRule[] = [];
  const atRules: string[] = [];
  let orderOffset = 0;
  for (const cssText of cssTexts) {
    const parsed = parseCss(cssText);
    for (const rule of parsed.rules) {
      rules.push({ ...rule, order: rule.order + orderOffset });
    }
    orderOffset += parsed.rules.length + 1;
    atRules.push(...parsed.atRules);
  }
  const states = new Map<Element, Map<string, WinningDeclaration>>();
  const touched = new Set<Element>();
  applyCssRules(document, rules, states, touched);
  serializeInlineStyles(states, touched);
  injectHeadExtras(document, head, atRules);
  applyPreheader(document, body, preheader);
  for (const image of Array.from(document.querySelectorAll('img'))) {
    if (!image.hasAttribute('alt')) image.setAttribute('alt', '');
  }
  const html = document.documentElement?.outerHTML ?? '';
  return `<!DOCTYPE html>\n${html}`;
}

export function extractPreheader(html: string): string {
  if (typeof DOMParser === 'undefined') return '';
  try {
    const document = new DOMParser().parseFromString(html, 'text/html');
    const element = document.querySelector(`[${PREHEADER_ATTRIBUTE}]`);
    return (element?.textContent ?? '').trim();
  } catch {
    return '';
  }
}

export function lintEmailHtml(html: string): EmailLintWarning[] {
  const warnings: EmailLintWarning[] = [];
  if (typeof DOMParser === 'undefined') return warnings;
  let document: Document;
  try {
    document = new DOMParser().parseFromString(html, 'text/html');
  } catch {
    return warnings;
  }
  const scripts = document.querySelectorAll('script');
  if (scripts.length > 0) {
    warnings.push({
      code: 'script-tag',
      severity: 'error',
      message: `Found ${scripts.length} <script> tag(s). Scripts are unsafe in email and will be stripped during compilation.`,
    });
  }
  const images = Array.from(document.querySelectorAll('img'));
  const missingAlt = images.filter((image) => !image.hasAttribute('alt'));
  if (missingAlt.length > 0) {
    warnings.push({
      code: 'img-missing-alt',
      severity: 'warning',
      message: `${missingAlt.length} image(s) are missing alt text. Add descriptive alt attributes; compilation will add alt="" for accessibility.`,
    });
  }
  const externalStylesheets = Array.from(document.querySelectorAll('link')).filter((link) =>
    (link.getAttribute('rel') ?? '')
      .split(/\s+/)
      .some((part) => part.toLowerCase() === 'stylesheet'),
  );
  if (externalStylesheets.length > 0) {
    warnings.push({
      code: 'external-stylesheet',
      severity: 'warning',
      message:
        'External stylesheet <link> tags are not fetched or inlined. Move critical styles into a <style> block or inline them instead.',
    });
  }
  const hasCssImport = Array.from(document.querySelectorAll('style')).some((style) =>
    /@import\b/i.test(style.textContent ?? ''),
  );
  if (hasCssImport) {
    warnings.push({
      code: 'css-import',
      severity: 'warning',
      message:
        '@import rules are not fetched and are often blocked by email clients. Inline the imported CSS instead.',
    });
  }
  let eventHandlerCount = 0;
  let unsafeUrlCount = 0;
  for (const element of Array.from(document.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith('on')) eventHandlerCount += 1;
      if (URL_ATTRIBUTES.has(name) && isUnsafeUrlValue(attribute.value)) unsafeUrlCount += 1;
    }
  }
  if (eventHandlerCount > 0) {
    warnings.push({
      code: 'inline-event-handler',
      severity: 'warning',
      message: `Found ${eventHandlerCount} inline event handler attribute(s). Remove on* handlers; they will be stripped during compilation.`,
    });
  }
  if (unsafeUrlCount > 0) {
    warnings.push({
      code: 'javascript-url',
      severity: 'warning',
      message: `Found ${unsafeUrlCount} javascript: or vbscript: URL(s). Replace them with https:// links; they will be stripped during compilation.`,
    });
  }
  const bodyContent = document.body !== null ? document.body.innerHTML : html;
  const bodyBytes = utf8ByteLength(bodyContent);
  if (bodyBytes > GMAIL_CLIPPING_BYTES) {
    warnings.push({
      code: 'gmail-clipping',
      severity: 'warning',
      message: `Email body is ${bodyBytes} bytes, over the 102 KB Gmail clipping limit. Gmail may clip the message; reduce content or link to an external page.`,
    });
  }
  return warnings;
}

export const EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  {
    id: 'welcome',
    name: 'Welcome',
    description:
      'Friendly onboarding email with a hero, three getting-started steps and a primary CTA.',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Welcome</title>
<style>
body{margin:0;padding:0;background-color:#f1f5f9;}
.wrapper{width:100%;background-color:#f1f5f9;}
.container{width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:8px;overflow:hidden;}
.header{padding:32px 40px 24px 40px;text-align:center;}
.brand{font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;letter-spacing:1px;color:#1d4ed8;}
.hero{padding:0 40px 16px 40px;text-align:center;}
.hero-title{margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:38px;font-weight:700;color:#0f172a;}
.hero-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#475569;}
.content{padding:8px 40px 32px 40px;}
.step{padding:12px 0;border-bottom:1px solid #e2e8f0;}
.step-title{margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#0f172a;}
.step-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#475569;}
.cta{padding:8px 40px 40px 40px;text-align:center;}
.button{display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;background-color:#1d4ed8;text-decoration:none;border-radius:6px;}
.footer{padding:24px 40px 32px 40px;background-color:#f8fafc;text-align:center;}
.footer-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;}
@media only screen and (max-width:600px){
.container{width:100%!important;border-radius:0!important;}
.header,.hero,.content,.cta,.footer{padding-left:20px!important;padding-right:20px!important;}
.hero-title{font-size:26px!important;line-height:34px!important;}
.stack{display:block!important;width:100%!important;}
}
</style>
</head>
<body>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="wrapper" style="width:100%;background-color:#f1f5f9;border-collapse:collapse;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:8px;border-collapse:collapse;">
<tr><td class="header" style="padding:32px 40px 24px 40px;text-align:center;"><div class="brand" style="font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;letter-spacing:1px;color:#1d4ed8;">WORKDESK</div></td></tr>
<tr><td class="hero" style="padding:0 40px 16px 40px;text-align:center;">
<h1 class="hero-title" style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:38px;font-weight:700;color:#0f172a;">Welcome aboard</h1>
<p class="hero-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#475569;">Your workspace is ready. Here are three quick steps to get the most out of it.</p>
</td></tr>
<tr><td class="content" style="padding:8px 40px 32px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr><td class="step" style="padding:12px 0;border-bottom:1px solid #e2e8f0;"><div class="step-title" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#0f172a;">1. Create your first note</div><div class="step-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#475569;">Capture ideas, links and files in one organized place.</div></td></tr>
<tr><td class="step" style="padding:12px 0;border-bottom:1px solid #e2e8f0;"><div class="step-title" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#0f172a;">2. Set up sync</div><div class="step-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#475569;">Keep your workspace available on every device you use.</div></td></tr>
<tr><td class="step" style="padding:12px 0;"><div class="step-title" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#0f172a;">3. Invite your team</div><div class="step-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#475569;">Share projects and keep everyone aligned.</div></td></tr>
</table>
</td></tr>
<tr><td class="cta" style="padding:8px 40px 40px 40px;text-align:center;"><a href="https://example.com/start" class="button" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;background-color:#1d4ed8;text-decoration:none;border-radius:6px;">Open your workspace</a></td></tr>
<tr><td class="footer" style="padding:24px 40px 32px 40px;background-color:#f8fafc;text-align:center;"><p class="footer-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;">You received this email because you created a WorkDesk account.<br>WorkDesk, 123 Market Street, San Francisco, CA</p></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  },
  {
    id: 'product-update',
    name: 'Product Update',
    description: 'Product announcement with a release badge, feature highlights and a demo CTA.',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Product Update</title>
<style>
body{margin:0;padding:0;background-color:#fff7ed;}
.wrapper{width:100%;background-color:#fff7ed;}
.container{width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:10px;overflow:hidden;}
.topbar{height:6px;background-color:#ea580c;font-size:1px;line-height:1px;}
.header{padding:32px 40px 8px 40px;}
.badge{display:inline-block;padding:4px 10px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;font-weight:700;color:#9a3412;background-color:#ffedd5;border-radius:999px;letter-spacing:0.5px;}
.title{margin:16px 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:36px;font-weight:700;color:#1c1917;}
.lead{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#57534e;}
.content{padding:24px 40px 8px 40px;}
.panel{padding:24px;background-color:#fff7ed;border:1px solid #fed7aa;border-radius:8px;}
.feature{padding:14px 0;border-bottom:1px solid #e7e5e4;}
.feature-title{margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#1c1917;}
.feature-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#57534e;}
.cta{padding:28px 40px 40px 40px;}
.button{display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;background-color:#ea580c;text-decoration:none;border-radius:6px;}
.footer{padding:24px 40px 32px 40px;background-color:#fafaf9;text-align:center;}
.footer-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#78716c;}
@media only screen and (max-width:600px){
.container{width:100%!important;border-radius:0!important;}
.header,.content,.cta,.footer{padding-left:20px!important;padding-right:20px!important;}
.title{font-size:24px!important;line-height:32px!important;}
.stack{display:block!important;width:100%!important;}
}
</style>
</head>
<body>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="wrapper" style="width:100%;background-color:#fff7ed;border-collapse:collapse;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:10px;border-collapse:collapse;">
<tr><td class="topbar" style="height:6px;background-color:#ea580c;font-size:1px;line-height:1px;">&nbsp;</td></tr>
<tr><td class="header" style="padding:32px 40px 8px 40px;">
<span class="badge" style="display:inline-block;padding:4px 10px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;font-weight:700;color:#9a3412;background-color:#ffedd5;border-radius:999px;">NEW</span>
<h1 class="title" style="margin:16px 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:36px;font-weight:700;color:#1c1917;">Smart Workspaces are here</h1>
<p class="lead" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#57534e;">Organize projects, notes and files with shared views that stay up to date for everyone.</p>
</td></tr>
<tr><td class="content" style="padding:24px 40px 8px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="panel" style="background-color:#fff7ed;border:1px solid #fed7aa;border-radius:8px;border-collapse:separate;">
<tr><td style="padding:24px;">
<div class="feature" style="padding:0 0 14px 0;border-bottom:1px solid #e7e5e4;"><div class="feature-title" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#1c1917;">Live shared views</div><div class="feature-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#57534e;">Every teammate sees the same tasks and notes instantly.</div></div>
<div class="feature" style="padding:14px 0;border-bottom:1px solid #e7e5e4;"><div class="feature-title" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#1c1917;">Flexible permissions</div><div class="feature-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#57534e;">Decide who can view, comment or edit each workspace.</div></div>
<div class="feature" style="padding:14px 0 0 0;"><div class="feature-title" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;font-weight:700;color:#1c1917;">Faster search</div><div class="feature-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#57534e;">Find anything across notes, links and files in a single search.</div></div>
</td></tr>
</table>
</td></tr>
<tr><td class="cta" style="padding:28px 40px 40px 40px;"><a href="https://example.com/demo" class="button" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;background-color:#ea580c;text-decoration:none;border-radius:6px;">Book a walkthrough</a></td></tr>
<tr><td class="footer" style="padding:24px 40px 32px 40px;background-color:#fafaf9;text-align:center;"><p class="footer-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#78716c;">You are receiving product updates from WorkDesk.<br>123 Market Street, San Francisco, CA</p></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  },
  {
    id: 'newsletter',
    name: 'Newsletter',
    description:
      'Editorial newsletter layout with masthead, lead story, secondary reads and footer.',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Newsletter</title>
<style>
body{margin:0;padding:0;background-color:#f0fdf4;}
.wrapper{width:100%;background-color:#f0fdf4;}
.container{width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:8px;overflow:hidden;}
.masthead{padding:28px 40px;background-color:#14532d;}
.masthead-title{margin:0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:30px;font-weight:700;color:#ffffff;letter-spacing:0.5px;}
.masthead-meta{margin:6px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#bbf7d0;}
.content{padding:32px 40px 8px 40px;}
.kicker{margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;color:#15803d;text-transform:uppercase;}
.headline{margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:36px;font-weight:700;color:#052e16;}
.summary{margin:0 0 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#334155;}
.story{padding:18px 0;border-top:1px solid #dcfce7;}
.story-title{margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:24px;font-weight:700;color:#052e16;}
.story-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#475569;}
.readmore{display:inline-block;margin-top:8px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:700;color:#15803d;text-decoration:underline;}
.quote{margin:20px 0;padding:20px;background-color:#f0fdf4;border-left:4px solid #16a34a;}
.quote-text{margin:0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:24px;font-style:italic;color:#14532d;}
.footer{padding:24px 40px 32px 40px;background-color:#f8fafc;text-align:center;}
.footer-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;}
@media only screen and (max-width:600px){
.container{width:100%!important;border-radius:0!important;}
.masthead,.content,.footer{padding-left:20px!important;padding-right:20px!important;}
.headline{font-size:24px!important;line-height:32px!important;}
.stack{display:block!important;width:100%!important;}
}
</style>
</head>
<body>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="wrapper" style="width:100%;background-color:#f0fdf4;border-collapse:collapse;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:8px;border-collapse:collapse;">
<tr><td class="masthead" style="padding:28px 40px;background-color:#14532d;">
<div class="masthead-title" style="font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:30px;font-weight:700;color:#ffffff;">The Weekly Dispatch</div>
<div class="masthead-meta" style="margin-top:6px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#bbf7d0;">Issue 42 · December 2026</div>
</td></tr>
<tr><td class="content" style="padding:32px 40px 8px 40px;">
<p class="kicker" style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;color:#15803d;text-transform:uppercase;">Cover story</p>
<h1 class="headline" style="margin:0 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:36px;font-weight:700;color:#052e16;">A calmer way to plan your week</h1>
<p class="summary" style="margin:0 0 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;color:#334155;">Small routines beat complicated systems. This issue looks at how to design a weekly review that takes fifteen minutes and actually sticks.</p>
<div class="story" style="padding:18px 0;border-top:1px solid #dcfce7;">
<div class="story-title" style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:24px;font-weight:700;color:#052e16;">Three questions for a better review</div>
<div class="story-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#475569;">What moved forward, what is stuck, and what can wait until next week?</div>
<a href="https://example.com/story-1" class="readmore" style="display:inline-block;margin-top:8px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:700;color:#15803d;text-decoration:underline;">Read the story</a>
</div>
<div class="story" style="padding:18px 0;border-top:1px solid #dcfce7;">
<div class="story-title" style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:24px;font-weight:700;color:#052e16;">Tools we are trying</div>
<div class="story-text" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#475569;">A short list of focused utilities for notes, links and offline reading.</div>
<a href="https://example.com/story-2" class="readmore" style="display:inline-block;margin-top:8px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:700;color:#15803d;text-decoration:underline;">See the list</a>
</div>
<div class="quote" style="margin:20px 0;padding:20px;background-color:#f0fdf4;border-left:4px solid #16a34a;"><p class="quote-text" style="margin:0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:24px;font-style:italic;color:#14532d;">"The best planning system is the one you will still use next month."</p></div>
</td></tr>
<tr><td class="footer" style="padding:24px 40px 32px 40px;background-color:#f8fafc;text-align:center;"><p class="footer-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;">You subscribed to The Weekly Dispatch.<br><a href="https://example.com/unsubscribe" style="color:#64748b;text-decoration:underline;">Unsubscribe</a> · 123 Market Street, San Francisco, CA</p></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  },
  {
    id: 'release-notes',
    name: 'Release Notes',
    description:
      'Versioned release notes with added, improved and fixed sections plus an upgrade CTA.',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Release Notes</title>
<style>
body{margin:0;padding:0;background-color:#f5f3ff;}
.wrapper{width:100%;background-color:#f5f3ff;}
.container{width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:8px;overflow:hidden;}
.header{padding:32px 40px 24px 40px;background-color:#4c1d95;}
.eyebrow{margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;color:#ddd6fe;text-transform:uppercase;}
.version{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;font-weight:700;color:#ffffff;}
.date{margin:8px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#ede9fe;}
.content{padding:28px 40px 8px 40px;}
.section{margin:0 0 24px 0;}
.section-title{margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;color:#3b0764;}
.item{padding:10px 0;border-bottom:1px solid #ede9fe;}
.item-label{display:inline-block;margin-right:8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;font-weight:700;color:#6d28d9;}
.item-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#334155;}
.cta{padding:8px 40px 40px 40px;}
.button{display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;background-color:#6d28d9;text-decoration:none;border-radius:6px;}
.footer{padding:24px 40px 32px 40px;background-color:#faf5ff;text-align:center;}
.footer-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#6b7280;}
@media only screen and (max-width:600px){
.container{width:100%!important;border-radius:0!important;}
.header,.content,.cta,.footer{padding-left:20px!important;padding-right:20px!important;}
.version{font-size:26px!important;line-height:32px!important;}
.stack{display:block!important;width:100%!important;}
}
</style>
</head>
<body>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="wrapper" style="width:100%;background-color:#f5f3ff;border-collapse:collapse;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:8px;border-collapse:collapse;">
<tr><td class="header" style="padding:32px 40px 24px 40px;background-color:#4c1d95;">
<p class="eyebrow" style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;font-weight:700;letter-spacing:1px;color:#ddd6fe;text-transform:uppercase;">Release notes</p>
<h1 class="version" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;font-weight:700;color:#ffffff;">WorkDesk 2.4.0</h1>
<p class="date" style="margin:8px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#ede9fe;">Released December 18, 2026</p>
</td></tr>
<tr><td class="content" style="padding:28px 40px 8px 40px;">
<div class="section" style="margin:0 0 24px 0;">
<h2 class="section-title" style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;color:#3b0764;">Added</h2>
<div class="item" style="padding:10px 0;border-bottom:1px solid #ede9fe;"><p class="item-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#334155;"><span class="item-label" style="font-weight:700;color:#6d28d9;">New</span> Folder views with drag-and-drop organization.</p></div>
<div class="item" style="padding:10px 0;border-bottom:1px solid #ede9fe;"><p class="item-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#334155;"><span class="item-label" style="font-weight:700;color:#6d28d9;">New</span> Offline snapshot sharing for encrypted notes.</p></div>
</div>
<div class="section" style="margin:0 0 24px 0;">
<h2 class="section-title" style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;color:#3b0764;">Improved</h2>
<div class="item" style="padding:10px 0;border-bottom:1px solid #ede9fe;"><p class="item-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#334155;">Search now covers notes, links, tasks and files in one place.</p></div>
<div class="item" style="padding:10px 0;border-bottom:1px solid #ede9fe;"><p class="item-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#334155;">Faster editor startup and smoother split preview resizing.</p></div>
</div>
<div class="section" style="margin:0 0 24px 0;">
<h2 class="section-title" style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;color:#3b0764;">Fixed</h2>
<div class="item" style="padding:10px 0;border-bottom:1px solid #ede9fe;"><p class="item-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#334155;">Restoring older note versions now preserves the original timestamp.</p></div>
</div>
</td></tr>
<tr><td class="cta" style="padding:8px 40px 40px 40px;"><a href="https://example.com/release" class="button" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;background-color:#6d28d9;text-decoration:none;border-radius:6px;">See what is new</a></td></tr>
<tr><td class="footer" style="padding:24px 40px 32px 40px;background-color:#faf5ff;text-align:center;"><p class="footer-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#6b7280;">You are receiving release notes for WorkDesk.<br>123 Market Street, San Francisco, CA</p></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  },
  {
    id: 'invoice-receipt',
    name: 'Invoice/Receipt',
    description:
      'Clean billing receipt with invoice details, line items, totals and payment status.',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Invoice Receipt</title>
<style>
body{margin:0;padding:0;background-color:#f8fafc;}
.wrapper{width:100%;background-color:#f8fafc;}
.container{width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;}
.header{padding:32px 40px 24px 40px;border-bottom:1px solid #e2e8f0;}
.brand{font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:24px;font-weight:700;color:#0f172a;}
.doc-title{margin:4px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;color:#64748b;text-transform:uppercase;letter-spacing:1px;}
.meta{padding:24px 40px 8px 40px;}
.meta-table{width:100%;border-collapse:collapse;}
.meta-label{font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;}
.meta-value{font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:700;color:#0f172a;text-align:right;}
.items{padding:16px 40px 8px 40px;}
.items-table{width:100%;border-collapse:collapse;}
.items-head{font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #e2e8f0;padding:8px 0;}
.item-name{font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#0f172a;padding:12px 0;border-bottom:1px solid #f1f5f9;}
.item-price{font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#0f172a;text-align:right;padding:12px 0;border-bottom:1px solid #f1f5f9;}
.total-row td{padding-top:16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;color:#0f172a;}
.total-amount{text-align:right;color:#0f172a;}
.status{margin:16px 40px 0 40px;padding:14px 16px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;}
.status-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#065f46;}
.footer{padding:24px 40px 32px 40px;text-align:center;}
.footer-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;}
@media only screen and (max-width:600px){
.container{width:100%!important;border-radius:0!important;border-left:0!important;border-right:0!important;}
.header,.meta,.items,.footer{padding-left:20px!important;padding-right:20px!important;}
.status{margin-left:20px!important;margin-right:20px!important;}
.stack{display:block!important;width:100%!important;}
}
</style>
</head>
<body>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="wrapper" style="width:100%;background-color:#f8fafc;border-collapse:collapse;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="container" style="width:600px;max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;border-collapse:collapse;">
<tr><td class="header" style="padding:32px 40px 24px 40px;border-bottom:1px solid #e2e8f0;">
<div class="brand" style="font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:24px;font-weight:700;color:#0f172a;">WorkDesk</div>
<div class="doc-title" style="margin-top:4px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;color:#64748b;letter-spacing:1px;">Receipt</div>
</td></tr>
<tr><td class="meta" style="padding:24px 40px 8px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="meta-table" style="width:100%;border-collapse:collapse;">
<tr><td class="meta-label" style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;">Invoice number</td><td class="meta-value" style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:700;color:#0f172a;text-align:right;">INV-2026-0142</td></tr>
<tr><td class="meta-label" style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;">Date paid</td><td class="meta-value" style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:700;color:#0f172a;text-align:right;">December 18, 2026</td></tr>
<tr><td class="meta-label" style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;">Billed to</td><td class="meta-value" style="padding:4px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;font-weight:700;color:#0f172a;text-align:right;">Alex Morgan<br>alex@example.com</td></tr>
</table>
</td></tr>
<tr><td class="items" style="padding:16px 40px 8px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="items-table" style="width:100%;border-collapse:collapse;">
<tr><td class="items-head" style="padding:8px 0;border-bottom:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;font-weight:700;color:#64748b;letter-spacing:0.5px;">Description</td><td class="items-head" style="padding:8px 0;border-bottom:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:16px;font-weight:700;color:#64748b;letter-spacing:0.5px;text-align:right;">Amount</td></tr>
<tr><td class="item-name" style="padding:12px 0;border-bottom:1px solid #f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#0f172a;">WorkDesk Pro · Annual plan</td><td class="item-price" style="padding:12px 0;border-bottom:1px solid #f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#0f172a;text-align:right;">$96.00</td></tr>
<tr><td class="item-name" style="padding:12px 0;border-bottom:1px solid #f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#0f172a;">Additional storage · 100 GB</td><td class="item-price" style="padding:12px 0;border-bottom:1px solid #f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#0f172a;text-align:right;">$24.00</td></tr>
<tr class="total-row"><td style="padding-top:16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;color:#0f172a;">Total paid</td><td class="total-amount" style="padding-top:16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:22px;font-weight:700;color:#0f172a;text-align:right;">$120.00</td></tr>
</table>
</td></tr>
<tr><td class="status" style="margin:16px 40px 0 40px;padding:14px 16px;background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:6px;"><p class="status-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#065f46;">Payment received. Thank you for your business.</p></td></tr>
<tr><td class="footer" style="padding:24px 40px 32px 40px;text-align:center;"><p class="footer-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#64748b;">Questions about this receipt? Contact billing@example.com.<br>WorkDesk, 123 Market Street, San Francisco, CA</p></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description:
      'Quiet plain-text-inspired layout with a short message, single link and simple signature.',
    html: `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Minimal</title>
<style>
body{margin:0;padding:0;background-color:#ffffff;}
.wrapper{width:100%;background-color:#ffffff;}
.container{width:560px;max-width:560px;margin:0 auto;background-color:#ffffff;}
.content{padding:48px 24px 32px 24px;}
.message{margin:0 0 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#111827;}
.link{font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;font-weight:700;color:#111827;text-decoration:underline;}
.signature{margin-top:32px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#4b5563;}
.footer{padding:0 24px 40px 24px;}
.footer-text{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#9ca3af;}
@media only screen and (max-width:600px){
.container{width:100%!important;}
.content{padding:32px 20px 24px 20px!important;}
.footer{padding:0 20px 32px 20px!important;}
.stack{display:block!important;width:100%!important;}
}
</style>
</head>
<body>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="wrapper" style="width:100%;background-color:#ffffff;border-collapse:collapse;">
<tr><td align="center" style="padding:0 12px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" class="container" style="width:560px;max-width:560px;margin:0 auto;background-color:#ffffff;border-collapse:collapse;">
<tr><td class="content" style="padding:48px 24px 32px 24px;">
<p class="message" style="margin:0 0 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#111827;">Hi Alex,</p>
<p class="message" style="margin:0 0 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#111827;">A quick note to let you know that your workspace export is ready. It includes all notes, links and files from the last twelve months.</p>
<p class="message" style="margin:0 0 20px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#111827;"><a href="https://example.com/export" class="link" style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;font-weight:700;color:#111827;text-decoration:underline;">Download your export</a></p>
<div class="signature" style="margin-top:32px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#4b5563;">Thanks,<br>Jordan Lee<br>WorkDesk Support</div>
</td></tr>
<tr><td class="footer" style="padding:0 24px 40px 24px;"><p class="footer-text" style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#9ca3af;">You can reply directly to this email if you need help.</p></td></tr>
</table>
</td></tr>
</table>
</body>
</html>`,
  },
];

export const EMAIL_SNIPPETS: readonly EmailSnippet[] = [
  {
    id: 'primary-cta-button',
    name: 'Primary CTA Button',
    description: 'Bulletproof table-based call-to-action button with inline styles.',
    html: `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
<tr>
<td align="center" bgcolor="#2563eb" style="border-radius:6px;background-color:#2563eb;">
<a href="https://example.com" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:6px;">Get started</a>
</td>
</tr>
</table>`,
  },
  {
    id: 'divider',
    name: 'Divider',
    description: 'Horizontal rule built from a table cell for consistent email rendering.',
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr>
<td style="padding:24px 0;">
<div style="border-top:1px solid #e2e8f0;font-size:1px;line-height:1px;">&nbsp;</div>
</td>
</tr>
</table>`,
  },
  {
    id: 'two-column-feature-row',
    name: '2-Column Feature Row',
    description: 'Two side-by-side feature cells with titles and short descriptions.',
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr>
<td width="50%" valign="top" style="padding:0 12px 20px 0;font-family:Arial,Helvetica,sans-serif;">
<div style="font-size:15px;line-height:22px;font-weight:700;color:#0f172a;">Fast capture</div>
<div style="font-size:14px;line-height:21px;color:#475569;">Save notes, links and files in seconds.</div>
</td>
<td width="50%" valign="top" style="padding:0 0 20px 12px;font-family:Arial,Helvetica,sans-serif;">
<div style="font-size:15px;line-height:22px;font-weight:700;color:#0f172a;">Organized search</div>
<div style="font-size:14px;line-height:21px;color:#475569;">Find anything across your workspace.</div>
</td>
</tr>
</table>`,
  },
  {
    id: 'callout-box',
    name: 'Callout Box',
    description: 'Highlighted note box with an accent border and inline spacing.',
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr>
<td style="padding:16px 18px;background-color:#eff6ff;border-left:4px solid #2563eb;border-radius:4px;font-family:Arial,Helvetica,sans-serif;">
<div style="font-size:14px;line-height:20px;font-weight:700;color:#1e3a8a;margin-bottom:4px;">Good to know</div>
<div style="font-size:14px;line-height:21px;color:#334155;">Add a short, useful tip or important detail here.</div>
</td>
</tr>
</table>`,
  },
  {
    id: 'signature-footer',
    name: 'Signature/Footer',
    description: 'Sender signature followed by a compact legal footer with unsubscribe link.',
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr>
<td style="padding:20px 0 0 0;font-family:Arial,Helvetica,sans-serif;">
<div style="font-size:14px;line-height:21px;font-weight:700;color:#0f172a;">Jordan Lee</div>
<div style="font-size:13px;line-height:20px;color:#64748b;">WorkDesk Support · support@example.com</div>
</td>
</tr>
<tr>
<td style="padding:18px 0 0 0;">
<div style="border-top:1px solid #e2e8f0;padding-top:16px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#94a3b8;">WorkDesk, 123 Market Street, San Francisco, CA<br><a href="https://example.com/unsubscribe" style="color:#64748b;text-decoration:underline;">Unsubscribe</a></td>
</tr>
</table>`,
  },
];
