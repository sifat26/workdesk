import assert from 'node:assert/strict';
import test from 'node:test';
import { decryptEnvelope, generateKey, zeroBytes, type EncryptedEnvelope } from '@workdesk/crypto';
import { encryptActivitySummary } from '../src/core/activity-sync.js';

test('daily summary is an opaque secret with authenticated existing vault-record context', async () => {
  const masterKey = await generateKey();
  const summary = {
    kind: 'activity_daily' as const,
    version: 1 as const,
    date: '2026-12-18',
    sourceId: crypto.randomUUID(),
    domains: [{ domain: 'example.test', milliseconds: 60000, category: 'Research' }],
  };
  let plaintext: Uint8Array | undefined;
  try {
    const mutation = await encryptActivitySummary(summary, masterKey, 'synthetic-user');
    assert.equal(mutation.itemType, 'secret');
    assert.equal(mutation.expectedRevision, 0);
    assert.equal(mutation.deleted, false);
    assert.equal(mutation.envelopeJson.includes('example.test'), false);
    assert.equal(mutation.envelopeJson.includes('activity_daily'), false);
    const envelope = JSON.parse(mutation.envelopeJson) as EncryptedEnvelope;
    plaintext = await decryptEnvelope(envelope, masterKey, 'vault-record', {
      vaultId: 'synthetic-user',
      objectId: mutation.id,
      keyId: 'vault-record-key',
      epoch: 1,
    });
    const decoded = JSON.parse(new TextDecoder().decode(plaintext)) as Record<string, unknown>;
    assert.deepEqual(decoded['domains'], summary.domains);
    assert.equal(decoded['kind'], 'activity_daily');
    assert.equal(decoded['sourceId'], summary.sourceId);
    await assert.rejects(
      decryptEnvelope(envelope, masterKey, 'vault-record', {
        vaultId: 'different-user',
        objectId: mutation.id,
        keyId: 'vault-record-key',
        epoch: 1,
      }),
    );
  } finally {
    if (plaintext) zeroBytes(plaintext);
    zeroBytes(masterKey);
  }
});
