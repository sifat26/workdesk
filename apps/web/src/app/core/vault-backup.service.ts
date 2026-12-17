import { inject, Injectable } from '@angular/core';
import { API_CLIENT } from './api-client';
import { AuthService } from './auth.service';
import { LOCAL_STORE, type LocalStore } from './local-store.service';
import { SyncEngineService } from './sync-engine.service';

export const BACKUP_VERSION = 1 as const;

const ALLOWED_ITEM_TYPES = ['note', 'link', 'task', 'secret'] as const;
export type BackupItemType = (typeof ALLOWED_ITEM_TYPES)[number];

export interface VaultBackupItem {
  readonly id: string;
  readonly itemType: BackupItemType;
  readonly revision: number;
  readonly envelopeJson: string;
  readonly deletedAt: string | null;
  readonly updatedAt: string;
}

export interface VaultBackupFile {
  readonly version: 1;
  readonly exportedAt: string;
  readonly vaultKdfSalt: string;
  readonly vaultKdfParamsJson: string;
  readonly encryptedVaultKeyJson: string;
  readonly items: readonly VaultBackupItem[];
}

export interface VaultBackupExport {
  readonly backup: VaultBackupFile;
  readonly json: string;
}

export interface VaultBackupImportResult {
  readonly imported: number;
  readonly skipped: number;
  readonly total: number;
}

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupValidationError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBackupItemType(value: unknown): value is BackupItemType {
  return typeof value === 'string' && (ALLOWED_ITEM_TYPES as readonly string[]).includes(value);
}

function isJsonObjectString(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length === 0) return false;
  try {
    const parsed: unknown = JSON.parse(value);
    return isRecord(parsed);
  } catch {
    return false;
  }
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

function validateEnvelopeJson(value: unknown, index: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BackupValidationError(`Backup item ${index} has no envelopeJson.`);
  }
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isRecord(parsed)) {
      throw new BackupValidationError(`Backup item ${index} envelopeJson is not an object.`);
    }
  } catch (error) {
    if (error instanceof BackupValidationError) throw error;
    throw new BackupValidationError(`Backup item ${index} envelopeJson is malformed JSON.`);
  }
  return value;
}

function validateBackupItem(value: unknown, index: number): VaultBackupItem {
  if (!isRecord(value)) throw new BackupValidationError(`Backup item ${index} is invalid.`);
  const id = value['id'];
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new BackupValidationError(`Backup item ${index} has an invalid id.`);
  }
  const itemType = value['itemType'];
  if (!isBackupItemType(itemType)) {
    throw new BackupValidationError(`Backup item ${index} has an unsupported itemType.`);
  }
  const revision = value['revision'];
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new BackupValidationError(`Backup item ${index} has an invalid revision.`);
  }
  const envelopeJson = validateEnvelopeJson(value['envelopeJson'], index);
  const deletedAtValue = value['deletedAt'];
  let deletedAt: string | null = null;
  if (deletedAtValue !== null && deletedAtValue !== undefined) {
    if (!isDateString(deletedAtValue)) {
      throw new BackupValidationError(`Backup item ${index} has an invalid deletedAt.`);
    }
    deletedAt = deletedAtValue;
  }
  if (!isDateString(value['updatedAt'])) {
    throw new BackupValidationError(`Backup item ${index} has an invalid updatedAt.`);
  }
  return {
    id,
    itemType,
    revision,
    envelopeJson,
    deletedAt,
    updatedAt: value['updatedAt'] as string,
  };
}

export function validateBackupFile(input: unknown): VaultBackupFile {
  if (!isRecord(input)) throw new BackupValidationError('Backup file must be a JSON object.');
  if (input['version'] !== BACKUP_VERSION) {
    throw new BackupValidationError('Unsupported backup version.');
  }
  if (!isDateString(input['exportedAt'])) {
    throw new BackupValidationError('Backup exportedAt timestamp is invalid.');
  }
  const vaultKdfSalt = input['vaultKdfSalt'];
  if (typeof vaultKdfSalt !== 'string' || vaultKdfSalt.trim().length === 0) {
    throw new BackupValidationError('Backup file is missing vaultKdfSalt.');
  }
  const vaultKdfParamsJson = input['vaultKdfParamsJson'];
  if (!isJsonObjectString(vaultKdfParamsJson)) {
    throw new BackupValidationError('Backup vaultKdfParamsJson is invalid.');
  }
  const encryptedVaultKeyJson = input['encryptedVaultKeyJson'];
  if (!isJsonObjectString(encryptedVaultKeyJson)) {
    throw new BackupValidationError('Backup encryptedVaultKeyJson is invalid.');
  }
  const rawItems = input['items'];
  if (!Array.isArray(rawItems)) throw new BackupValidationError('Backup items must be an array.');
  const items = rawItems.map((item, index) => validateBackupItem(item, index));
  return {
    version: BACKUP_VERSION,
    exportedAt: input['exportedAt'],
    vaultKdfSalt,
    vaultKdfParamsJson,
    encryptedVaultKeyJson,
    items,
  };
}

export function parseBackupJson(text: string): VaultBackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new BackupValidationError('Backup file is not valid JSON.');
  }
  return validateBackupFile(parsed);
}

@Injectable({ providedIn: 'root' })
export class VaultBackupService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(API_CLIENT);
  private readonly syncEngine = inject(SyncEngineService);
  private readonly store: LocalStore = inject(LOCAL_STORE);

  async exportBackup(): Promise<VaultBackupExport> {
    const user = this.auth.user();
    if (user === null) throw new Error('Sign in to export an encrypted backup.');
    const bootstrap = await this.auth.withAuth((token) => this.api.getVaultBootstrap(token));
    if (
      !bootstrap.configured ||
      bootstrap.vaultKdfSalt === null ||
      bootstrap.vaultKdfParamsJson === null ||
      bootstrap.encryptedVaultKeyJson === null
    ) {
      throw new Error('Vault bootstrap is not configured for this account.');
    }
    const rows = await this.store.listItems(user.id);
    const items: VaultBackupItem[] = [];
    for (const row of rows) {
      if (!isBackupItemType(row.itemType)) continue;
      items.push({
        id: row.id,
        itemType: row.itemType,
        revision: row.revision,
        envelopeJson: row.envelopeJson,
        deletedAt: row.deletedAt,
        updatedAt: row.updatedAt,
      });
    }
    const backup: VaultBackupFile = {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      vaultKdfSalt: bootstrap.vaultKdfSalt,
      vaultKdfParamsJson: bootstrap.vaultKdfParamsJson,
      encryptedVaultKeyJson: bootstrap.encryptedVaultKeyJson,
      items,
    };
    return { backup, json: JSON.stringify(backup, null, 2) };
  }

  async importBackupText(text: string): Promise<VaultBackupImportResult> {
    return this.importBackup(parseBackupJson(text));
  }

  async importBackup(backup: VaultBackupFile): Promise<VaultBackupImportResult> {
    const validated = validateBackupFile(backup);
    const user = this.auth.user();
    if (user === null) throw new Error('Sign in to import an encrypted backup.');
    let imported = 0;
    let skipped = 0;
    for (const item of validated.items) {
      const existing = await this.store.getItem(user.id, item.id);
      if (existing !== null) {
        const shouldSkip = existing.dirty || existing.revision >= item.revision;
        if (shouldSkip) {
          skipped += 1;
          continue;
        }
      }
      await this.syncEngine.queueMutation({
        id: item.id,
        itemType: item.itemType,
        envelopeJson: item.envelopeJson,
        deleted: item.deletedAt !== null,
      });
      imported += 1;
    }
    if (imported > 0) await this.syncEngine.loadLocalState();
    return { imported, skipped, total: validated.items.length };
  }
}
