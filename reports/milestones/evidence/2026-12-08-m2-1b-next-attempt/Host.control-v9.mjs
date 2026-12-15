import { createServer } from 'node:http';
import { controlRoute } from './ControlTransport-v9.mjs';
const controlToken=process.env.WORKDESK_CONTROL_TOKEN;
const controlOrigins=JSON.parse(process.env.WORKDESK_CONTROL_ORIGINS ?? 'null');
if (!Array.isArray(controlOrigins) || controlOrigins.some(origin=>!/^chrome-extension:\/\/[a-p]{32}$/.test(origin))) throw new Error('exact-extension-origins-required');
const handleControl=controlRoute({pipeName:'workdesk-control-0af24d4f-v8',token:controlToken,origins:controlOrigins,runId:'0af24d4f-aa30-4657-bfc1-134a9784efbf'});
delete process.env.WORKDESK_CONTROL_TOKEN;
delete process.env.WORKDESK_CONTROL_ORIGINS;
import { Buffer } from 'node:buffer';

const slots = new Map([
  ['host-budget-v5-listener.json', 1024],
  ['host-budget-v5-closed.json', 65536],
]);
const sent = new Set();

function publishHostEvidence(name, value, send = (text) => process.stdout.write(text)) {
  if (!slots.has(name) || sent.has(name)) throw new Error('host-evidence-slot-refused');
  const text = JSON.stringify(value);
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes > slots.get(name)) throw new Error('host-evidence-size');
  sent.add(name);
  // The host never writes evidence files. Native code parses this bounded frame
  // and commits its decoded bytes through the one session broker.
  send(JSON.stringify({ evidenceVersion: 5, name, text }) + '\n');
}

import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireGate } from "file:///C:/Users/sifat/AppData/Local/Temp/workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf/probe/dist-host/shared/protocol.js";
const probe = "C:\\Users\\sifat\\AppData\\Local\\Temp\\workdesk-m2-1b-browser-0af24d4f-aa30-4657-bfc1-134a9784efbf\\probe";
const root = dirname(probe), site = join(probe, 'site');
const expectedAssets = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/asset-manifest.fixed-v1.json'), 'utf8'));
const owner = JSON.parse(readFileSync(join(root, 'ownership.json'), 'utf8'));
requireGate(typeof owner === 'object' && owner !== null && 'runId' in owner && owner.runId === '0af24d4f-aa30-4657-bfc1-134a9784efbf', 'host-owner-mismatch');
const policy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; worker-src 'self'; connect-src 'none'; style-src 'self'; img-src 'none'; frame-src 'self'; base-uri 'none'; form-action 'none';";
const routes = new Map();
for (const name of ['page.html', 'target.html', 'no-rng.html', 'no-wasm.html', 'page.js', 'target.js', 'worker.js',
    'no-rng.js', 'no-wasm.js', 'worker-no-rng.js', 'worker-no-wasm.js', 'style.css']) {
    const path = join(site, name);
    requireGate(!lstatSync(path).isSymbolicLink(), 'static-link-refused');
    let bytes = readFileSync(path);
    requireGate(createHash('sha256').update(bytes).digest('hex') === expectedAssets[name], 'retained-static-hash');
    if (name.endsWith('.html') || name === 'page.js') bytes = Buffer.from(bytes.toString('utf8').replaceAll('0af24d4f-aa30-4657-bfc1-134a9784efbf', '0af24d4f-aa30-4657-bfc1-134a9784efbf'));
    requireGate(bytes.length <= 2097152, 'static-response-limit');
    if (name === 'page.js') {
        const home=dirname(fileURLToPath(import.meta.url));
        let source=readFileSync(join(home,'controller-ordinary-budget-v6.js'),'utf8');
        const start=source.indexOf('  async commit(name, bytes) {');
        const end=source.indexOf('  async exportResult(kind, value) {',start);
        if(start<0 || end<=start) throw new Error('controller-source-boundary');
        source=source.slice(0,start)+source.slice(end);
        const transport=readFileSync(join(home,'BrowserControl-v8.mjs'),'utf8').replace('export function','function');
        const binding="\nconst connection=new URLSearchParams(location.hash.slice(1));\ninstallControlTransport(ControllerBrokerV5,connection.get('broker'),connection.get('capability'),'0af24d4f-aa30-4657-bfc1-134a9784efbf');\nhistory.replaceState(null,'',location.pathname);\n";
        if(source.split('var evidenceLease;').length!==2) throw new Error('controller-init-boundary');
        source=source.replace('var evidenceLease;',transport+binding+'var evidenceLease;');
        if(/createWritable|createSyncAccessHandle|\.truncate\(/.test(source)) throw new Error('browser-writer-bypass');
        bytes=Buffer.from(source);
    }
    routes.set(`/${name}`, { bytes, mime: name.endsWith('.html') ? 'text/html; charset=utf-8' :
            name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
        csp: name.includes('no-wasm') ? policy.replace(" 'wasm-unsafe-eval'", '') : policy });
}
const evidence = dirname(fileURLToPath(import.meta.url));
const diagnostic = false;
requireGate(process.argv.length === 2 || (process.argv.length === 3 && diagnostic), 'host-arguments');
const evidencePrefix = 'host-budget-v5';
let active = 0, count = 0, closing = false;
const requests = [];
const server = createServer(async (request, response) => {
    if (request.url?.startsWith('/broker-control/')) {
        try {await handleControl(request,response);}
        catch {if(!response.headersSent){response.writeHead(500);response.end();}else response.destroy();}
        return;
    }
    const address = server.address();
    requireGate(address && typeof address !== 'string', 'listener-address');
    const path = request.url ?? '', method = request.method ?? '', asset = routes.get(path);
    let status = 200;
    if (request.headers.host !== `127.0.0.1:${address.port}` || !['GET', 'HEAD'].includes(method) || !asset)
        status = 400;
    if (active >= 4 || ++count > 512)
        status = 429;
    active++;
    response.on('close', () => { active--; });
    if (requests.length < 512)
        requests.push({ method, path: routes.has(path) ? path : 'rejected-path', status });
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', path==='/page.html' ? asset.csp.replace("connect-src 'none'", "connect-src 'self'") : (asset?.csp ?? policy));
    response.setHeader('Content-Type', asset?.mime ?? 'text/plain');
    response.writeHead(status);
    response.end(method === 'HEAD' || status !== 200 ? undefined : asset?.bytes);
    if (count > 512) {
        console.error('owned-static-server:request-limit');
        process.exitCode = 1;
        close();
    }
});
server.maxConnections = 4;
server.requestTimeout = 5000;
server.headersTimeout = 5000;
server.timeout = 5000;
server.keepAliveTimeout = 1000;
server.on('error', (error) => { console.error(`owned-static-server:${error.name}`); process.exitCode = 1; close(); });
server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    requireGate(address && typeof address !== 'string', 'listener-address');
    publishHostEvidence(evidencePrefix + '-listener.json', { pid: process.pid, host: address.address, port: address.port });

});
const poll = setInterval(() => { if (existsSync(join(evidence, evidencePrefix + '-stop')))
    close(); }, 100);
const lifetime = setTimeout(close, 1800000);
function close() {
    if (closing)
        return;
    closing = true;
    clearInterval(poll);
    clearTimeout(lifetime);
    server.close((error) => {
        publishHostEvidence(evidencePrefix + '-closed.json', { pid: process.pid, closed: !error, requests });
        if (error) {
            console.error('owned-static-server:close-failed');
            process.exitCode = 1;
        }
    });
}
