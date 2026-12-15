import { Buffer } from 'node:buffer';

const slots = new Map([
  ['host-budget-v3-listener.json', 1024],
  ['host-budget-v3-closed.json', 65536],
]);
const sent = new Set();

export function publishHostEvidence(name, value, send = (text) => process.stdout.write(text)) {
  if (!slots.has(name) || sent.has(name)) throw new Error('host-evidence-slot-refused');
  const text = JSON.stringify(value);
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes > slots.get(name)) throw new Error('host-evidence-size');
  sent.add(name);
  // The host never writes evidence files. Native code parses this bounded frame
  // and commits its decoded bytes through the one session broker.
  send(JSON.stringify({ evidenceVersion: 3, name, text }) + '\n');
}
