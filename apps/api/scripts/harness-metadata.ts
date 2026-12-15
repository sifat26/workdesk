import assert from 'node:assert/strict';
import type { kinds } from './harness-diagnostics.js';

export const digest = 'sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35';
export const childDigest =
  'sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763';
export const image = `postgres:18.7-bookworm@${digest}`;
export const ownerLabel = 'io.workdesk.test-run';

export function record(input: unknown): Record<string, unknown> {
  assert.ok(
    typeof input === 'object' && input !== null && !Array.isArray(input),
    'Expected structured metadata',
  );
  return input as Record<string, unknown>;
}
export function json(input: string): unknown {
  return JSON.parse(input);
}
export function text(input: unknown): string {
  assert.equal(typeof input, 'string', 'Expected metadata string');
  return String(input);
}

export function validateOwned(
  kind: (typeof kinds)[number],
  lines: string[],
  run: string,
  project: string,
  name: string,
  configDigest: string,
): Record<string, unknown> | undefined {
  assert.equal(
    text(json(lines[0] ?? '')).replace(/^\//, ''),
    name,
    `${kind} name collision; removal refused`,
  );
  const labels = record(json(lines[1] ?? ''));
  assert.equal(labels[ownerLabel], run, `${kind} ownership mismatch; removal refused`);
  assert.equal(
    labels['com.docker.compose.project'],
    project,
    `${kind} project mismatch; removal refused`,
  );
  if (kind !== 'container') return undefined;
  assert.ok(
    [configDigest, childDigest, digest].includes(text(json(lines[5] ?? ''))),
    'Container image mismatch; removal refused',
  );
  assert.equal(json(lines[6] ?? ''), image, 'Container image reference mismatch; removal refused');
  const mounts = json(lines[2] ?? '');
  assert.ok(
    Array.isArray(mounts) && mounts.length === 1,
    'Unexpected container storage; removal refused',
  );
  const mount = record(mounts[0]);
  assert.equal(mount.Type, 'volume');
  assert.equal(mount.Name, `${project}_data`);
  assert.equal(mount.Destination, '/var/lib/postgresql');
  const networks = record(json(lines[3] ?? ''));
  assert.deepEqual(
    Object.keys(networks),
    [`${project}_default`],
    'Unexpected external network; removal refused',
  );
  const ports = json(lines[4] ?? 'null');
  return ports === null ? {} : record(ports);
}
