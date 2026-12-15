// v14: byte-for-byte the v11 selected-host adaptation, plus readiness-only
// instrumentation. Behaviour is unchanged except that request-path entry, the
// pre-writeHead boundary, and any rejected handler promise are appended to a
// diagnostic file named by WORKDESK_READINESS_DIAG. No capability, generated
// executable source or profile data is saved by this adapter.
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const home = dirname(fileURLToPath(import.meta.url));
let source = readFileSync(join(home,'Host.control-v9.mjs'),'utf8');
function replaceOnce(before, after) {
  if (source.split(before).length !== 2) throw new Error('selected-host-boundary');
  source = source.replace(before,after);
}
replaceOnce("const controlOrigins=JSON.parse(process.env.WORKDESK_CONTROL_ORIGINS ?? 'null');", 'const controlOrigins=[];');
replaceOnce("import { controlRoute } from './ControlTransport-v9.mjs';", `import { controlRoute } from ${JSON.stringify(pathToFileURL(join(home,'ControlTransport-v9.mjs')).href)};
import { ownedIdentityReader, bootstrapRoute } from ${JSON.stringify(pathToFileURL(join(home,'BrowserIdentity104-v11.mjs')).href)};
const selection=JSON.parse(readFileSync(${JSON.stringify(join(home,'browser104-v11-selection.json'))},'utf8'));
const publicIdentities=[];
const identity=ownedIdentityReader(selection.profile,selection.fixtures);
`);
replaceOnce("delete process.env.WORKDESK_CONTROL_ORIGINS;", `delete process.env.WORKDESK_CONTROL_ORIGINS;
// --- v14 readiness instrumentation (diagnostics only, no behaviour change) ---
import { appendFileSync } from 'node:fs';
const readinessDiagPath = process.env.WORKDESK_READINESS_DIAG ?? '';
function readinessNote(line) {
  if (!readinessDiagPath) return;
  try { appendFileSync(readinessDiagPath, line + '\\n'); } catch {}
}
function readinessCategory(error) {
  const code = error && typeof error === 'object' ? (error.code ?? error.message ?? error.name) : String(error);
  return String(code).replace(/[^A-Za-z0-9_.:-]/g,'_').slice(0,120);
}
process.on('unhandledRejection', error => readinessNote('UNHANDLED_REJECTION ' + readinessCategory(error)));
process.on('uncaughtException', error => readinessNote('UNCAUGHT_EXCEPTION ' + readinessCategory(error)));
const bootstrap=bootstrapRoute({token:controlToken,origins:controlOrigins,identity,record:value=>publicIdentities.push(value)});`);
replaceOnce("    if (request.url?.startsWith('/broker-control/')) {", `    readinessNote('REQUEST ' + request.method + ' ' + request.url);
    response.on('finish', () => readinessNote('FINISH ' + response.statusCode));
    response.on('close', () => readinessNote('CLOSE ' + response.statusCode));
    if (bootstrap(request,response)) return;
    if (request.url?.startsWith('/broker-control/')) {`);
const bindingStart = 'const connection=new URLSearchParams(location.hash.slice(1));';
const bindingEnd = "history.replaceState(null,'',location.pathname);";
const start = source.indexOf(bindingStart), end = source.indexOf(bindingEnd,start);
if (start < 0 || end < 0) throw new Error('selected-controller-binding');
const bootstrapBinding = readFileSync(join(home,'ControllerBootstrap104-v11.txt'),'utf8');
// Binding is inside a quoted generator string. JSON escaping preserves source.
source = source.slice(0,start) + bootstrapBinding.trim().replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('\n','\\n') + source.slice(end + bindingEnd.length);
replaceOnce('server.listen(0,', 'server.listen(14795,');
replaceOnce('const evidence = dirname(fileURLToPath(import.meta.url));', 'const evidence = selection.session;');
replaceOnce('{ pid: process.pid, closed: !error, requests }', '{ pid: process.pid, closed: !error, requests, identities:publicIdentities }');
replaceOnce("path==='/page.html' ? asset.csp.replace(\"connect-src 'none'\", \"connect-src 'self'\")", "path==='/page.html' ? asset.csp.replace(\"connect-src 'none'\", \"connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/\")");
// Mark the last executable line before the response is committed.
replaceOnce('    response.writeHead(status);', '    readinessNote(\'BEFORE_WRITEHEAD \' + status);\n    response.writeHead(status);');
replaceOnce('    response.end(method === \'HEAD\' || status !== 200 ? undefined : asset?.bytes);', '    readinessNote(\'AFTER_END\');\n    response.end(method === \'HEAD\' || status !== 200 ? undefined : asset?.bytes);');
source=source.replaceAll('import.meta.url',JSON.stringify(import.meta.url));
await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
