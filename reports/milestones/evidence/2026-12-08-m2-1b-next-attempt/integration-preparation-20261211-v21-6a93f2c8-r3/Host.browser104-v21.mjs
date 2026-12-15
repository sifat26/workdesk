throw new Error('Integration pending: execution prohibited');
// Adapt the tested selected host in memory; keep its HTTP, broker and static
// checks. No capability, generated executable source or profile data is saved.
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const home = "G:\\WorkDesk_Project\\reports\\milestones\\evidence\\2026-12-08-m2-1b-next-attempt";
let source = readFileSync(join(home,'Host.control-v9.mjs'),'utf8');
function replaceOnce(before, after) {
  if (source.split(before).length !== 2) throw new Error('selected-host-boundary');
  source = source.replace(before,after);
}
replaceOnce("const controlOrigins=JSON.parse(process.env.WORKDESK_CONTROL_ORIGINS ?? 'null');", 'const controlOrigins=[];');
replaceOnce("import { controlRoute } from './ControlTransport-v9.mjs';", `import { controlRoute } from ${JSON.stringify(pathToFileURL(join(home,'ControlTransport-v9.mjs')).href)};
import { ownedIdentityReader, bootstrapRoute } from ${JSON.stringify(pathToFileURL(join(home,'BrowserIdentity104-v11.mjs')).href)};
const selection=JSON.parse(readFileSync(${JSON.stringify(join("G:\\WorkDesk_Project\\reports\\milestones\\evidence\\2026-12-08-m2-1b-next-attempt\\integration-preparation-20261211-v21-6a93f2c8-r3",'browser104-v21-selection.json'))},'utf8'));
const publicIdentities=[];
const identity=ownedIdentityReader(selection.profile,selection.fixtures);
`);
replaceOnce("delete process.env.WORKDESK_CONTROL_ORIGINS;", `delete process.env.WORKDESK_CONTROL_ORIGINS;
const bootstrap=bootstrapRoute({token:controlToken,origins:controlOrigins,identity,record:value=>publicIdentities.push(value)});`);
// argv and import.meta remain those of this wrapper; the tested host still has
// exactly two arguments, one listener and no filesystem evidence writer.
replaceOnce("    if (request.url?.startsWith('/broker-control/')) {", `    if (bootstrap(request,response)) return;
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
// Preserve every inner inherited filesystem source root explicitly.
source=source.replaceAll('dirname(fileURLToPath(import.meta.url))',JSON.stringify(home));
source=source.replace('requests.push({ method, path:', "requests.push({ method: ['GET','HEAD'].includes(method) ? method : 'rejected-method', path:");
source=source.replaceAll('import.meta.url',JSON.stringify(import.meta.url));
await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
