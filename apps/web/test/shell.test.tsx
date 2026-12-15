import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import OverviewPage from '../src/app/page.tsx';
import SamplePage from '../src/app/sample/page.tsx';
import NotFoundPage from '../src/app/not-found.tsx';
import { AppShell } from '../src/components/app-shell.tsx';
import { NavigationLinks } from '../src/components/shell-navigation.tsx';
import { PublicSampleView } from '../src/components/public-sample.tsx';
import { publicSample } from '../src/lib/public-sample.ts';

function linkTargets(markup: string): string[] {
  return [...markup.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => {
    assert.ok(match[1]);
    return match[1];
  });
}

for (const [pathname, expectedLabel] of [
  ['/', 'Overview'],
  ['/sample', 'Sample workspace'],
] as const) {
  test(`navigation identifies only ${pathname} as the current page`, () => {
    const markup = renderToStaticMarkup(<NavigationLinks pathname={pathname} />);
    assert.match(markup, /<nav aria-label="Main navigation">/);
    assert.deepEqual(linkTargets(markup), ['/', '/sample']);
    const currentLinks = [...markup.matchAll(/<a\b[^>]*aria-current="page"[^>]*>(.*?)<\/a>/g)];
    assert.equal(currentLinks.length, 1);
    assert.ok(currentLinks[0]?.[1]?.includes(expectedLabel));
  });
}

test('unknown routes do not mark an unrelated navigation item current', () => {
  const markup = renderToStaticMarkup(<NavigationLinks pathname="/unavailable" />);
  assert.doesNotMatch(markup, /aria-current/);
});

test('shared shell exposes a skip target, main landmark and persistent public notice', () => {
  const markup = renderToStaticMarkup(
    <AppShell>
      <OverviewPage />
    </AppShell>,
  );
  assert.match(markup, /<a[^>]*href="#main-content"[^>]*>Skip to content<\/a>/);
  assert.match(markup, /<main id="main-content" tabindex="-1">/);
  assert.match(markup, /Synthetic PUBLIC examples/);
  assert.match(markup, /Nothing you do here is saved/);
  assert.equal([...markup.matchAll(/<main\b/g)].length, 1);
  assert.equal([...markup.matchAll(/<h1\b/g)].length, 1);
  assert.doesNotMatch(markup, /<(?:input|button|form|textarea)\b/);
});

test('overview opens the sample and clearly distinguishes future functionality', () => {
  const markup = renderToStaticMarkup(<OverviewPage />);
  assert.deepEqual(linkTargets(markup), ['/sample']);
  assert.match(markup, /Open sample workspace/);
  assert.match(markup, /Accounts, editing, capture, vault, and sync are future work/);
  assert.ok(markup.includes(publicSample.title));
});

test('sample route renders the complete public note with a real return path', () => {
  const markup = renderToStaticMarkup(<SamplePage />);
  assert.deepEqual(linkTargets(markup), ['/']);
  assert.match(markup, /<article[^>]*aria-labelledby="document-title"/);
  assert.equal([...markup.matchAll(/id="document-title"/g)].length, 1);
  assert.equal([...markup.matchAll(/<h1\b/g)].length, 1);
  assert.match(markup, /PUBLIC · Synthetic/);
  for (const section of publicSample.sections) {
    assert.ok(markup.includes(section.title));
    assert.ok(markup.includes(section.body));
  }
  for (const item of publicSample.checklist) assert.ok(markup.includes(item));
  assert.doesNotMatch(markup, /<(?:input|button|form|textarea)\b/);
});

test('sample fixtures carry explicit synthetic public classification', () => {
  assert.equal(publicSample.classification, 'PUBLIC');
  assert.equal(publicSample.synthetic, true);
  assert.ok(publicSample.sections.length > 0);
  assert.ok(publicSample.checklist.length > 0);
});

test('note text is escaped rather than interpreted as markup or executable content', () => {
  const untrusted = '<script>alert("example")</script>';
  const markup = renderToStaticMarkup(
    <PublicSampleView
      sample={{
        ...publicSample,
        title: untrusted,
        summary: '<img src=x onerror=alert(1)>',
        sections: [{ title: untrusted, body: untrusted }],
        checklist: [untrusted],
      }}
    />,
  );
  assert.doesNotMatch(markup, /<script|<img/);
  assert.equal([...markup.matchAll(/&lt;script&gt;/g)].length, 4);
  assert.match(markup, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('not-found content explains the available pages and offers recovery', () => {
  const markup = renderToStaticMarkup(<NotFoundPage />);
  assert.match(markup, /<h1>This page is outside the preview\.<\/h1>/);
  assert.match(markup, /Overview and Sample workspace/);
  assert.deepEqual(linkTargets(markup), ['/']);
});

// Uses production build artifacts without starting a listener or browser.
test('production build prerenders both routes, correct active links, and not-found recovery', async () => {
  const manifest: unknown = JSON.parse(await readFile('.next/prerender-manifest.json', 'utf8'));
  assert.ok(typeof manifest === 'object' && manifest !== null && 'routes' in manifest);
  const routes = manifest.routes;
  assert.ok(typeof routes === 'object' && routes !== null);
  assert.ok('/' in routes);
  assert.ok('/sample' in routes);

  for (const [file, current] of [
    ['index', '/'],
    ['sample', '/sample'],
  ] as const) {
    const markup = await readFile(`.next/server/app/${file}.html`, 'utf8');
    assert.match(markup, /<html lang="en"/);
    assert.match(markup, /Synthetic PUBLIC examples/);
    assert.match(markup, /id="main-content"/);
    const anchors = [...markup.matchAll(/<a\b[^>]*>/g)].map((match) => match[0]);
    const active = anchors.filter((anchor) => anchor.includes('aria-current="page"'));
    assert.equal(active.length, 1);
    assert.ok(active[0]?.includes(`href="${current}"`));
    for (const href of linkTargets(markup)) {
      assert.ok(['/', '/sample', '#main-content'].includes(href), `Unexpected link: ${href}`);
    }
    assert.doesNotMatch(markup, /<(?:form|input|button|textarea|iframe)\b/);
    const assets = [...markup.matchAll(/(?:src|href)="([^"#][^"]*)"/g)];
    for (const asset of assets) {
      assert.ok(asset[1]?.startsWith('/'), `Non-local resource: ${asset[1]}`);
    }
  }
  const notFound = await readFile('.next/server/app/_not-found.html', 'utf8');
  assert.match(notFound, /This page is outside the preview/);
  assert.ok(linkTargets(notFound).includes('/'));
});
