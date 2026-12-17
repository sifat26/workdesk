import type { SyncItem, WorkDeskApiClient } from '@workdesk/api-client';
import { decryptEnvelope, zeroBytes, type EncryptedEnvelope } from '@workdesk/crypto';

export interface AutofillRecord {
  id: string;
  kind: 'login' | 'autofill_profile';
  title: string;
  url: string;
  values: Record<string, string>;
}

export function clearAutofillRecords(records: AutofillRecord[]): void {
  for (const record of records) {
    record.title = '';
    record.url = '';
    for (const key of Object.keys(record.values)) record.values[key] = '';
  }
  records.length = 0;
}

export async function decryptAutofillRecord(
  item: SyncItem,
  masterKey: Uint8Array,
  userId: string,
): Promise<AutofillRecord | null> {
  if (item.itemType !== 'secret' || item.deletedAt !== null) return null;
  let plaintext: Uint8Array | null = null;
  try {
    const envelope = JSON.parse(item.envelopeJson) as EncryptedEnvelope;
    plaintext = await decryptEnvelope(envelope, masterKey, 'vault-record', {
      vaultId: userId,
      objectId: item.id,
      keyId: 'vault-record-key',
      epoch: 1,
    });
    const raw: unknown = JSON.parse(new TextDecoder().decode(plaintext));
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
    const payload = raw as Record<string, unknown>;
    const kind = payload['kind'];
    if (kind !== 'login' && kind !== 'autofill_profile') return null;
    const text = (key: string): string => (typeof payload[key] === 'string' ? payload[key] : '');
    const values: Record<string, string> = {};
    const fields =
      kind === 'login'
        ? ['username', 'password']
        : [
            'fullName',
            'firstName',
            'lastName',
            'email',
            'phone',
            'addressLine',
            'city',
            'postalCode',
            'country',
            'company',
            'jobTitle',
            'website',
          ];
    for (const field of fields) values[field] = text(field);
    if (kind === 'login') values['email'] = values['username'] ?? '';
    else {
      const parts = text('fullName').trim().split(/\s+/u);
      values['firstName'] ||= parts[0] ?? '';
      values['lastName'] ||= parts.slice(1).join(' ');
    }
    return {
      id: item.id,
      kind,
      title: text(kind === 'login' ? 'title' : 'label') || 'Untitled',
      url: text('url'),
      values,
    };
  } finally {
    if (plaintext !== null) zeroBytes(plaintext);
  }
}

/** No storage adapter: decrypted records never leave the popup's caller-owned memory. */
export async function loadAutofillRecords(
  api: Pick<WorkDeskApiClient, 'getSyncChanges'>,
  token: string,
  masterKey: Uint8Array,
  userId: string,
  isCurrent: () => boolean,
  records: AutofillRecord[],
): Promise<AutofillRecord[]> {
  let cursor = 0;
  const assertCurrent = (): void => {
    if (!isCurrent()) throw new Error('Vault locked or popup session changed.');
  };
  try {
    for (let page = 0; page < 100; page += 1) {
      assertCurrent();
      const response = await api.getSyncChanges(token, { since: cursor, limit: 200 });
      assertCurrent();
      for (const item of response.items) {
        assertCurrent();
        let record: AutofillRecord | null = null;
        try {
          record = await decryptAutofillRecord(item, masterKey, userId);
        } catch {
          /* Unreadable records are never suggested or rendered. */
        }
        if (!isCurrent()) {
          if (record !== null) clearAutofillRecords([record]);
          assertCurrent();
        }
        const previousIndex = records.findIndex((entry) => entry.id === item.id);
        if (previousIndex >= 0) clearAutofillRecords(records.splice(previousIndex, 1));
        if (record !== null) records.push(record);
      }
      if (!response.hasMore) return records;
      if (!Number.isSafeInteger(response.nextCursor) || response.nextCursor <= cursor)
        throw new Error('Invalid vault sync cursor.');
      cursor = response.nextCursor;
    }
    throw new Error('Too many vault records. Narrow your vault before using popup autofill.');
  } catch (error) {
    clearAutofillRecords(records);
    throw error;
  }
}
