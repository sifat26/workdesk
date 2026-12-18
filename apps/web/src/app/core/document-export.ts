import { sanitizeFilename } from './download';
import { getRichMarkdownStyles, renderRichMarkdown, sanitizeRichHtml } from './markdown';

export interface ExportDocument {
  readonly markdown: string;
  readonly title?: string;
  readonly filename?: string;
  readonly language?: string;
}

export interface ExportRun {
  readonly text: string;
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly strike?: boolean;
  readonly code?: boolean;
  readonly link?: string;
}

export interface ExportParagraph {
  readonly kind: 'paragraph';
  readonly runs: readonly ExportRun[];
  readonly heading?: number;
  readonly quote?: boolean;
  readonly code?: boolean;
  readonly list?: {
    readonly id: number;
    readonly level: number;
    readonly ordered: boolean;
    readonly start: number;
  };
}

export type ExportBlock =
  | ExportParagraph
  | { readonly kind: 'table'; readonly rows: readonly (readonly ExportParagraph[][])[] }
  | { readonly kind: 'diagram'; readonly svg: string; readonly fallback: string };

export interface DocumentModel {
  readonly blocks: readonly ExportBlock[];
  readonly notices: readonly string[];
}

const MATH_NOTICE = 'Word exports show math as readable source text.';
const DIAGRAM_NOTICE = 'A diagram could not be converted; its source or description was included.';

export function exportMarkdown(document: ExportDocument): string {
  const language = document.language?.trim().toLowerCase() ?? '';
  if (!language || ['markdown', 'md', 'mdx'].includes(language)) return document.markdown;
  const longestFence = Math.max(
    2,
    ...(document.markdown.match(/`+/gu) ?? []).map((run) => run.length),
  );
  const fence = '`'.repeat(longestFence + 1);
  const label = /^[a-z0-9_+.#-]{1,32}$/iu.test(language) ? language : 'text';
  return `${fence}${label}\n${document.markdown}\n${fence}`;
}

export function exportFilename(document: ExportDocument, extension: string): string {
  const name = document.filename || document.title || 'document';
  return `${sanitizeFilename(name.replace(/\.[^.\\/]+$/u, ''), 'document')}.${extension}`;
}

function safeLink(value: string): string | undefined {
  if (
    /^(?:https?:\/\/|mailto:)/iu.test(value) &&
    ![...value].some((character) => character.charCodeAt(0) <= 32)
  ) {
    try {
      const parsed = new URL(value);
      if (!parsed.username && !parsed.password) return parsed.href;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

// The rich renderer sanitizes first. This second boundary removes resources and
// interactivity that are inappropriate in a standalone export/print document.
export function sanitizeExportHtml(html: string): string {
  const parsed = document.createElement('template');
  parsed.innerHTML = html;
  for (const input of parsed.content.querySelectorAll('input')) {
    input.replaceWith(document.createTextNode(input.hasAttribute('checked') ? '[x] ' : '[ ] '));
  }
  parsed.innerHTML = sanitizeRichHtml(parsed.innerHTML);
  for (const element of parsed.content.querySelectorAll(
    'script,iframe,object,embed,form,button,textarea,select,link,meta,base,audio,video,source,foreignObject,animate,animateMotion,animateTransform,set',
  ))
    element.remove();
  for (const element of parsed.content.querySelectorAll('*')) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (
        name.startsWith('on') ||
        [
          'srcset',
          'srcdoc',
          'action',
          'formaction',
          'poster',
          'ping',
          'target',
          'download',
        ].includes(name)
      ) {
        element.removeAttribute(attribute.name);
      } else if (name === 'href' || name === 'xlink:href') {
        if (element.localName === 'a') {
          const link = safeLink(value);
          if (link) element.setAttribute('href', link);
          else element.removeAttribute(attribute.name);
          element.setAttribute('rel', 'noreferrer noopener');
        } else if (!/^#[a-z0-9_.:-]+$/iu.test(value)) {
          element.removeAttribute(attribute.name);
        }
      } else if (name === 'src') {
        if (
          element.localName !== 'img' ||
          !/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/iu.test(value)
        ) {
          element.removeAttribute(attribute.name);
        }
      } else if (/url\s*\(/iu.test(value) && name !== 'style') {
        if (!/^url\(\s*['"]?#[a-z0-9_.:-]+['"]?\s*\)$/iu.test(value))
          element.removeAttribute(attribute.name);
      }
    }
    const style = element.getAttribute('style');
    if (style) element.setAttribute('style', localStyles(style));
    if (element.localName === 'style') element.textContent = localStyles(element.textContent ?? '');
    if (element.localName === 'input') {
      const replacement = document.createTextNode(
        element.hasAttribute('checked') ? '[x] ' : '[ ] ',
      );
      element.replaceWith(replacement);
    }
  }
  for (const image of parsed.content.querySelectorAll('img:not([src])')) {
    image.replaceWith(document.createTextNode(image.getAttribute('alt') || '[Image omitted]'));
  }
  return parsed.innerHTML;
}

function localStyles(css: string, allowLocalFonts = false): string {
  // CSS comes only from local renderer output/package CSS. Fail closed for CSS
  // escapes, imports and any URL except embedded fonts/images or SVG fragments.
  return css
    .replace(/[^;{}]*\\[^;{}]*/gu, '')
    .replace(/@import[^;]*(?:;|$)/giu, '')
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/giu, (match: string, _quote: string, url: string) => {
      if (/[<>\\]/u.test(url)) return 'url("")';
      if (
        /^(?:data:(?:font\/|application\/font-|image\/(?:png|jpeg|gif|webp);)|#[a-z0-9_.:-]+$)/iu.test(
          url.trim(),
        )
      )
        return match;
      if (allowLocalFonts) {
        try {
          const font = new URL(url, document.baseURI);
          if (
            font.origin === location.origin &&
            !font.search &&
            !font.hash &&
            !font.username &&
            !font.password &&
            /^\/(?:[a-z0-9_.-]+\/)*KaTeX_[a-z0-9_-]+\.(?:woff2?|ttf)$/iu.test(font.pathname)
          )
            return `url("${font.href}")`;
        } catch {
          return 'url("")';
        }
      }
      return 'url("")';
    })
    .replace(/<\/style/giu, '')
    .replace(/expression\s*\([^)]*\)/giu, '');
}

function inlineRuns(nodes: Iterable<Node>, inherited: Omit<ExportRun, 'text'> = {}): ExportRun[] {
  const runs: ExportRun[] = [];
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent) runs.push({ text: node.textContent, ...inherited });
      continue;
    }
    if (!(node instanceof Element)) continue;
    const tag = node.localName;
    if (['ul', 'ol', 'table', 'style', 'svg', 'button', 'input'].includes(tag)) continue;
    if (tag === 'br') {
      runs.push({ text: '\n', ...inherited });
      continue;
    }
    if (node.classList.contains('katex')) {
      const source = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
      runs.push({
        text: source || node.querySelector('.katex-mathml')?.textContent || node.textContent || '',
        ...inherited,
      });
      continue;
    }
    const link = tag === 'a' ? safeLink(node.getAttribute('href') ?? '') : inherited.link;
    runs.push(
      ...inlineRuns(node.childNodes, {
        ...inherited,
        ...(['b', 'strong', 'th'].includes(tag) ? { bold: true } : {}),
        ...(['i', 'em'].includes(tag) ? { italic: true } : {}),
        ...(['s', 'del', 'strike'].includes(tag) ? { strike: true } : {}),
        ...(tag === 'code' ? { code: true } : {}),
        ...(link ? { link } : {}),
      }),
    );
  }
  return runs;
}

export function buildDocumentModel(html: string): DocumentModel {
  const template = document.createElement('template');
  template.innerHTML = sanitizeExportHtml(html);
  const parsed = template.content;
  const notices = new Set<string>();
  if (parsed.querySelector('.katex,math')) notices.add(MATH_NOTICE);
  let listId = 0;
  const walk = (parent: Element | DocumentFragment, level = 0, quote = false): ExportBlock[] => {
    const blocks: ExportBlock[] = [];
    let pending: Node[] = [];
    const flush = () => {
      const runs = inlineRuns(pending);
      if (runs.some((run) => run.text.trim()))
        blocks.push({ kind: 'paragraph', runs, ...(quote ? { quote } : {}) });
      pending = [];
    };
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        pending.push(node);
        continue;
      }
      if (!(node instanceof Element)) continue;
      const tag = node.localName;
      if (tag === 'style' || tag === 'button') continue;
      if (
        ['strong', 'b', 'em', 'i', 's', 'del', 'a', 'code', 'span', 'br', 'math', 'input'].includes(
          tag,
        )
      ) {
        pending.push(node);
        continue;
      }
      flush();
      const svg =
        tag === 'svg'
          ? node
          : node.matches('.mermaid, .mermaid-diagram, [data-mermaid]')
            ? node.querySelector('svg')
            : null;
      if (svg) {
        blocks.push({
          kind: 'diagram',
          svg: new XMLSerializer().serializeToString(svg),
          fallback:
            node.getAttribute('data-mermaid-source') ||
            svg.querySelector('desc,title')?.textContent ||
            'Mermaid diagram (image conversion unavailable)',
        });
      } else if (/^h[1-6]$/u.test(tag)) {
        blocks.push({
          kind: 'paragraph',
          runs: inlineRuns(node.childNodes),
          heading: Number(tag[1]),
        });
      } else if (tag === 'ul' || tag === 'ol') {
        const id = ++listId;
        const start = Math.max(1, Number(node.getAttribute('start')) || 1);
        for (const item of node.children) {
          if (item.localName !== 'li') continue;
          const children = walk(item, level + 1, quote);
          const first = children.findIndex((block) => block.kind === 'paragraph' && !block.list);
          if (first >= 0) {
            const paragraph = children[first] as ExportParagraph;
            children[first] = {
              ...paragraph,
              list: { id, level: Math.min(level, 8), ordered: tag === 'ol', start },
            };
          } else
            children.unshift({
              kind: 'paragraph',
              runs: [{ text: '' }],
              list: { id, level: Math.min(level, 8), ordered: tag === 'ol', start },
            });
          blocks.push(...children);
        }
      } else if (tag === 'blockquote') {
        blocks.push(...walk(node, level, true));
      } else if (tag === 'table') {
        const rows = [
          ...node.querySelectorAll(
            ':scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr',
          ),
        ].map((row) =>
          [...row.children]
            .filter((cell) => ['td', 'th'].includes(cell.localName))
            .map((cell) => {
              const paragraphs = walk(cell, level, quote).filter(
                (block): block is ExportParagraph => block.kind === 'paragraph',
              );
              return paragraphs.length
                ? paragraphs.map((paragraph) =>
                    cell.localName === 'th'
                      ? {
                          ...paragraph,
                          runs: paragraph.runs.map((run) => ({ ...run, bold: true })),
                        }
                      : paragraph,
                  )
                : [{ kind: 'paragraph' as const, runs: inlineRuns([cell]) }];
            }),
        );
        blocks.push({ kind: 'table', rows });
      } else if (tag === 'pre') {
        blocks.push({
          kind: 'paragraph',
          runs: [{ text: node.textContent || '', code: true }],
          code: true,
          ...(quote ? { quote } : {}),
        });
      } else if (['p', 'li'].includes(tag)) {
        blocks.push({
          kind: 'paragraph',
          runs: inlineRuns(node.childNodes),
          ...(quote ? { quote } : {}),
        });
      } else if (['div', 'section', 'article', 'figure', 'main', 'header'].includes(tag)) {
        if (!node.classList.contains('code-block-header')) blocks.push(...walk(node, level, quote));
      } else if (tag === 'hr') {
        blocks.push({ kind: 'paragraph', runs: [{ text: '---' }] });
      } else {
        blocks.push({ kind: 'paragraph', runs: inlineRuns([node]), ...(quote ? { quote } : {}) });
      }
    }
    flush();
    return blocks;
  };
  return { blocks: walk(parsed), notices: [...notices] };
}

export const DOCUMENT_PRINT_CSS = `
@page { margin: 18mm; }
:root { color-scheme: light; }
body { margin: 0 auto; padding: 24px; max-width: 900px; color: #18212f; background: white; font: 12pt/1.65 system-ui, sans-serif; overflow-wrap: anywhere; }
h1,h2,h3,h4,h5,h6 { line-height: 1.25; break-after: avoid; }
pre { padding: 12px; background: #f3f4f6; white-space: pre-wrap; overflow-wrap: anywhere; }
code { font-family: ui-monospace, monospace; font-size: .9em; }
blockquote { margin-left: 0; padding-left: 16px; border-left: 3px solid #94a3b8; }
table { border-collapse: collapse; width: 100%; } th,td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
img,svg { max-width: 100%; height: auto; } svg { overflow: visible; }
.code-block-header,button { display: none !important; }
pre,table,tr,figure,svg,.mermaid,.mermaid-diagram,.katex-display { break-inside: avoid; page-break-inside: avoid; }
a { color: #174ca4; } .katex-display { overflow: visible; }
@media print { body { max-width: none; padding: 0; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;

export function buildExportHtml(html: string, title = 'Document', css = ''): string {
  const titleElement = document.createElement('span');
  titleElement.textContent = title;
  const fontOrigin = /^https?:$/u.test(location.protocol) ? ` ${location.origin}` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; connect-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src 'self' data: blob:${fontOrigin}; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titleElement.innerHTML}</title><style>${DOCUMENT_PRINT_CSS}\n${localStyles(css, true)}</style></head><body><main>${sanitizeExportHtml(html)}</main></body></html>`;
}

export async function createHtmlExport(document: ExportDocument): Promise<string> {
  const html = await renderRichMarkdown(exportMarkdown(document), 'light');
  return buildExportHtml(
    html,
    document.title || document.filename || 'Document',
    getRichMarkdownStyles(),
  );
}

export function downloadExport(blob: Blob, filename: string): () => void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearTimeout(timer);
    URL.revokeObjectURL(url);
    anchor.remove();
  };
  try {
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = 'noreferrer';
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    // Give the browser time to begin consuming the download before revocation.
    timer = setTimeout(dispose, 1000);
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}

export interface PrintSession {
  readonly print: (html: string, signal?: AbortSignal) => Promise<void>;
  readonly dispose: () => void;
}

export function createPrintSession(): PrintSession {
  // Construct during the click, before lazy imports/rendering lose the gesture.
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.referrerPolicy = 'no-referrer';
  frame.title = 'Document print preview';
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10000px;top:0;border:0';
  document.body.append(frame);
  let disposed = false;
  let rejectPending: ((error: Error) => void) | undefined;
  let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    clearTimeout(cleanupTimer);
    frame.onload = null;
    frame.remove();
    rejectPending?.(new Error('Print cancelled.'));
    rejectPending = undefined;
  };
  return {
    dispose,
    async print(html, signal) {
      if (disposed || signal?.aborted) throw new Error('Print cancelled.');
      const abort = () => dispose();
      const cancelled = new Promise<never>((_resolve, reject) => {
        rejectPending = reject;
      });
      signal?.addEventListener('abort', abort, { once: true });
      try {
        await Promise.race([
          cancelled,
          new Promise<void>((resolve, reject) => {
            cleanupTimer = setTimeout(
              () => reject(new Error('Print preview took too long.')),
              15000,
            );
            frame.onload = () => {
              clearTimeout(cleanupTimer);
              resolve();
            };
            // Rebuild the document so this API never trusts caller-supplied head/CSP/scripts.
            const parsed = document.createElement('template');
            parsed.innerHTML = html;
            const title = parsed.content.querySelector('title')?.textContent || 'Document';
            const css = [...parsed.content.querySelectorAll('style')]
              .map((style) => style.textContent)
              .join('\n');
            for (const element of parsed.content.querySelectorAll('title,style,meta,link,base'))
              element.remove();
            frame.srcdoc = buildExportHtml(parsed.innerHTML, title, css);
          }),
        ]);
        if (disposed || signal?.aborted) throw new Error('Print cancelled.');
        const localDocument = frame.contentDocument;
        const localWindow = frame.contentWindow;
        if (!localDocument || !localWindow) throw new Error('Print preview is unavailable.');
        await Promise.race([
          cancelled,
          Promise.all([
            localDocument.fonts?.ready ?? Promise.resolve(),
            ...[...Array.from(localDocument.images ?? [])].map(
              (image) => image.decode?.().catch(() => undefined) ?? Promise.resolve(),
            ),
          ]),
          new Promise<never>((_resolve, reject) => {
            cleanupTimer = setTimeout(
              () => reject(new Error('Print assets took too long.')),
              15000,
            );
          }),
        ]);
        clearTimeout(cleanupTimer);
        if (disposed || signal?.aborted) throw new Error('Print cancelled.');
        await Promise.race([
          cancelled,
          new Promise<void>((resolve) =>
            localWindow.requestAnimationFrame(() =>
              localWindow.requestAnimationFrame(() => resolve()),
            ),
          ),
          new Promise<never>((_resolve, reject) => {
            cleanupTimer = setTimeout(() => reject(new Error('Print layout took too long.')), 5000);
          }),
        ]);
        clearTimeout(cleanupTimer);
        if (disposed || signal?.aborted) throw new Error('Print cancelled.');
        localWindow.addEventListener('afterprint', dispose, { once: true });
        localWindow.focus();
        localWindow.print();
        if (!disposed) cleanupTimer = setTimeout(dispose, 120000);
      } catch (error) {
        dispose();
        throw error;
      } finally {
        rejectPending = undefined;
        signal?.removeEventListener('abort', abort);
      }
    },
  };
}

async function diagramPng(
  svg: string,
  signal?: AbortSignal,
): Promise<{ data: Uint8Array; width: number; height: number }> {
  const template = document.createElement('template');
  template.innerHTML = sanitizeExportHtml(svg);
  const parsed = template.content.querySelector('svg');
  if (!parsed) throw new Error('Diagram unavailable.');
  const viewBox = parsed
    .getAttribute('viewBox')
    ?.split(/[\s,]+/u)
    .map(Number);
  const width = Math.max(
    1,
    Math.min(1200, Number(parsed.getAttribute('width')) || viewBox?.[2] || 800),
  );
  const height = Math.max(
    1,
    Math.min(1600, Number(parsed.getAttribute('height')) || viewBox?.[3] || 600),
  );
  parsed.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  parsed.setAttribute('width', String(width));
  parsed.setAttribute('height', String(height));
  const url = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(parsed)], { type: 'image/svg+xml' }),
  );
  const image = new Image();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      onAbort = () => reject(new Error('Export cancelled.'));
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });
      timer = setTimeout(() => reject(new Error('Diagram conversion timed out.')), 5000);
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Diagram conversion failed.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * 2);
    canvas.height = Math.ceil(height * 2);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image conversion unavailable.');
    context.scale(2, 2);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(new Error('Image conversion failed.'))),
        'image/png',
      ),
    );
    return { data: new Uint8Array(await blob.arrayBuffer()), width, height };
  } finally {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener('abort', onAbort);
    image.onload = null;
    image.onerror = null;
    image.src = '';
    URL.revokeObjectURL(url);
  }
}

export async function createDocxExport(
  document: ExportDocument,
  signal?: AbortSignal,
): Promise<{ blob: Blob; notices: readonly string[] }> {
  const [word, html] = await Promise.all([
    import('docx'),
    renderRichMarkdown(exportMarkdown(document), 'light'),
  ]);
  if (signal?.aborted) throw new Error('Export cancelled.');
  const model = buildDocumentModel(html);
  const notices = new Set(model.notices);
  const lists = new Map<number, NonNullable<ExportParagraph['list']>>();
  const paragraph = (block: ExportParagraph) => {
    if (block.list) lists.set(block.list.id, block.list);
    const children = block.runs.flatMap<
      InstanceType<typeof word.TextRun> | InstanceType<typeof word.ExternalHyperlink>
    >((run) => {
      const text = run.text.split('\n').map(
        (line, index) =>
          new word.TextRun({
            text: line,
            ...(index > 0 ? { break: 1 } : {}),
            bold: run.bold ?? false,
            italics: run.italic ?? false,
            strike: run.strike ?? false,
            ...(run.code || block.code ? { font: 'Consolas', size: 20 } : {}),
            ...(run.link ? { style: 'Hyperlink' } : {}),
          }),
      );
      return run.link ? [new word.ExternalHyperlink({ link: run.link, children: text })] : text;
    });
    const headings = [
      word.HeadingLevel.HEADING_1,
      word.HeadingLevel.HEADING_2,
      word.HeadingLevel.HEADING_3,
      word.HeadingLevel.HEADING_4,
      word.HeadingLevel.HEADING_5,
      word.HeadingLevel.HEADING_6,
    ];
    return new word.Paragraph({
      children,
      ...(block.heading
        ? { heading: headings[block.heading - 1] ?? word.HeadingLevel.HEADING_6 }
        : {}),
      ...(block.list
        ? { numbering: { reference: `list-${block.list.id}`, level: block.list.level } }
        : {}),
      ...(block.quote
        ? {
            indent: { left: 480 },
            border: {
              left: { color: '94A3B8', space: 8, style: word.BorderStyle.SINGLE, size: 12 },
            },
          }
        : {}),
      ...(block.code ? { shading: { fill: 'F3F4F6' }, spacing: { before: 120, after: 120 } } : {}),
    });
  };
  const children: (InstanceType<typeof word.Paragraph> | InstanceType<typeof word.Table>)[] = [];
  for (const block of model.blocks) {
    if (signal?.aborted) throw new Error('Export cancelled.');
    if (block.kind === 'paragraph') children.push(paragraph(block));
    else if (block.kind === 'table') {
      if (block.rows.length)
        children.push(
          new word.Table({
            width: { size: 100, type: word.WidthType.PERCENTAGE },
            rows: block.rows.map(
              (row, index) =>
                new word.TableRow({
                  tableHeader: index === 0,
                  children: row.map(
                    (cell) => new word.TableCell({ children: cell.map(paragraph) }),
                  ),
                }),
            ),
          }),
        );
    } else {
      try {
        const image = await diagramPng(block.svg, signal);
        const scale = Math.min(1, 600 / image.width);
        children.push(
          new word.Paragraph({
            children: [
              new word.ImageRun({
                type: 'png',
                data: image.data,
                transformation: { width: image.width * scale, height: image.height * scale },
              }),
            ],
          }),
        );
      } catch {
        if (signal?.aborted) throw new Error('Export cancelled.');
        notices.add(DIAGRAM_NOTICE);
        children.push(
          paragraph({
            kind: 'paragraph',
            runs: [{ text: block.fallback, code: true }],
            code: true,
          }),
        );
      }
    }
  }
  const file = new word.Document({
    title: document.title || document.filename || 'Document',
    creator: 'WorkDesk',
    numbering: {
      config: [...lists.values()].map((list) => ({
        reference: `list-${list.id}`,
        levels: Array.from({ length: 9 }, (_, level) => ({
          level,
          format: list.ordered ? word.LevelFormat.DECIMAL : word.LevelFormat.BULLET,
          text: list.ordered ? `%${level + 1}.` : '\u2022',
          start: list.start,
          alignment: word.AlignmentType.START,
          style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 260 } } },
        })),
      })),
    },
    sections: [{ children: children.length ? children : [new word.Paragraph('')] }],
  });
  const blob = await word.Packer.toBlob(file);
  if (signal?.aborted) throw new Error('Export cancelled.');
  return { blob, notices: [...notices] };
}
