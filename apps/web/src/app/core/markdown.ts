import * as DOMPurifyModule from 'dompurify';
import { marked } from 'marked';

interface Purifiable {
  sanitize(dirty: string, config?: Record<string, unknown>): string;
  isSupported: boolean;
}

function resolvePurifier(): Purifiable | null {
  const namespace: Record<string, unknown> = DOMPurifyModule as unknown as Record<string, unknown>;
  const direct = namespace['sanitize'];
  if (typeof direct === 'function') return namespace as unknown as Purifiable;
  const defaultValue = namespace['default'];
  if (typeof defaultValue === 'function') {
    const instance = (defaultValue as (window: unknown) => unknown)(globalThis.window);
    if (instance !== null && instance !== undefined && typeof instance === 'object') {
      const record = instance as Record<string, unknown>;
      if (typeof record['sanitize'] === 'function' && record['isSupported'] === true) {
        return instance as Purifiable;
      }
    }
    return null;
  }
  const record = defaultValue as Record<string, unknown> | undefined;
  if (
    record !== undefined &&
    typeof record['sanitize'] === 'function' &&
    record['isSupported'] !== false
  ) {
    return defaultValue as Purifiable;
  }
  return null;
}

const UNSAFE_PROTOCOL = /^\s*(javascript|data|vbscript):/iu;

function fallbackStripTags(rawHtml: string): string {
  if (typeof DOMParser === 'undefined') return '';
  const parser = new DOMParser();
  const document = parser.parseFromString(rawHtml, 'text/html');
  for (const element of document.querySelectorAll(
    'script, style, iframe, object, embed, form, input, button, textarea, select, svg, math, link, meta',
  )) {
    element.remove();
  }
  for (const element of document.querySelectorAll('*')) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      if (
        name.startsWith('on') ||
        name === 'style' ||
        name === 'srcdoc' ||
        ((name === 'href' || name === 'src' || name === 'action' || name === 'formaction') &&
          UNSAFE_PROTOCOL.test(attribute.value))
      ) {
        element.removeAttribute(attribute.name);
      }
    }
  }
  return document.body.innerHTML;
}

export function renderMarkdownPreview(markdown: string): string {
  const parsed: unknown = marked.parse(markdown, { async: false, gfm: true, breaks: true });
  const rawHtml = typeof parsed === 'string' ? parsed : '';
  const purifier = resolvePurifier();
  let sanitized: string;
  if (purifier !== null) {
    sanitized = purifier.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: [
        'script',
        'style',
        'form',
        'input',
        'button',
        'textarea',
        'select',
        'iframe',
        'object',
        'svg',
        'math',
        'link',
        'meta',
      ],
      FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'srcdoc'],
      ALLOW_DATA_ATTR: false,
    });
  } else {
    sanitized = fallbackStripTags(rawHtml);
  }
  return decorateCodeBlocks(sanitized);
}

const CODE_LANGUAGE_PATTERN = /(?:^|\s)language-([a-z0-9+#._-]{1,32})(?=\s|$)/iu;

function readCodeLanguage(code: Element): string {
  const match = CODE_LANGUAGE_PATTERN.exec(code.getAttribute('class') ?? '');
  return match?.[1]?.toLowerCase() ?? '';
}

function decorateCodeBlocks(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  for (const pre of [...parsed.querySelectorAll('pre')].reverse()) {
    const code = pre.querySelector(':scope > code') ?? pre.querySelector('code');
    if (code === null) continue;
    const parent = pre.parentNode;
    if (parent === null) continue;
    const wrapper = parsed.createElement('div');
    wrapper.className = 'code-block';
    const header = parsed.createElement('div');
    header.className = 'code-block-header';
    const badge = parsed.createElement('span');
    badge.className = 'code-lang';
    const language = readCodeLanguage(code);
    code.className = language.length > 0 ? `language-${language}` : '';
    badge.textContent = language.length > 0 ? language : 'text';
    const copyButton = parsed.createElement('button');
    copyButton.type = 'button';
    copyButton.className = 'code-copy-btn';
    copyButton.setAttribute(
      'aria-label',
      language.length > 0 ? `Copy ${language} code block` : 'Copy code block',
    );
    copyButton.textContent = 'Copy';
    header.append(badge, copyButton);
    parent.replaceChild(wrapper, pre);
    wrapper.append(header, pre);
  }
  return parsed.body.innerHTML;
}
