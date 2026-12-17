import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SyncItem } from '@workdesk/api-client';
import { encryptEnvelope, generateKey, zeroBytes } from '@workdesk/crypto';
import {
  clearAutofillRecords,
  decryptAutofillRecord,
  loadAutofillRecords,
  type AutofillRecord,
} from '../src/core/autofill-vault.js';

async function fixture(kind: string, key: Uint8Array, id = 'item-1'): Promise<SyncItem> {
  const bytes = new TextEncoder().encode(
    JSON.stringify({
      kind,
      label: 'Synthetic profile',
      title: 'Synthetic login',
      username: 'synthetic@example.test',
      password: 'synthetic-password',
      url: 'https://example.test',
      fullName: 'Synthetic Test Person',
      addressLine: '100 Test Street',
      email: 'profile@example.test',
    }),
  );
  try {
    const envelope = await encryptEnvelope(bytes, key, 'vault-record', {
      vaultId: 'user-1',
      objectId: id,
      keyId: 'vault-record-key',
      epoch: 1,
    });
    return {
      id,
      itemType: 'secret',
      revision: 1,
      syncSeq: 1,
      envelopeJson: JSON.stringify(envelope),
      deletedAt: null,
      createdAt: '',
      updatedAt: '',
    };
  } finally {
    zeroBytes(bytes);
  }
}

test('decrypts compatible login and profile records, ignores unrelated/deleted secrets, and clears records', async () => {
  const key = await generateKey();
  try {
    const login = await decryptAutofillRecord(await fixture('login', key), key, 'user-1');
    assert.equal(login?.values['password'], 'synthetic-password');
    const profile = await decryptAutofillRecord(
      await fixture('autofill_profile', key),
      key,
      'user-1',
    );
    assert.equal(profile?.values['firstName'], 'Synthetic');
    assert.equal(profile?.values['lastName'], 'Test Person');
    assert.equal(profile?.values['password'], undefined);
    assert.equal(await decryptAutofillRecord(await fixture('api_key', key), key, 'user-1'), null);
    const item = await fixture('login', key);
    assert.equal(
      await decryptAutofillRecord({ ...item, deletedAt: '2026-12-18' }, key, 'user-1'),
      null,
    );
    await assert.rejects(decryptAutofillRecord(item, key, 'another-account'));
    assert.ok(login && profile);
    const records = [login, profile];
    clearAutofillRecords(records);
    assert.equal(records.length, 0);
    assert.equal(login.values['password'], '');
    assert.equal(profile.values['email'], '');
  } finally {
    zeroBytes(key);
  }
});

test('loads all sync pages, honors updates/deletions and skips untrusted corrupt envelopes', async () => {
  const key = await generateKey();
  try {
    const login = await fixture('login', key);
    const profile = await fixture('autofill_profile', key, 'profile-1');
    const cursors: number[] = [];
    const api = {
      getSyncChanges: async (_token: string, params: { since?: number }) => {
        cursors.push(params.since ?? 0);
        return params.since === 0
          ? { items: [login, { ...login, id: 'tampered' }], nextCursor: 5, hasMore: true }
          : {
              items: [{ ...login, deletedAt: '2026-12-18' }, profile],
              nextCursor: 7,
              hasMore: false,
            };
      },
    };
    const records = await loadAutofillRecords(api, 'token', key, 'user-1', () => true, []);
    assert.deepEqual(cursors, [0, 5]);
    assert.equal(records.length, 1);
    assert.equal(records[0]?.kind, 'autofill_profile');
    clearAutofillRecords(records);
  } finally {
    zeroBytes(key);
  }
});

test('pending sync cannot restore decrypted entries after lock, and failed pagination clears loaded data', async () => {
  const key = await generateKey();
  try {
    const login = await fixture('login', key);
    let active = true;
    const records: AutofillRecord[] = [];
    const pending = {
      getSyncChanges: async () => {
        active = false;
        return { items: [login], nextCursor: 1, hasMore: false };
      },
    };
    await assert.rejects(
      loadAutofillRecords(pending, 'token', key, 'user-1', () => active, records),
    );
    assert.equal(records.length, 0);
    const broken = {
      getSyncChanges: async () => ({ items: [login], nextCursor: 0, hasMore: true }),
    };
    await assert.rejects(
      loadAutofillRecords(broken, 'token', key, 'user-1', () => true, records),
      /cursor/u,
    );
    assert.equal(records.length, 0);
  } finally {
    zeroBytes(key);
  }
});
