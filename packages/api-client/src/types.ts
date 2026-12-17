import type { components } from './schema.js';

export type { components, operations, paths } from './schema.js';
export type ApiSchema = components;

type Schemas = components['schemas'];

export type AuthResponse = Schemas['AuthResponse'];
export type MeResponse = Schemas['MeResponse'];
export type DeviceResponse = Schemas['DeviceResponse'];
export type VaultBootstrapResponse = Schemas['VaultBootstrapResponse'];

export interface RegisterInput {
  readonly email: string;
  readonly password: string;
  readonly deviceName: string;
}

export interface LoginInput {
  readonly email: string;
  readonly password: string;
  readonly deviceId?: string;
  readonly deviceName?: string;
}

export interface EnrollDeviceInput {
  readonly name: string;
}

export interface VaultBootstrapInput {
  readonly vaultKdfSalt: string;
  readonly vaultKdfParamsJson: string;
  readonly encryptedVaultKeyJson: string;
}

export interface SyncMutationInput {
  readonly id: string;
  readonly itemType: string;
  readonly expectedRevision: number;
  readonly envelopeJson: string;
  readonly deleted: boolean;
}

export interface SyncChangesParams {
  readonly since?: number;
  readonly limit?: number;
}

export interface SyncItem {
  readonly id: string;
  readonly itemType: string;
  readonly revision: number;
  readonly syncSeq: number;
  readonly envelopeJson: string;
  readonly deletedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SyncPullResponse {
  readonly items: readonly SyncItem[];
  readonly nextCursor: number;
  readonly hasMore: boolean;
}

export interface SyncAppliedItem {
  readonly id: string;
  readonly itemType: string;
  readonly revision: number;
  readonly syncSeq: number;
  readonly envelopeJson: string;
  readonly deletedAt: string | null;
  readonly updatedAt: string;
}

export interface SyncConflict {
  readonly id: string;
  readonly revision: number;
  readonly envelopeJson: string | null;
  readonly deletedAt: string | null;
}

export interface SyncPushResponse {
  readonly applied: readonly SyncAppliedItem[];
  readonly conflicts: readonly SyncConflict[];
  readonly serverCursor: number;
}

export interface ApiErrorBody {
  readonly code: string;
  readonly message?: string | null;
}
