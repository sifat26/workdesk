import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

// All reconstructed bytes stay in memory. Never load a fixture as code.
/** @param {string} name */
const read = (name) => readFileSync(join(import.meta.dirname, '..', name), 'utf8');
/** @param {string | Buffer} text */
const hash = (text) => createHash('sha256').update(text).digest('hex');
const preparation = 'integration-preparation-20261211-v21-6a93f2c8-r3/';
const recipe = read('integration-closure-20261211-v22-a1/Recipe-v22.json');
assert.equal(hash(recipe), '37cc5c4906e4b7f4f7e617d5a1cd932e52ce760141bf8ab27edee901c64a8496');
const { sources } = JSON.parse(recipe);
const archive = read('../2026-12-07-m2-1b-browser-preflight.json');
assert.equal(hash(archive), '2507f5337a7fc1aca0ed7fb2063c419da6870869b04eae5b2e0c0fa0b5852d75');
const historical = JSON.parse(archive);
const run = '0af24d4f-aa30-4657-bfc1-134a9784efbf';
const runner = `runner-${run}/`;
const fixtures = new Map();
const original = new Map();
for (const entry of historical.sources) {
  const bytes = Buffer.from(entry.content, 'base64');
  assert.equal(bytes.length, entry.bytes);
  assert.equal(hash(bytes), entry.sha256);
  const text = bytes.toString().replaceAll(historical.runId, run);
  original.set(entry.relative, text);
  if (/^probe\/(site|extension-[^/]+)\//.test(entry.relative)) fixtures.set(entry.relative, text);
}

// Reverse the changes in Build-WriterCandidate-v5 and Repair-Host-v1.
const page = read('controller-ordinary-budget-v5.js')
  .split('var evidenceLease;\n')[1]
  .replace('Object.keys(parsed).length === 3', 'Object.keys(parsed).length === 2')
  .replace(/^ {4}evidenceLease = .*\n/m, '')
  .replace(
    '    await evidenceLease.writeControl(name, value);',
    `    const writer = await (await this.directory.getFileHandle(name)).createWritable();
    await writer.write(text);
    await writer.close();`,
  )
  .replace(
    /^ {8}const kind = location\.protocol.*\n {8}output\.textContent = await evidenceLease\.exportResult.*$/m,
    '        display(value);',
  );
fixtures.set('probe/site/page.js', page);
const server = read(runner + 'server.fixed-v1.mjs')
  .replace(/from "file:.*protocol.js"/, "from '../shared/protocol.js'")
  .replace(
    /^const probe = .*$/m,
    "const probe = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');",
  )
  .replace(
    "join(dirname(fileURLToPath(import.meta.url)), 'asset-manifest.fixed-v1.json')",
    "join(probe, 'asset-manifest.json')",
  )
  .replace(/^const evidence = [\s\S]*?(?=let active = )/m, '')
  .replace(
    "join(evidence, evidencePrefix + '-listener.json')",
    "join(root, 'evidence', 'listener.json')",
  )
  .replace("join(evidence, evidencePrefix + '-stop')", "join(root, 'evidence', 'stop-server')")
  .replace(
    "join(evidence, evidencePrefix + '-closed.json')",
    "join(root, 'evidence', 'http-closed.json')",
  );
fixtures.set('probe/dist-host/host/server.js', server);
assert.equal(ts.version, '6.0.3');
const emitOptions = {
  compilerOptions: {
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    verbatimModuleSyntax: true,
  },
};
const protocol = ts.transpileModule(original.get('probe/src/shared/protocol.ts'), emitOptions);
fixtures.set('probe/dist-host/shared/protocol.js', protocol.outputText);
const { sourceAssetHashes } = JSON.parse(read(runner + 'preparation.json'));
const assets = Object.entries(sourceAssetHashes)
  .filter(([path]) => path.startsWith('probe/site/'))
  .map(([path, digest]) => [path.slice('probe/site/'.length), digest]);
fixtures.set('probe/asset-manifest.json', JSON.stringify(Object.fromEntries(assets)) + '\n');

const routing = read(preparation + 'ControlRouting-v21.ps1');
const binding = routing.match(/\$binding=@'\n([\s\S]*?)\n'@/)?.[1];
assert.ok(binding);
const bootstrap = read('ControllerBootstrap104-v11.txt').trim();
const transport = read('BrowserControl-v8.mjs').replace('export function', 'function');
const csp = read('Prepare-Browser104-v11.ps1').match(/\$csp="(.*)"/)?.[1];
assert.ok(csp);
const variants = ['normal', 'no-rng', 'no-wasm'];
for (const variant of variants) {
  const src = `probe/extension-${variant}/`;
  const dest = `probe/extension-broker104-${variant}/`;
  const html = original.get(src + 'mv3.html');
  fixtures.set(src + 'page.js', page);
  fixtures.set(dest + 'style.css', original.get(src + 'style.css'));
  fixtures.set(dest + 'mv3.html', html);
  const manifest = original
    .get(src + 'manifest.json')
    .replace("connect-src 'none'", 'connect-src http://127.0.0.1:*');
  fixtures.set(
    dest + 'manifest.json',
    JSON.stringify(JSON.parse(manifest)).replaceAll("'", '\\u0027') + '\n',
  );
  const controller = read(`controller-mv3-${variant}-budget-v6.js`)
    .replace(/ {2}async commit\([\s\S]*?(?= {2}async exportResult\()/, '')
    .replace('var evidenceLease;', `${transport}\n${binding}\nvar evidenceLease;`);
  fixtures.set(dest + 'page.js', controller);
  fixtures.set(dest + 'controller104-v11.js', controller.replace(binding, bootstrap));
  fixtures.set(
    dest + 'controller104-v11.html',
    html
      .replace('./page.js', './controller104-v11.js')
      .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`),
  );
}

// Reproduce the seven historical newline layouts even on a clean LF checkout.
/** @param {string} path */
function repositoryText(path) {
  const lf = read(path).replaceAll('\r\n', '\n');
  if (path.endsWith('Verify-Workspace.candidate-v3.ps1')) {
    return lf
      .split('\n')
      .map((s, i) => (i >= 29 && i <= 33 ? s + '\r' : s))
      .join('\n');
  }
  if (path.endsWith('Job.error5-diagnostic-v1.cs')) {
    let line = 0;
    return lf.replaceAll('\n', () => {
      line++;
      return (line >= 218 && line <= 234) || (line >= 300 && line <= 331) ? '\n' : '\r\n';
    });
  }
  return /\/(Operator\.cs|NoFollow\.cs|asset-manifest\.fixed-v1\.json|preservation-baseline\.json)$|^full-output-envelope-v1\.json$/.test(
    path,
  )
    ? lf.replaceAll('\n', '\r\n')
    : lf;
}

test('62 repository pins and 39 reconstructed fixture paths match v22', () => {
  let local = 0,
    recovered = 0,
    bytes = 0;
  const missing = [];
  for (const { key, bytes: length, sha256 } of sources) {
    const [root, path] = key.replaceAll('\\', '/').split('|');
    let text;
    if (root === 'retained') {
      text = fixtures.get(path);
      if (text === undefined) {
        missing.push(path);
        continue;
      }
      recovered++;
      bytes += length;
    } else {
      text = repositoryText(root === 'preparation' ? preparation + path : path);
      local++;
    }
    assert.equal(Buffer.byteLength(text), length, path);
    assert.equal(hash(text), sha256, path);
  }
  assert.deepEqual([local, recovered, bytes, missing.length], [62, 39, 243195, 13]);
  assert.equal(missing[0], 'ownership.json');
  for (const path of missing.slice(1))
    assert.match(path, /\/(service-worker|worker(-no-(rng|wasm))?|target|no-(rng|wasm))\.js$/);
});

test('MV3 emissions and missing bundle pins agree with the preflight manifest', () => {
  const { entries } = JSON.parse(original.get('helpers/WorkspaceManifest-v3.json'));
  const emitted = new Set();
  for (const { path, bytes, sha256 } of entries) {
    if (!path.startsWith('probe/dist-mv3/') || !path.endsWith('.js')) continue;
    const source = original.get(path.replace('dist-mv3', 'src').replace(/\.js$/, '.ts'));
    const { outputText } = ts.transpileModule(source, emitOptions);
    assert.equal(Buffer.byteLength(outputText), bytes, path);
    assert.equal(hash(outputText), sha256, path);
    emitted.add(path);
  }
  assert.equal(emitted.size, 9);
  assert.ok(emitted.has('probe/dist-mv3/mv3/service-worker.js'));
  for (const { key, bytes, sha256 } of sources) {
    if (!key.startsWith('retained|probe')) continue;
    const path = key.slice(9).replaceAll('\\', '/');
    if (fixtures.has(path)) continue;
    const archived = path.replace('extension-broker104-', 'extension-');
    const entry = entries.find((/** @type {{path: string}} */ e) => e.path === archived);
    assert.equal(entry.bytes, bytes);
    assert.equal(entry.sha256, sha256);
  }
});

test('archived MV3 sources and selected pages reproduce both contract mismatches', () => {
  const candidate = read(preparation + 'Browser104-v21.pending.txt');
  assert.match(candidate, /throw 'Integration pending: execution prohibited'/);
  assert.match(candidate, /open controller104-v11\.html/);
  assert.match(candidate, /\$script:bridge=\[WorkDeskDeadlineBridge\]::new/);
  assert.match(
    read(preparation + 'Deadline104-v21.ps1'),
    /caseId!="bridge-handshake" && !events.Exists/,
  );
  assert.match(
    original.get('probe/src/mv3/service-worker.ts'),
    /new URL\('\/mv3\.html'.*\r?\n.*event\.source\.url !== expected\.href/,
  );
  for (const variant of variants) {
    const base = `probe/extension-broker104-${variant}/controller104-v11`;
    const html = fixtures.get(base + '.html');
    const js = fixtures.get(base + '.js');
    assert.match(html, /src="\.\/controller104-v11\.js"/);
    assert.ok(js.includes("history.replaceState(null,'',location.pathname)"));
    assert.ok(js.includes('button.id === "handshake"'));
    assert.ok(js.includes('bridge.run("operation", "bridge-handshake"'));
    assert.ok(js.includes('bridge.initialReadiness("mv3-initial-ready", () => create("mv3"))'));
    assert.ok(js.includes('service.postMessage('));
    assert.equal(html.includes('id="handshake"'), variant === 'normal');
    assert.equal(html.includes('id="registration-error"'), variant !== 'normal');
  }
});
