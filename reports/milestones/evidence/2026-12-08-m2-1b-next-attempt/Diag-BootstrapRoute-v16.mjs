// Bounded, no-Chrome control of the bootstrap POST route on the owned host.
// The v15 control proved /page.html serves correctly; this exercises the next
// unexercised readiness-path assertion: POST /broker-bootstrap/<variant>.
// No Chrome, no extension, no directory grant. The capability token is compared
// in memory only and never written to the result file.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import http from 'node:http';

const home = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const NODE = 'C:\\nvm4w\\nodejs\\node.exe';
const PORT = 14795;
const HOST_FILE = process.argv[2] ?? 'Host.browser104-v11.mjs';
const RESULT = join(home, process.argv[3] ?? 'bootstrap-route-v16.json');

const selection = JSON.parse(readFileSync(join(home, 'browser104-v11-selection.json'), 'utf8'));
const probe = join(dirname(dirname(selection.profile)), 'probe');

const work = mkdtempSync(join(tmpdir(), 'workdesk-m2-1b-v16-'));
const isoSession = join(work, 'session');
mkdirSync(isoSession, { recursive: true });           // no stop file inside
const cloneSelection = join(work, 'selection.json');
writeFileSync(cloneSelection, JSON.stringify({ ...selection, session: isoSession }), 'utf8');
const cloneHost = join(home, `Host.isolated-v16-${randomBytes(3).toString('hex')}.mjs`);
writeFileSync(cloneHost, readFileSync(join(home, HOST_FILE), 'utf8')
  .replace("join(home,'browser104-v11-selection.json')", JSON.stringify(cloneSelection)), 'utf8');

const TOKEN = randomBytes(32).toString('hex');
const ORDINARY = `http://127.0.0.1:${PORT}`;
const result = { mode: 'bootstrap-route-control-v16', hostFile: HOST_FILE, port: PORT, checks: [], cleanup: 'NOT RUN' };

function post({ path, origin, method = 'POST', body = '' , hostHeader }) {
  return new Promise(resolve => {
    const headers = { host: hostHeader ?? `127.0.0.1:${PORT}`, 'content-length': String(Buffer.byteLength(body)), origin };
    const req = http.request({ host: '127.0.0.1', port: PORT, path, method, timeout: 5000, headers }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        let json = null; try { json = JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'); } catch {}
        resolve({ status: res.statusCode, acao: res.headers['access-control-allow-origin'], json });
      });
    });
    req.on('timeout', () => req.destroy(new Error('client-timeout')));
    req.on('error', e => resolve({ status: 'ERR', error: `${e.code ?? e.name}: ${e.message}` }));
    req.end(body || undefined);
  });
}
const note = (name, ok, detail) => result.checks.push({ name, result: ok ? 'PASS' : 'FAIL', detail });

let child = null;
try {
  child = spawn(NODE, [cloneHost], {
    cwd: probe, windowsHide: true,
    env: { ...process.env, WORKDESK_CONTROL_TOKEN: TOKEN },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let out = '', err = '';
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { err += d; });

  let up = false;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && !up) {
    up = out.includes('host-budget-v5-listener.json');
    if (!up) await new Promise(r => setTimeout(r, 50));
  }
  result.hostStarted = up; result.hostPid = child.pid;
  if (!up) { note('host-listener-frame', false, 'none within 15s'); result.hostStderr = err.replace(/\s+/g, ' ').slice(0, 400); throw new Error('no listener'); }

  // B1: the ordinary (page) variant with the loopback Origin must mint a capability.
  const b1 = await post({ path: '/broker-bootstrap/ordinary', origin: ORDINARY });
  const minted = b1.status === 200 && b1.json && b1.json.endpoint === `${ORDINARY}/`;
  const tokenOk = !!(b1.json && b1.json.token === TOKEN);
  note('B1-ordinary-accepted', minted, `status=${b1.status} endpoint=${b1.json?.endpoint ?? '-'} acao=${b1.acao ?? '-'} tokenMatchesIssued=${tokenOk} runIdOk=${b1.json?.runId === selection.runId}`);
  result.tokenRoundTripped = tokenOk;

  // B2: replay of an already-used Origin must be refused (single-use guard).
  const b2 = await post({ path: '/broker-bootstrap/ordinary', origin: ORDINARY });
  note('B2-replay-refused', b2.status === 409, `status=${b2.status} (expect 409)`);

  // B3: a foreign Origin must be refused.
  const b3 = await post({ path: '/broker-bootstrap/ordinary', origin: `http://127.0.0.1:${PORT + 1}` });
  note('B3-foreign-origin-refused', b3.status === 403, `status=${b3.status} (expect 403)`);

  // B4: non-POST must be refused.
  const b4 = await post({ path: '/broker-bootstrap/ordinary', origin: ORDINARY, method: 'GET' });
  note('B4-non-post-refused', b4.status === 403, `status=${b4.status} (expect 403)`);

  // B5: a request body must be refused (content-length must be 0).
  const b5 = await post({ path: '/broker-bootstrap/ordinary', origin: ORDINARY, body: 'x' });
  note('B5-body-refused', b5.status === 403, `status=${b5.status} (expect 403)`);

  // B6: a non-ordinary variant without a real extension profile must be refused,
  // and must NOT mint a capability for an origin it cannot verify.
  const b6 = await post({ path: '/broker-bootstrap/normal', origin: `chrome-extension://${'a'.repeat(32)}` });
  note('B6-unverified-extension-refused', b6.status === 403, `status=${b6.status} (expect 403, no capability)`);

  const failed = result.checks.filter(c => c.result === 'FAIL').map(c => c.name);
  result.outcome = failed.length ? 'BOOTSTRAP-ASSERTION-FAILED' : 'BOOTSTRAP-ASSERTIONS-PASS';
  result.failedChecks = failed;
} catch (error) {
  result.failureType = error.constructor.name;
  result.failure = String(error.message).slice(0, 300);
  result.outcome ??= 'CONTROL-BLOCKED';
} finally {
  if (child && child.exitCode === null) {
    child.kill();
    await new Promise(r => { const t = setTimeout(r, 5000); child.once('exit', () => { clearTimeout(t); r(); }); });
  }
  result.childExit = child ? child.exitCode : null;
  const after = await post({ path: '/broker-bootstrap/ordinary', origin: ORDINARY }).catch(() => ({ status: 'ERR' }));
  result.portFreeAfter = after.status === 'ERR';
  result.cleanup = result.portFreeAfter ? 'VERIFIED' : 'FAILED / PORT STILL SERVING';
  writeFileSync(RESULT, JSON.stringify(result, null, 2), 'utf8');
  rmSync(work, { recursive: true, force: true });
  rmSync(cloneHost, { force: true });
}
writeFileSync(RESULT, JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result));
process.exit(0);
