import { computed, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import {
  countReusedPasswords,
  estimatePasswordStrength,
  findReusedPasswordIds,
  type PasswordCandidate,
} from './password-utils';
import { isMailRecordKind } from './mail-vault.service';
import { SyncEngineService } from './sync-engine.service';
import { InvalidUrlError, normalizeTags, validateHttpUrl } from './vault-items.service';
import { VaultSessionService } from './vault-session.service';

export const SECRET_KINDS = [
  'login',
  'api_key',
  'database',
  'ssh_key',
  'wifi',
  'recovery_codes',
  'note',
] as const;

export type SecretKind = (typeof SECRET_KINDS)[number];

export interface CustomField {
  readonly label: string;
  readonly value: string;
  readonly sensitive: boolean;
}

export interface PasswordHistoryEntry {
  readonly value: string;
  readonly changedAt: string;
}

interface SecretBase {
  readonly kind: SecretKind;
  readonly title: string;
  readonly notes: string;
  readonly tags: string[];
  readonly customFields: CustomField[];
  readonly favorite: boolean;
  readonly passwordHistory: PasswordHistoryEntry[];
  readonly updatedAt: string;
}

export interface LoginSecret extends SecretBase {
  readonly kind: 'login';
  readonly url: string;
  readonly username: string;
  readonly password: string;
}

export interface ApiKeySecret extends SecretBase {
  readonly kind: 'api_key';
  readonly provider: string;
  readonly key: string;
  readonly secret: string;
}

export interface DatabaseSecret extends SecretBase {
  readonly kind: 'database';
  readonly engine: string;
  readonly host: string;
  readonly port: string;
  readonly database: string;
  readonly username: string;
  readonly password: string;
  readonly connectionString: string;
}

export interface SshKeySecret extends SecretBase {
  readonly kind: 'ssh_key';
  readonly host: string;
  readonly username: string;
  readonly publicKey: string;
  readonly privateKey: string;
  readonly passphrase: string;
}

export interface WifiSecret extends SecretBase {
  readonly kind: 'wifi';
  readonly ssid: string;
  readonly password: string;
  readonly security: string;
}

export interface RecoveryCodesSecret extends SecretBase {
  readonly kind: 'recovery_codes';
  readonly service: string;
  readonly codes: string[];
}

export interface NoteSecret extends SecretBase {
  readonly kind: 'note';
  readonly content: string;
}

export type SecretPayload =
  | LoginSecret
  | ApiKeySecret
  | DatabaseSecret
  | SshKeySecret
  | WifiSecret
  | RecoveryCodesSecret
  | NoteSecret;

export interface VaultSecret {
  readonly id: string;
  readonly revision: number;
  readonly updatedAt: string;
  readonly envelopeJson: string;
  readonly payload: SecretPayload;
}

export interface UnreadableSecret {
  readonly id: string;
  readonly updatedAt: string;
  readonly reason: string;
  readonly envelopeJson: string;
}

export interface SecretSecurityHealth {
  readonly total: number;
  readonly weak: number;
  readonly reused: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return fallback;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function isSecretKind(value: unknown): value is SecretKind {
  return typeof value === 'string' && (SECRET_KINDS as readonly string[]).includes(value);
}

function normalizeCustomFields(value: unknown): CustomField[] {
  if (!Array.isArray(value)) return [];
  const fields: CustomField[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const label = stringValue(entry['label']).trim();
    const fieldValue = stringValue(entry['value']);
    if (label.length === 0 && fieldValue.length === 0) continue;
    fields.push({ label, value: fieldValue, sensitive: booleanValue(entry['sensitive']) });
  }
  return fields;
}

function normalizePasswordHistory(value: unknown): PasswordHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const history: PasswordHistoryEntry[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const passwordValue = stringValue(entry['value']);
    if (passwordValue.length === 0) continue;
    history.push({
      value: passwordValue,
      changedAt: stringValue(entry['changedAt']),
    });
    if (history.length >= 5) break;
  }
  return history;
}

function normalizeSecretUrl(value: unknown): string {
  const url = stringValue(value).trim();
  if (url.length === 0) return '';
  const parsed = validateHttpUrl(url);
  if (parsed === null) throw new InvalidUrlError();
  return parsed.toString();
}

function baseFromRecord(raw: Record<string, unknown>, fallbackUpdatedAt: string) {
  const title = stringValue(raw['title']).trim();
  return {
    title: title.length === 0 ? 'Untitled secret' : title,
    notes: stringValue(raw['notes']),
    tags: normalizeTags(stringArray(raw['tags'])),
    customFields: normalizeCustomFields(raw['customFields']),
    favorite: booleanValue(raw['favorite']),
    passwordHistory: normalizePasswordHistory(raw['passwordHistory']),
    updatedAt: stringValue(raw['updatedAt'], fallbackUpdatedAt),
  };
}

export function normalizeSecretPayload(input: unknown, fallbackUpdatedAt: string): SecretPayload {
  if (!isRecord(input)) throw new Error('Invalid secret payload.');
  const raw = input;
  const rawKind = raw['kind'];
  const legacyBody = raw['body'];
  const kind: SecretKind = isSecretKind(rawKind)
    ? rawKind
    : typeof raw['title'] === 'string' &&
        (typeof legacyBody === 'string' || typeof raw['content'] === 'string')
      ? 'note'
      : (() => {
          throw new Error('Invalid secret payload.');
        })();
  const base = baseFromRecord(raw, fallbackUpdatedAt);
  if (kind === 'note') {
    const content =
      typeof raw['content'] === 'string'
        ? raw['content']
        : typeof legacyBody === 'string'
          ? legacyBody
          : '';
    return { ...base, kind: 'note', content };
  }
  if (kind === 'login') {
    return {
      ...base,
      kind: 'login',
      url: normalizeSecretUrl(raw['url']),
      username: stringValue(raw['username']),
      password: stringValue(raw['password']),
    };
  }
  if (kind === 'api_key') {
    return {
      ...base,
      kind: 'api_key',
      provider: stringValue(raw['provider']),
      key: stringValue(raw['key']),
      secret: stringValue(raw['secret']),
    };
  }
  if (kind === 'database') {
    return {
      ...base,
      kind: 'database',
      engine: stringValue(raw['engine']),
      host: stringValue(raw['host']),
      port: stringValue(raw['port']),
      database: stringValue(raw['database']),
      username: stringValue(raw['username']),
      password: stringValue(raw['password']),
      connectionString: stringValue(raw['connectionString']),
    };
  }
  if (kind === 'ssh_key') {
    return {
      ...base,
      kind: 'ssh_key',
      host: stringValue(raw['host']),
      username: stringValue(raw['username']),
      publicKey: stringValue(raw['publicKey']),
      privateKey: stringValue(raw['privateKey']),
      passphrase: stringValue(raw['passphrase']),
    };
  }
  if (kind === 'wifi') {
    return {
      ...base,
      kind: 'wifi',
      ssid: stringValue(raw['ssid']),
      password: stringValue(raw['password']),
      security: stringValue(raw['security']),
    };
  }
  return {
    ...base,
    kind: 'recovery_codes',
    service: stringValue(raw['service']),
    codes: stringArray(raw['codes'])
      .map((code) => code.trim())
      .filter((code) => code.length > 0),
  };
}

export function getPrimaryPassword(payload: SecretPayload): string | null {
  if (payload.kind === 'login' || payload.kind === 'database' || payload.kind === 'wifi') {
    return payload.password;
  }
  return null;
}

export function secretKindLabel(kind: SecretKind): string {
  switch (kind) {
    case 'login':
      return 'Login';
    case 'api_key':
      return 'API Key';
    case 'database':
      return 'Database';
    case 'ssh_key':
      return 'SSH';
    case 'wifi':
      return 'Wi-Fi';
    case 'recovery_codes':
      return 'Recovery';
    case 'note':
      return 'Note';
  }
}

@Injectable({ providedIn: 'root' })
export class VaultSecretsService {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly syncEngine = inject(SyncEngineService);

  constructor() {
    this.vaultSession.onLock(() => {
      this.clear();
    });
  }

  private readonly secretsState = signal<readonly VaultSecret[]>([]);
  private readonly unreadableState = signal<readonly UnreadableSecret[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);

  readonly secrets = this.secretsState.asReadonly();
  readonly unreadable = this.unreadableState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly canRead = computed(
    () =>
      this.auth.status() === 'authenticated' &&
      this.vaultSession.unlocked() &&
      this.auth.user() !== null,
  );

  private readonly passwordCandidates = computed<readonly PasswordCandidate[]>(() =>
    this.secretsState().map((secret) => ({
      id: secret.id,
      kind: secret.payload.kind,
      password: getPrimaryPassword(secret.payload),
    })),
  );

  readonly reusedIds = computed(() => findReusedPasswordIds(this.passwordCandidates()));

  readonly securityHealth = computed<SecretSecurityHealth>(() => {
    const candidates = this.passwordCandidates();
    let weak = 0;
    for (const candidate of candidates) {
      if (candidate.password !== null && candidate.password.length > 0) {
        if (estimatePasswordStrength(candidate.password).level === 'weak') weak += 1;
      }
    }
    return {
      total: this.secretsState().length,
      weak,
      reused: countReusedPasswords(candidates),
    };
  });

  clear(): void {
    this.secretsState.set([]);
    this.unreadableState.set([]);
    this.errorState.set(null);
  }

  async refresh(): Promise<void> {
    if (!this.canRead()) {
      this.clear();
      return;
    }
    this.loadingState.set(true);
    this.errorState.set(null);
    const secrets: VaultSecret[] = [];
    const unreadable: UnreadableSecret[] = [];
    try {
      await this.syncEngine.loadLocalState();
      const activeRows = this.syncEngine.items().filter((row) => row.deletedAt === null);
      for (const row of activeRows) {
        if (row.itemType !== 'secret') continue;
        let plaintext: Uint8Array | null = null;
        try {
          plaintext = await this.vaultSession.decryptRecord(row.envelopeJson, row.id);
          const text = new TextDecoder().decode(plaintext);
          let parsed: unknown;
          try {
            parsed = JSON.parse(text) as unknown;
          } catch {
            parsed = { kind: 'note', title: 'Untitled note', content: text };
          }
          if (
            isRecord(parsed) &&
            (parsed['kind'] === 'autofill_profile' ||
              parsed['kind'] === 'activity_daily' ||
              isMailRecordKind(parsed['kind']))
          )
            continue;
          const payload = normalizeSecretPayload(parsed, row.updatedAt);
          secrets.push({
            id: row.id,
            revision: row.revision,
            updatedAt: row.updatedAt,
            envelopeJson: row.envelopeJson,
            payload,
          });
        } catch {
          unreadable.push({
            id: row.id,
            updatedAt: row.updatedAt,
            reason: 'Unable to decrypt or validate this secret.',
            envelopeJson: row.envelopeJson,
          });
        } finally {
          if (plaintext !== null) plaintext.fill(0);
        }
      }
      secrets.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
      this.secretsState.set(secrets);
      this.unreadableState.set(unreadable);
    } catch {
      this.errorState.set('Unable to read local encrypted secrets.');
    } finally {
      this.loadingState.set(false);
    }
  }

  createSecret(payload: SecretPayload): Promise<VaultSecret> {
    return this.saveSecret(payload, null);
  }

  updateSecret(id: string, payload: SecretPayload): Promise<VaultSecret> {
    return this.saveSecret(payload, id);
  }

  async saveSecret(payload: SecretPayload, existingId: string | null = null): Promise<VaultSecret> {
    if (!this.canRead()) throw new Error('Vault is locked.');
    const now = new Date().toISOString();
    const normalized = normalizeSecretPayload(payload, now);
    const existing =
      existingId === null
        ? undefined
        : this.secretsState().find((secret) => secret.id === existingId);
    const baseHistory =
      existing === undefined
        ? [...normalized.passwordHistory]
        : [...existing.payload.passwordHistory];
    const oldPassword = existing === undefined ? null : getPrimaryPassword(existing.payload);
    const newPassword = getPrimaryPassword(normalized);
    if (
      existing !== undefined &&
      oldPassword !== null &&
      oldPassword.length > 0 &&
      newPassword !== null &&
      newPassword !== oldPassword
    ) {
      baseHistory.unshift({
        value: oldPassword,
        changedAt: existing.payload.updatedAt || now,
      });
    }
    const finalPayload: SecretPayload = {
      ...normalized,
      passwordHistory: baseHistory.slice(0, 5),
      updatedAt: now,
    };
    const id = existingId ?? globalThis.crypto.randomUUID();
    const plaintext = new TextEncoder().encode(JSON.stringify(finalPayload));
    try {
      const envelopeJson = await this.vaultSession.encryptRecord(plaintext, id);
      await this.syncEngine.queueMutation({ id, itemType: 'secret', envelopeJson });
      await this.refresh();
      const saved = this.secretsState().find((secret) => secret.id === id);
      if (saved === undefined) throw new Error('Saved secret could not be read back.');
      return saved;
    } finally {
      plaintext.fill(0);
    }
  }

  async deleteSecret(secret: VaultSecret): Promise<void> {
    if (!this.canRead()) throw new Error('Vault is locked.');
    await this.syncEngine.queueMutation({
      id: secret.id,
      itemType: 'secret',
      envelopeJson: secret.envelopeJson,
      deleted: true,
    });
    await this.refresh();
  }
}
