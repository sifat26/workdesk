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

export interface MailStatusResponse {
  readonly serverSmtpConfigured: boolean;
  readonly userAllowedForServerSmtp: boolean;
  readonly allowCustomSmtp: boolean;
  readonly maxHtmlBytes: number;
  readonly maxRequestsPerMinute: number;
}

export interface CustomSmtpInput {
  readonly host: string;
  readonly port: number;
  readonly useSsl: boolean;
  readonly useStartTls: boolean;
  readonly username: string;
  readonly password: string;
  readonly fromAddress: string;
  readonly fromName: string;
}

export interface SendMailInput {
  readonly to: readonly string[];
  readonly cc?: readonly string[];
  readonly bcc?: readonly string[];
  readonly subject: string;
  readonly html: string;
  readonly text?: string;
  readonly replyTo?: string;
  readonly customSmtp?: CustomSmtpInput;
}

export interface SendMailResponse {
  readonly sent: boolean;
}

export interface CreateShareInput {
  readonly ciphertext: string;
  readonly iv: string;
  readonly hasPasscode: boolean;
  readonly expiresInHours?: number;
  readonly algorithm?: string;
  readonly label?: string;
}

export interface UpdateShareInput {
  readonly ciphertext?: string;
  readonly iv?: string;
  readonly hasPasscode?: boolean;
  readonly expiresInHours?: number;
  readonly clearExpiry?: boolean;
  readonly expiresAt?: string;
  readonly algorithm?: string;
  readonly label?: string;
}

export interface ShareMetadata {
  readonly slug: string;
  readonly hasPasscode: boolean;
  readonly expiresAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PublicShare {
  readonly slug: string;
  readonly ciphertext: string;
  readonly iv: string;
  readonly algorithm: string;
  readonly hasPasscode: boolean;
  readonly expiresAt: string | null;
  readonly updatedAt: string;
}
