import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { win32, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const run = '0af24d4f-aa30-4657-bfc1-134a9784efbf';
export const endpoint = 'http://127.0.0.1:14795/';
export const controllerCsp = "default-src 'none'; script-src 'self'; object-src 'none'; worker-src 'self'; connect-src http://127.0.0.1:14795/broker-control/ http://127.0.0.1:14795/broker-bootstrap/; style-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'";
const equalPath = (a, b) => typeof a === 'string' && typeof b === 'string' &&
  win32.isAbsolute(a) && win32.isAbsolute(b) && win32.normalize(a).toLowerCase() === win32.normalize(b).toLowerCase();

// Pure verification shared by the real host and synthetic controls. Never infer
// Chrome identity from a path hash or from a controller's own claim.
export function verifyIdentity(origin, variant, documents, fixtures, verifyFiles) {
  if (!/^chrome-extension:\/\/[a-p]{32}$/.test(origin) || !['normal','no-rng','no-wasm'].includes(variant))
    throw new Error('identity-origin-or-variant');
  const id = origin.slice('chrome-extension://'.length);
  const expected = fixtures[variant];
  if (!expected || !Array.isArray(documents) || !documents.length) throw new Error('identity-metadata-unavailable');
  const matches = [];
  for (const document of documents) {
    const settings = document?.extensions?.settings;
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) continue;
    for (const [key, entry] of Object.entries(settings)) {
      if (key !== id && !equalPath(entry?.path, expected.path)) continue;
      if (key !== id || !equalPath(entry?.path, expected.path) || entry.state !== 1 || entry.location !== 4 ||
          (entry.disable_reasons && (!Array.isArray(entry.disable_reasons) || entry.disable_reasons.length)))
        throw new Error('identity-disabled-duplicate-or-wrong-path');
      // Some Chrome versions omit the cached manifest. If present it must agree.
      if (entry.manifest && !manifestAgrees(expected.manifest, entry.manifest))
        throw new Error('identity-manifest-mismatch');
      matches.push(key);
    }
  }
  if (!matches.length) throw new Error('identity-not-recorded-by-chrome');
  verifyFiles(expected);
  return {runId:run, extensionId:id, variant, path:expected.path, source:'owned-profile-extension-settings'};
}
function manifestAgrees(expected, actual) {
  if (expected === null || typeof expected !== 'object') return expected === actual;
  if (!actual || typeof actual !== 'object') return false;
  return Object.entries(expected).every(([key,value]) => manifestAgrees(value,actual[key]));
}

export function noLinks(path) {
  for (let current = path;; current = dirname(current)) {
    if (lstatSync(current).isSymbolicLink()) throw new Error('identity-reparse');
    if (dirname(current) === current) break;
  }
}
export function readBoundedJson(path) {
  noLinks(path);
  if (lstatSync(path).size > 4 * 1024 * 1024) throw new Error('identity-metadata-size');
  return JSON.parse(readFileSync(path, 'utf8'));
}
export function ownedIdentityReader(profile, fixtures) {
  return (origin, variant) => {
    noLinks(profile);
    const documents = [];
    for (const name of ['Preferences','Secure Preferences']) {
      try { documents.push(readBoundedJson(join(profile,'Default',name))); }
      catch (error) { if (error.code !== 'ENOENT') throw new Error('identity-profile-unreadable'); }
    }
    return verifyIdentity(origin, variant, documents, fixtures, expected => {
      noLinks(expected.path);
      if (!equalPath(realpathSync.native(expected.path), expected.path)) throw new Error('identity-realpath');
      for (const file of expected.files) {
        const path = join(expected.path,file.name);
        noLinks(path);
        const bytes = readFileSync(path);
        if (bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256)
          throw new Error('identity-fixture-changed');
      }
    });
  };
}

export function bootstrapRoute({token, origins, identity, record}) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('bootstrap-capability');
  let count = 0;
  const used = new Set();
  return (request, response) => {
    const path = request.url;
    if (!path?.startsWith('/broker-bootstrap/')) return false;
    response.setHeader('Cache-Control','no-store');
    response.setHeader('X-Content-Type-Options','nosniff');
    const end = status => {response.writeHead(status); response.end(); return true;};
    const origin = request.headers.origin;
    const variant = path.slice('/broker-bootstrap/'.length);
    if (++count > 16 || request.socket.localPort !== 14795 || request.socket.remoteAddress !== '127.0.0.1' ||
        request.headers.host !== '127.0.0.1:14795' || request.method !== 'POST' ||
        request.headers['content-length'] !== '0' || request.headers['transfer-encoding']) return end(403);
    try {
      let verified;
      if (variant === 'ordinary' && origin === endpoint.slice(0,-1)) verified = {variant,runId:run};
      else verified = identity(origin,variant);
      if (used.has(origin)) return end(409);
      used.add(origin);
      if (variant !== 'ordinary') origins.push(origin);
      record(verified); // Public fields only; token is never given to the recorder.
      response.setHeader('Access-Control-Allow-Origin',origin);
      response.setHeader('Vary','Origin');
      response.setHeader('Content-Type','application/json');
      response.writeHead(200);
      response.end(JSON.stringify({endpoint,token,runId:run,extensionId:verified.extensionId ?? null}));
      return true;
    } catch { return end(403); }
  };
}
