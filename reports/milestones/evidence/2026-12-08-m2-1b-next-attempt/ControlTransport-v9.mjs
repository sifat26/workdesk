import { connect } from 'node:net';
import { timingSafeEqual } from 'node:crypto';

const names = new Set(['request.json', 'completed.json']);

export function sendControl(pipeName, name, bytes) {
  return new Promise((resolve, reject) => {
    if (!names.has(name) || bytes.length > 2048) {
      reject(new Error('control-frame-refused'));
      return;
    }
    const key = Buffer.from(name);
    const frame = Buffer.alloc(8 + key.length + bytes.length);
    frame.writeInt32LE(key.length, 0);
    key.copy(frame, 4);
    frame.writeInt32LE(bytes.length, 4 + key.length);
    bytes.copy(frame, 8 + key.length);
    const socket = connect(`\\\\.\\pipe\\${pipeName}`);
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error); else resolve();
    };
    socket.setTimeout(5000, () => finish(new Error('native-control-timeout')));
    socket.on('error', () => finish(new Error('native-control-unavailable')));
    socket.on('end', () => finish(new Error('native-control-no-receipt')));
    socket.on('connect', () => socket.write(frame));
    socket.on('data', data => finish(data.length === 1 && data[0] === 1 ? null : new Error('native-control-refused')));
  });
}

// Called by the existing owned host; this module never opens a listener or writes files.
export function controlRoute({pipeName, token, origins, runId}) {
  if (!/^[a-f0-9]{64}$/.test(token) || !Array.isArray(origins) || origins.length > 4 ||
      runId !== '0af24d4f-aa30-4657-bfc1-134a9784efbf') throw new Error('control-configuration');
  const secret = Buffer.from(token);
  let active = 0; let queue = Promise.resolve();
  return async (request, response) => {
    if (!request.url?.startsWith('/broker-control/')) return false;
    const port = request.socket.localPort;
    const origin = request.headers.origin;
    const allowed = origin === `http://127.0.0.1:${port}` || origins.includes(origin);
    const end = status => { response.writeHead(status); response.end(); };
    response.setHeader('Cache-Control', 'no-store');
    if (request.socket.remoteAddress !== '127.0.0.1' || request.headers.host !== `127.0.0.1:${port}` || !allowed) {
      end(403); return true;
    }
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'POST');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Workdesk-Control, X-Workdesk-Run');
      end(204); return true;
    }
    const supplied = Buffer.from(request.headers['x-workdesk-control'] ?? '');
    const name = request.url.slice('/broker-control/'.length);
    if (request.method !== 'POST' || request.headers['content-type'] !== 'application/json' ||
        request.headers['x-workdesk-run'] !== runId || supplied.length !== secret.length ||
        !timingSafeEqual(supplied, secret) || !names.has(name)) { end(403); return true; }
    if (active >= 4) { end(429); return true; }
    active++;
    const timer = setTimeout(() => request.destroy(), 5000);
    try {
      const chunks = []; let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > 2048) { end(413); return true; }
        chunks.push(chunk);
      }
      const task = queue.then(() => sendControl(pipeName, name, Buffer.concat(chunks, length)));
      queue = task.catch(() => {});
      await task;
      end(204);
    } catch { if (!response.headersSent && !response.destroyed) end(409); }
    finally { clearTimeout(timer); active--; }
    return true;
  };
}
