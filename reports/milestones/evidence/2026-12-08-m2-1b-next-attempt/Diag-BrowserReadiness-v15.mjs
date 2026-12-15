// Bounded, no-Chrome readiness diagnosis, orchestrated in-process.
// Replaces the PowerShell 5.1 Start-Process orchestration, which hung before
// writing results. Starts ONLY the same owned loopback host on port 14795,
// replays the candidate's assertions, then stops the child and verifies the
// port is free. No Chrome, no extension, no capability is persisted.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';
import http from 'node:http';

const home = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const NODE = 'C:\\nvm4w\\nodejs\\node.exe';
const PORT = 14795;
const HOST_FILE = process.argv[2] ?? 'Host.browser104-v14.mjs';
const RESULT = join(home, process.argv[3] ?? 'readiness-diagnosis-v15.json');

const selectionRaw = readFileSync(join(home, 'browser104-v11-selection.json'), 'utf8');
const selection = JSON.parse(selectionRaw);
const probe = join(dirname(dirname(selection.profile)), 'probe');

const work = mkdtempSync(join(tmpdir(), 'workdesk-m2-1b-v15-'));
const isoSession = join(work, 'session');
mkdirSync(isoSession, { recursive: true });

// Clean clone: identical selection, but a session dir that holds no stop file.
const cloneSelection = join(work, 'selection.json');
writeFileSync(cloneSelection, JSON.stringify({ ...selection, session: isoSession }), 'utf8');

const hostText = readFileSync(join(home, HOST_FILE), 'utf8')
  .replace("join(home,'browser104-v11-selection.json')", JSON.stringify(cloneSelection));
const cloneHost = join(home, `Host.isolated-v15-${randomBytes(3).toString('hex')}.mjs`);
writeFileSync(cloneHost, hostText, 'utf8');

const trace = join(work, 'readiness.trace');
const result = {
  mode: 'no-chrome-readiness-diagnosis-v15', hostFile: HOST_FILE, port: PORT,
  checks: [], hostStarted: false, browserStarted: false, cleanup: 'NOT RUN'
};

const note = (name, ok, detail) => result.checks.push({ name, result: ok ? 'PASS' : 'FAIL', detail });

function httpProbe(method) {
  return new Promise(resolve => {
    const started = Date.now();
    const req = http.request(
      { host: '127.0.0.1', port: PORT, path: '/page.html', method, timeout: 5000, headers: { host: `127.0.0.1:${PORT}` } },
      res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve({
          ok: true, status: res.statusCode, ctype: res.headers['content-type'],
          nosniff: res.headers['x-content-type-options'], csp: res.headers['content-security-policy'] ?? '',
          bytes: Buffer.concat(chunks).length, ms: Date.now() - started
        }));
      });
    req.on('timeout', () => { req.destroy(new Error(`client-timeout-${Date.now() - started}ms`)); });
    req.on('error', e => resolve({ ok: false, error: `${e.code ?? e.name}: ${e.message}`, ms: Date.now() - started }));
    req.end();
  });
}

let child = null;
try {
  // Precondition: the port must be free, otherwise the host cannot bind.
  const pre = await httpProbe('HEAD');
  if (pre.ok) throw new Error('port already serving before diagnosis');

  child = spawn(NODE, [cloneHost], {
    cwd: probe, windowsHide: true,
    env: { ...process.env, WORKDESK_CONTROL_TOKEN: randomBytes(32).toString('hex'), WORKDESK_READINESS_DIAG: trace },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let stdoutBuf = '', stderrBuf = '';
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', d => { stdoutBuf += d; });
  child.stderr.on('data', d => { stderrBuf += d; });

  let listener = null;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && !listener) {
    for (const line of stdoutBuf.split('\n')) {
      if (!line.includes('evidenceVersion')) continue;
      try {
        const frame = JSON.parse(line);
        if (frame.name === 'host-budget-v5-listener.json') listener = { frame: frame.name, ...JSON.parse(frame.text) };
      } catch { /* partial line */ }
    }
    if (!listener) await new Promise(r => setTimeout(r, 50));
  }
  result.hostStarted = !!listener;
  result.hostPid = child.pid;
  if (!listener) {
    note('host-listener-frame', false, 'no listener frame within 15s');
    result.hostStderr = stderrBuf.replace(/\s+/g, ' ').trim().slice(0, 600);
    throw new Error('host did not publish a listener frame');
  }

  // A: listener identity, in the candidate's own comparison shape.
  const a = listener.pid === child.pid && listener.port === PORT && listener.host === '127.0.0.1';
  note('A-listener-identity', a, `frame.pid=${listener.pid} child.pid=${child.pid} port=${listener.port} host=${listener.host}`);

  // C: loopback HTTP contract on /page.html.
  const head = await httpProbe('HEAD');
  if (!head.ok) note('C-http-head-contract', false, `transport: ${head.error} after ${head.ms}ms`);
  else {
    const cspOk = head.csp.includes('connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/');
    note('C-http-head-contract',
      head.status === 200 && head.ctype === 'text/html; charset=utf-8' && head.nosniff === 'nosniff' && cspOk,
      `status=${head.status} ctype=${head.ctype} nosniff=${head.nosniff} cspConnectSrc=${cspOk} ms=${head.ms}`);
    result.cspHead = head.csp;
  }
  const get = await httpProbe('GET');
  note('D-plain-GET', get.ok && get.status === 200 && get.bytes > 0,
    get.ok ? `status=${get.status} bytes=${get.bytes} ms=${get.ms}` : `transport: ${get.error}`);

  result.outcome = result.checks.some(c => c.result === 'FAIL') ? 'READINESS-ASSERTION-FAILED' : 'READINESS-ASSERTIONS-PASS';
} catch (error) {
  result.failureType = error.constructor.name;
  result.failure = String(error.message).slice(0, 400);
  result.outcome ??= 'DIAGNOSIS-BLOCKED';
} finally {
  result.readinessTrace = existsSync(trace) ? readFileSync(trace, 'utf8').slice(0, 4000) : '';
  if (child && child.exitCode === null) {
    child.kill();
    await new Promise(r => { const t = setTimeout(r, 5000); child.once('exit', () => { clearTimeout(t); r(); }); });
  }
  result.childExit = child ? child.exitCode : null;
  // Containment: the port must be free again.
  const after = await httpProbe('HEAD');
  result.portFreeAfter = !after.ok;
  result.cleanup = after.ok ? 'FAILED / PORT STILL SERVING' : 'VERIFIED';
  writeFileSync(RESULT, JSON.stringify(result, null, 2), 'utf8');
  rmSync(work, { recursive: true, force: true });
  rmSync(cloneHost, { force: true });
}

writeFileSync(RESULT, JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result));
process.exit(0);
