import { describe, expect, it } from 'vitest';
import {
  EMAIL_SNIPPETS,
  EMAIL_TEMPLATES,
  compileEmailHtml,
  extractPreheader,
  lintEmailHtml,
} from './email-compiler';

function parseHtml(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

function inlineStyle(element: Element | null): string {
  return element?.getAttribute('style') ?? '';
}

describe('compileEmailHtml CSS inlining', () => {
  it('inlines tag, class and id selectors with specificity and selector lists', () => {
    const source = `<!DOCTYPE html>
<html>
<head>
<style>
/* base paragraph */
p { color: #111111; }
#hero { color: #333333; }
.card { padding: 12px; color: #222222; }
.card, .notice { border: 1px solid #000000; }
</style>
</head>
<body>
<div id="hero" class="card notice"><p>Hello</p></div>
</body>
</html>`;
    const compiled = compileEmailHtml(source);
    const document = parseHtml(compiled);
    const hero = document.querySelector('#hero');
    const paragraph = document.querySelector('#hero p');

    expect(inlineStyle(hero)).toMatch(/color\s*:\s*#333333/);
    expect(inlineStyle(hero)).toMatch(/padding\s*:\s*12px/);
    expect(inlineStyle(hero)).toMatch(/border\s*:\s*1px solid #000000/);
    expect(inlineStyle(paragraph)).toMatch(/color\s*:\s*#111111/);
  });

  it('applies inline and !important precedence rules without losing priorities', () => {
    const source = `<!DOCTYPE html>
<html>
<head>
<style>
.note { color: #ff0000; background-color: #0000ff !important; margin: 10px !important; padding: 4px; }
#target { color: #008000 !important; }
</style>
</head>
<body>
<div id="target" class="note" style="color: #800080; background-color: #ffff00; margin: 2px !important; padding: 1px;">Content</div>
</body>
</html>`;
    const compiled = compileEmailHtml(source);
    const target = parseHtml(compiled).querySelector('#target');
    const style = inlineStyle(target);

    expect(style).toMatch(/color\s*:\s*#008000/);
    expect(style).toMatch(/color\s*:\s*#008000\s*!important/);
    expect(style).toMatch(/background-color\s*:\s*#0000ff\s*!important/);
    expect(style).toMatch(/margin\s*:\s*2px\s*!important/);
    expect(style).toMatch(/padding\s*:\s*1px/);
    expect(style).not.toMatch(/color\s*:\s*#800080/);
    expect(style).not.toMatch(/background-color\s*:\s*#ffff00/);
    expect(style).not.toMatch(/margin\s*:\s*10px/);
    expect(style).not.toMatch(/padding\s*:\s*4px/);
  });

  it('lets higher external specificity win over later lower-specificity rules and skips unsupported selectors', () => {
    const source = `<!DOCTYPE html>
<html>
<head>
<style>
#hero { color: #111111; }
.card { color: #222222; }
a:hover { color: #ff0000; }
.safe { font-weight: 700; }
a:unknown-pseudo( { color: #00ff00; }
</style>
</head>
<body>
<div id="hero" class="card"><a class="safe" href="https://example.com">Link</a></div>
</body>
</html>`;
    const compiled = compileEmailHtml(source);
    const document = parseHtml(compiled);
    const hero = document.querySelector('#hero');
    const link = document.querySelector('a.safe');

    expect(inlineStyle(hero)).toMatch(/color\s*:\s*#111111/);
    expect(inlineStyle(hero)).not.toMatch(/color\s*:\s*#222222/);
    expect(inlineStyle(link)).toMatch(/font-weight\s*:\s*700/);
  });

  it('preserves @media and other at-rules in a head style block while removing inlined plain rules', () => {
    const source = `<!DOCTYPE html>
<html>
<head>
<style>
@import url("https://example.com/extra.css");
@media only screen and (max-width: 600px) {
  .stack { display: block !important; width: 100% !important; }
}
.box { color: #123456; }
</style>
</head>
<body><div class="box stack">Responsive</div></body>
</html>`;
    const compiled = compileEmailHtml(source);
    const document = parseHtml(compiled);
    const box = document.querySelector('.box');
    const atRuleStyle = document.querySelector('style[data-workdesk-at-rules]');
    const allStyles = Array.from(document.querySelectorAll('style'))
      .map((style) => style.textContent ?? '')
      .join('\n');

    expect(atRuleStyle?.textContent).toContain('@media only screen and (max-width: 600px)');
    expect(atRuleStyle?.textContent).toContain('.stack');
    expect(atRuleStyle?.textContent).toContain('@import');
    expect(inlineStyle(box)).toMatch(/color\s*:\s*#123456/);
    expect(inlineStyle(box)).not.toMatch(/display\s*:\s*block/);
    expect(allStyles).not.toContain('.box { color: #123456; }');
  });
});

describe('compileEmailHtml document safety and email scaffolding', () => {
  it('adds meta charset and viewport, a body for fragments, and the MSO conditional head fix', () => {
    const compiled = compileEmailHtml('<span>Fragment content</span>');
    const document = parseHtml(compiled);

    expect(compiled.toLowerCase()).toContain('<!doctype html>');
    expect(document.head.querySelector('meta[charset="utf-8"]')).not.toBeNull();
    const viewport = document.head.querySelector('meta[name="viewport"]');
    expect(viewport?.getAttribute('content')).toBe('width=device-width, initial-scale=1');
    expect(document.body.querySelector('span')?.textContent).toBe('Fragment content');
    expect(compiled).toContain('<!--[if mso]>');
    expect(compiled).toContain('<![endif]-->');
    expect(compiled).toContain('mso-table-lspace:0pt');
    expect(compiled).toContain('-ms-interpolation-mode:bicubic');
    expect(compiled).toContain('border-collapse');
    expect(compiled).toContain('max-width:100%');
  });

  it('adds empty alt attributes only when images are missing alt text', () => {
    const compiled = compileEmailHtml(
      '<body><img src="one.png"><img src="two.png" alt="Product shot"></body>',
    );
    const images = Array.from(parseHtml(compiled).querySelectorAll('img'));

    expect(images).toHaveLength(2);
    expect(images[0]?.getAttribute('alt')).toBe('');
    expect(images[1]?.getAttribute('alt')).toBe('Product shot');
  });

  it('strips scripts, inline event handlers and javascript URLs', () => {
    const compiled = compileEmailHtml(
      `<body>
<script>alert("payload")</script>
<a href="javascript:alert(1)" onclick="alert(2)">Link</a>
<img src="pixel.png" onerror="alert(3)">
<div style="color: #111; background-image: url(javascript:alert(4));">Styled</div>
</body>`,
    );
    const document = parseHtml(compiled);
    const link = document.querySelector('a');
    const image = document.querySelector('img');
    const styled = document.querySelector('div[style]');

    expect(compiled).not.toMatch(/<script/i);
    expect(compiled).not.toContain('alert("payload")');
    expect(compiled).not.toMatch(/\sonclick=/i);
    expect(compiled).not.toMatch(/\sonerror=/i);
    expect(compiled).not.toMatch(/javascript:/i);
    expect(link?.getAttribute('href')).toBeNull();
    expect(link?.getAttribute('onclick')).toBeNull();
    expect(image?.getAttribute('onerror')).toBeNull();
    expect(inlineStyle(styled)).toMatch(/color\s*:\s*#111/);
  });

  it('inserts, escapes, reads and replaces the hidden preheader', () => {
    const source = '<body><p>Hello there</p></body>';
    const compiled = compileEmailHtml(source, '  <Special> offer & "save"  ');
    const document = parseHtml(compiled);
    const preheader = document.querySelector('[data-workdesk-preheader]');

    expect(preheader?.textContent).toBe('<Special> offer & "save"');
    expect(preheader?.getAttribute('style')).toContain('display:none');
    expect(preheader?.getAttribute('style')).toContain('mso-hide:all');
    expect(document.body.firstElementChild).toBe(preheader);
    expect(compiled).not.toContain('<Special>');
    expect(extractPreheader(compiled)).toBe('<Special> offer & "save"');
    expect(extractPreheader('<p>No preheader here</p>')).toBe('');
    expect(extractPreheader('<div><span></div>')).toBe('');

    const replaced = compileEmailHtml(
      '<body><div data-workdesk-preheader>Old preview</div><p>Body</p></body>',
      'New preview',
    );
    const replacedDocument = parseHtml(replaced);
    expect(replacedDocument.querySelectorAll('[data-workdesk-preheader]')).toHaveLength(1);
    expect(extractPreheader(replaced)).toBe('New preview');
  });

  it('compiles templates with a preheader and preserves the complete responsive document', () => {
    for (const template of EMAIL_TEMPLATES) {
      const compiled = compileEmailHtml(template.html, `Preview: ${template.name}`);
      const document = parseHtml(compiled);

      expect(compiled.toLowerCase()).toContain('<!doctype html>');
      expect(document.head.querySelector('meta[charset="utf-8"]')).not.toBeNull();
      expect(document.head.querySelector('meta[name="viewport"]')).not.toBeNull();
      expect(extractPreheader(compiled)).toBe(`Preview: ${template.name}`);
      expect(document.body.querySelector('[data-workdesk-preheader]')).not.toBeNull();
      expect(compiled).not.toMatch(/<script/i);
    }
  });
});

describe('lintEmailHtml', () => {
  it('warns about scripts, inline handlers and javascript URLs', () => {
    const warnings = lintEmailHtml(
      '<body><script>alert(1)</script><a href="javascript:alert(2)" onclick="alert(3)">Go</a></body>',
    );
    const scriptWarning = warnings.find((warning) => warning.code === 'script-tag');
    const handlerWarning = warnings.find((warning) => warning.code === 'inline-event-handler');
    const urlWarning = warnings.find((warning) => warning.code === 'javascript-url');

    expect(scriptWarning).toBeDefined();
    expect(['warning', 'error']).toContain(scriptWarning?.severity);
    expect(scriptWarning?.message).toMatch(/script/i);
    expect(handlerWarning?.severity).toBe('warning');
    expect(handlerWarning?.message).toMatch(/event handler/i);
    expect(urlWarning?.severity).toBe('warning');
    expect(urlWarning?.message).toMatch(/javascript/i);
  });

  it('warns about images missing alt text', () => {
    const warnings = lintEmailHtml('<body><img src="a.png"><img src="b.png" alt="ok"></body>');
    const warning = warnings.find((item) => item.code === 'img-missing-alt');

    expect(warning).toBeDefined();
    expect(warning?.severity).toBe('warning');
    expect(warning?.message).toMatch(/alt/i);
  });

  it('warns about external stylesheets and @import rules', () => {
    const warnings = lintEmailHtml(
      '<head><link rel="stylesheet"><style>@import url("https://example.com/more.css");</style></head><body></body>',
    );

    expect(warnings.some((warning) => warning.code === 'external-stylesheet')).toBe(true);
    expect(warnings.some((warning) => warning.code === 'css-import')).toBe(true);
    expect(warnings.find((warning) => warning.code === 'external-stylesheet')?.message).toMatch(
      /stylesheet/i,
    );
    expect(warnings.find((warning) => warning.code === 'css-import')?.message).toMatch(/@import/i);
  });

  it('warns when body content exceeds the 102 KB Gmail clipping threshold', () => {
    const source = `<body><p>${'a'.repeat(102 * 1024 + 10)}</p></body>`;
    const warnings = lintEmailHtml(source);
    const clipping = warnings.find((warning) => warning.code === 'gmail-clipping');

    expect(clipping).toBeDefined();
    expect(clipping?.severity).toBe('warning');
    expect(clipping?.message).toMatch(/Gmail/i);
    expect(clipping?.message).toMatch(/102 KB/);
    expect(clipping?.message).toMatch(/clip/i);
  });

  it('tolerates fragments and clean content without warnings', () => {
    expect(lintEmailHtml('<p>Hello fragment</p>')).toEqual([]);
    expect(lintEmailHtml('<img src="x.png" alt="ok"><style>.x{color:red}</style>')).toEqual([]);
  });
});

describe('email template and snippet catalogs', () => {
  it('exposes the exact six responsive templates with distinct nonempty content', () => {
    expect(EMAIL_TEMPLATES.map((template) => template.name)).toEqual([
      'Welcome',
      'Product Update',
      'Newsletter',
      'Release Notes',
      'Invoice/Receipt',
      'Minimal',
    ]);
    expect(new Set(EMAIL_TEMPLATES.map((template) => template.id)).size).toBe(6);
    expect(new Set(EMAIL_TEMPLATES.map((template) => template.html)).size).toBe(6);
    for (const template of EMAIL_TEMPLATES) {
      expect(template.id.trim().length).toBeGreaterThan(0);
      expect(template.description.trim().length).toBeGreaterThan(0);
      expect(template.html).toMatch(/<!doctype html>/i);
      expect(template.html).toContain('<style');
      expect(template.html).toContain('@media');
      expect(template.html).toContain('name="viewport"');
      expect(template.html).not.toMatch(/<script/i);
    }
  });

  it('exposes the exact five inline-styled HTML snippet fragments', () => {
    expect(EMAIL_SNIPPETS.map((snippet) => snippet.name)).toEqual([
      'Primary CTA Button',
      'Divider',
      '2-Column Feature Row',
      'Callout Box',
      'Signature/Footer',
    ]);
    expect(new Set(EMAIL_SNIPPETS.map((snippet) => snippet.id)).size).toBe(5);
    for (const snippet of EMAIL_SNIPPETS) {
      expect(snippet.description.trim().length).toBeGreaterThan(0);
      expect(snippet.html).toContain('style=');
      expect(snippet.html).not.toMatch(/<!doctype|<html|<body/i);
      expect(snippet.html).not.toMatch(/<script/i);
      const fragment = parseHtml(`<body>${snippet.html}</body>`);
      expect(fragment.body.children.length).toBeGreaterThan(0);
    }
    const featureRow = EMAIL_SNIPPETS.find((snippet) => snippet.name === '2-Column Feature Row');
    expect(parseHtml(`<body>${featureRow?.html ?? ''}</body>`).querySelectorAll('td')).toHaveLength(
      2,
    );
  });
});
