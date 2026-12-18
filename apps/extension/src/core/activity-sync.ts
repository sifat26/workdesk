import type { SyncMutationInput } from '@workdesk/api-client';
import { encryptEnvelope, zeroBytes } from '@workdesk/crypto';

export interface ActivitySummaryForSync {
  readonly kind: 'activity_daily';
  readonly version: 1;
  readonly date: string;
  readonly sourceId: string;
  readonly domains: readonly {
    readonly domain: string;
    readonly milliseconds: number;
    readonly category: string;
  }[];
}

export async function encryptActivitySummary(
  summary: ActivitySummaryForSync,
  masterKey: Uint8Array,
  userId: string,
): Promise<SyncMutationInput> {
  const id = crypto.randomUUID();
  const plaintext = new TextEncoder().encode(
    JSON.stringify({ ...summary, updatedAt: new Date().toISOString() }),
  );
  try {
    const envelope = await encryptEnvelope(plaintext, masterKey, 'vault-record', {
      vaultId: userId,
      objectId: id,
      keyId: 'vault-record-key',
      epoch: 1,
    });
    return {
      id,
      itemType: 'secret',
      expectedRevision: 0,
      envelopeJson: JSON.stringify(envelope),
      deleted: false,
    };
  } finally {
    zeroBytes(plaintext);
  }
}
