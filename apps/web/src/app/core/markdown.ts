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
    'script, style, iframe, object, embed, form, svg, math, link, meta',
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
  if (purifier !== null) {
    return purifier.sanitize(rawHtml, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: [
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
    });
  }
  return fallbackStripTags(rawHtml);
}
