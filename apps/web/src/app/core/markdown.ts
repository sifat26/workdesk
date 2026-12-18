import * as DOMPurifyModule from 'dompurify';
import { Marked, marked, type Tokens } from 'marked';

interface Purifiable {
  sanitize(dirty: string | Node, config?: Record<string, unknown>): string | DocumentFragment;
  isSupported: boolean;
}

function resolvePurifier(): Purifiable | null {
  const namespace: Record<string, unknown> = DOMPurifyModule as unknown as Record<string, unknown>;
  const direct = namespace['sanitize'];
  if (typeof direct === 'function') return namespace as unknown as Purifiable;
  const defaultValue = namespace['default'];
  if (typeof defaultValue === 'function') {
    const instance = (defaultValue as (window: unknown) => unknown)(globalThis.window);
    if (
      instance !== null &&
      instance !== undefined &&
      (typeof instance === 'object' || typeof instance === 'function')
    ) {
      const record = instance as Record<string, unknown>;
      if (typeof record['sanitize'] === 'function' && record['isSupported'] !== false) {
        return instance as unknown as Purifiable;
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
  return cleanupSanitizedFragment(document.createRange().createContextualFragment(rawHtml), false);
}

export function renderMarkdownPreview(markdown: string): string {
  const parsed: unknown = marked.parse(markdown, { async: false, gfm: true, breaks: true });
  const rawHtml = typeof parsed === 'string' ? parsed : '';
  return decorateCodeBlocks(sanitizeMarkdownHtml(rawHtml));
}

function sanitizeMarkdownHtml(rawHtml: string): string {
  const template = document.createElement('template');
  template.innerHTML = rawHtml;
  for (const checkbox of template.content.querySelectorAll('input[type="checkbox"][disabled]')) {
    checkbox.replaceWith(
      document.createTextNode(checkbox.hasAttribute('checked') ? '[x] ' : '[ ] '),
    );
  }
  const purifier = resolvePurifier();
  let sanitized: string;
  if (purifier !== null) {
    sanitized = sanitizeHtmlNodes(
      purifier,
      template.innerHTML,
      {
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
      },
      false,
    );
  } else {
    sanitized = fallbackStripTags(template.innerHTML);
  }
  return sanitized;
}

export type MarkdownTheme = 'light' | 'dark';

export function sanitizeRichHtml(html: string): string {
  const purifier = resolvePurifier();
  if (purifier === null) return fallbackStripTags(html);
  const template = document.createElement('template');
  template.innerHTML = html;
  return sanitizeHtmlNodes(
    purifier,
    template.innerHTML,
    {
      USE_PROFILES: { html: true, svg: true, mathMl: true },
      ADD_TAGS: ['style', 'annotation'],
      FORBID_TAGS: [
        'script',
        'iframe',
        'object',
        'embed',
        'form',
        'input',
        'button',
        'textarea',
        'select',
        'foreignObject',
        'image',
        'use',
        'animate',
        'animateMotion',
        'animateTransform',
        'set',
        'link',
        'meta',
        'base',
      ],
      FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'srcdoc'],
      ALLOW_UNKNOWN_PROTOCOLS: false,
      ALLOW_DATA_ATTR: false,
    },
    true,
  );
}

function sanitizeHtmlNodes(
  purifier: Purifiable,
  dirty: string,
  config: Record<string, unknown>,
  rich: boolean,
): string {
  const source = document.createElement('template');
  source.innerHTML = dirty;
  const output = document.createElement('template');
  for (const child of [...source.content.childNodes]) {
    if (child.nodeType === Node.TEXT_NODE) {
      output.content.append(document.createTextNode(child.textContent ?? ''));
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;
    const fragment = sanitizeToFragment(purifier, (child as Element).outerHTML, config);
    const cleaned = cleanupSanitizedFragment(fragment, rich);
    const parsed = document.createElement('template');
    parsed.innerHTML = cleaned;
    output.content.append(parsed.content);
  }
  return output.innerHTML;
}

function sanitizeToFragment(
  purifier: Purifiable,
  dirty: string,
  config: Record<string, unknown>,
): DocumentFragment {
  const result = purifier.sanitize(`<div>${dirty}</div>`, {
    ...config,
    RETURN_DOM_FRAGMENT: true,
  });
  if (typeof result === 'string') {
    const template = document.createElement('template');
    template.innerHTML = result;
    return template.content;
  }
  return result;
}

function cleanupSanitizedFragment(fragment: DocumentFragment, rich: boolean): string {
  const output = document.createElement('template');
  output.content.append(fragment);
  for (const forbidden of output.content.querySelectorAll(
    rich
      ? 'script,iframe,object,embed,form,input,button,textarea,select,foreignObject,image,use,animate,animateMotion,animateTransform,set,link,meta,base'
      : 'script,style,iframe,object,embed,form,input,button,textarea,select,svg,math,link,meta,base,foreignObject',
  ))
    forbidden.remove();
  for (const element of output.content.querySelectorAll('*')) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const isSvg = element.namespaceURI === 'http://www.w3.org/2000/svg';
      if (
        (name === 'href' || name === 'xlink:href') &&
        (isSvg
          ? !/^#[\w.:-]+$/u.test(attribute.value)
          : UNSAFE_PROTOCOL.test(attribute.value) ||
            !/^(?:https?:|mailto:|#)/iu.test(attribute.value.trim()))
      )
        element.removeAttribute(attribute.name);
      if (name.startsWith('on') || name === 'srcdoc') element.removeAttribute(attribute.name);
      if (!rich && name === 'style') element.removeAttribute(attribute.name);
      if (/url\s*\(/iu.test(attribute.value) || name === 'style') {
        if (/url\s*\(\s*['"]?(?!#)|@import|expression\s*\(|\\/iu.test(attribute.value))
          element.removeAttribute(attribute.name);
      }
    }
    if (!rich && element.localName === 'style') element.remove();
    else if (
      rich &&
      element.localName === 'style' &&
      /@import|url\s*\(\s*['"]?(?!#)|expression\s*\(|\\/iu.test(element.textContent ?? '')
    )
      element.remove();
  }
  return output.innerHTML;
}

let katexStyles: Promise<void> | undefined;

export function getKatexStylesheetHref(doc: Document = document): string {
  return new URL('katex.css', doc.baseURI).href;
}

export function ensureKatexStylesheet(): Promise<void> {
  if (katexStyles) return katexStyles;
  katexStyles = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = getKatexStylesheetHref();
    link.setAttribute('data-workdesk-katex', '');
    const timeout = setTimeout(() => {
      link.remove();
      katexStyles = undefined;
      reject(new Error('Math styles unavailable.'));
    }, 10000);
    link.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    link.onerror = () => {
      clearTimeout(timeout);
      link.remove();
      katexStyles = undefined;
      reject(new Error('Math styles unavailable.'));
    };
    document.head.append(link);
  });
  return katexStyles;
}

export function getRichMarkdownStyles(): string {
  const sheet = [...document.styleSheets].find((entry) => entry.href === getKatexStylesheetHref());
  if (!sheet) return '';
  try {
    return [...sheet.cssRules]
      .map((rule) => rule.cssText)
      .join('\n')
      .replace(
        /url\(\s*(['"]?)(.*?)\1\s*\)/giu,
        (_match: string, _quote: string, path: string) =>
          `url("${new URL(path, sheet.href ?? document.baseURI).href}")`,
      );
  } catch {
    return '';
  }
}

interface MathExpression {
  source: string;
  display: boolean;
}
let diagramQueue = Promise.resolve();
let diagramId = 0;

function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;');
}

export async function renderRichMarkdown(
  markdown: string,
  theme: MarkdownTheme = 'light',
): Promise<string> {
  const expressions = new Map<string, MathExpression>();
  const diagrams = new Map<string, string>();
  const prefix = `wd-${crypto.randomUUID()}`;
  const parser = new Marked({ gfm: true, breaks: true });
  const mathToken = (source: string, display: boolean) => {
    const match = display
      ? /^\$\$([^]*?)\$\$(?:[ \t]*\n|$)/u.exec(source)
      : /^\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/u.exec(source);
    if (!match || !(match[1] ?? '').trim()) return undefined;
    if (!display && /^\d/u.test(match[1] ?? '') && !/[=+*/^_\\-]/u.test(match[1] ?? ''))
      return undefined;
    return {
      type: display ? 'workdeskBlockMath' : 'workdeskInlineMath',
      raw: match[0],
      text: match[1] ?? '',
    };
  };
  const mathRenderer = (token: Tokens.Generic, display: boolean) => {
    const id = `${prefix}-math-${expressions.size}`;
    expressions.set(id, { source: String(token['text']), display });
    return `<${display ? 'div' : 'span'} class="${id}"></${display ? 'div' : 'span'}>`;
  };
  parser.use({
    extensions: [
      {
        name: 'workdeskBlockMath',
        level: 'block',
        start: (source) => source.indexOf('$$'),
        tokenizer: (source) => mathToken(source, true),
        renderer: (token) => mathRenderer(token, true),
      },
      {
        name: 'workdeskInlineMath',
        level: 'inline',
        start: (source) => source.indexOf('$'),
        tokenizer: (source) => mathToken(source, false),
        renderer: (token) => mathRenderer(token, false),
      },
    ],
    renderer: {
      code({ text, lang }) {
        if ((lang ?? '').trim().toLowerCase() !== 'mermaid') return false;
        const id = `${prefix}-diagram-${diagrams.size}`;
        diagrams.set(id, text);
        return `<pre class="${id}"><code class="language-mermaid">${escapeHtml(text)}</code></pre>`;
      },
    },
  });
  const rendered = parser.parse(markdown, { async: false });
  const template = document.createElement('template');
  template.innerHTML = decorateCodeBlocks(sanitizeMarkdownHtml(rendered));
  if (expressions.size) {
    try {
      const katex = await import('katex');
      await ensureKatexStylesheet();
      for (const [id, expression] of expressions) {
        const target = template.content.querySelector(`.${id}`);
        if (!target) continue;
        target.innerHTML = sanitizeRichHtml(
          katex.renderToString(expression.source, {
            displayMode: expression.display,
            throwOnError: false,
            trust: false,
            strict: 'warn',
            maxExpand: 1000,
            maxSize: 20,
            output: 'htmlAndMathml',
          }),
        );
      }
    } catch {
      for (const [id, expression] of expressions) {
        const target = template.content.querySelector(`.${id}`);
        if (target) {
          target.className = 'markdown-render-error';
          target.textContent = `${expression.display ? '$$' : '$'}${expression.source}${expression.display ? '$$' : '$'}`;
        }
      }
    }
  }
  for (const [id, source] of diagrams) {
    const pre = template.content.querySelector(`.${id}`);
    if (!pre) continue;
    try {
      if (
        source.length > 50000 ||
        /%%\s*\{|^\s*---|\b(?:https?:|data:|img\s*:|image\s*:)/iu.test(source)
      )
        throw new Error('Unsupported diagram.');
      const mermaid = (await import('mermaid')).default;
      let svg = '';
      const operation = diagramQueue.then(async () => {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: theme === 'dark' ? 'dark' : 'default',
          suppressErrorRendering: true,
          maxTextSize: 50000,
        });
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden';
        document.body.append(host);
        try {
          svg = (await mermaid.render(`workdesk-mermaid-${++diagramId}`, source, host)).svg;
        } finally {
          host.remove();
        }
      });
      diagramQueue = operation.catch(() => undefined);
      await operation;
      const diagram = document.createElement('figure');
      diagram.className = 'mermaid-diagram';
      diagram.setAttribute('data-mermaid-source', source);
      diagram.innerHTML = sanitizeRichHtml(svg);
      if (!diagram.querySelector('svg')) throw new Error('Diagram unavailable.');
      (pre.closest('.code-block') ?? pre).replaceWith(diagram);
    } catch {
      const error = document.createElement('p');
      error.className = 'markdown-render-error';
      error.textContent =
        'This Mermaid diagram could not be rendered. Original source is shown below.';
      (pre.closest('.code-block') ?? pre).before(error);
    }
  }
  return template.innerHTML;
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
