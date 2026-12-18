import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { SyncEngineService } from './sync-engine.service';
import { VaultSessionService } from './vault-session.service';

export const MAIL_DRAFT_KIND = 'mail_draft';
export const SMTP_PROFILE_KIND = 'smtp_profile';
export const MAIL_HISTORY_KIND = 'mail_history';
export const MAIL_RECORD_KINDS = [MAIL_DRAFT_KIND, SMTP_PROFILE_KIND, MAIL_HISTORY_KIND] as const;

export type MailRecordKind = (typeof MAIL_RECORD_KINDS)[number];

export function isMailRecordKind(value: unknown): value is MailRecordKind {
  return typeof value === 'string' && (MAIL_RECORD_KINDS as readonly string[]).includes(value);
}

export interface MailDraft {
  readonly id: string;
  readonly title: string;
  readonly to: string;
  readonly cc: string;
  readonly bcc: string;
  readonly subject: string;
  readonly preheader: string;
  readonly html: string;
  readonly updatedAt: string;
}

export interface MailDraftInput {
  readonly title: string;
  readonly to: string;
  readonly cc: string;
  readonly bcc: string;
  readonly subject: string;
  readonly preheader: string;
  readonly html: string;
}

export interface SmtpProfileSummary {
  readonly id: string;
  readonly name: string;
  readonly host: string;
  readonly port: number;
  readonly useSsl: boolean;
  readonly useStartTls: boolean;
  readonly username: string;
  readonly fromAddress: string;
  readonly fromName: string;
  readonly updatedAt: string;
}

export interface SmtpProfileInput {
  readonly name: string;
  readonly host: string;
  readonly port: number;
  readonly useSsl: boolean;
  readonly useStartTls: boolean;
  readonly username: string;
  readonly password: string;
  readonly fromAddress: string;
  readonly fromName: string;
}

export interface SmtpProfileFull extends SmtpProfileSummary {
  readonly password: string;
}

export interface MailHistoryRecord {
  readonly id: string;
  readonly to: string[];
  readonly cc: string[];
  readonly bcc: string[];
  readonly subject: string;
  readonly sentAt: string;
  readonly senderLabel: string;
  readonly isTest: boolean;
}

export interface MailHistoryInput {
  readonly id?: string;
  readonly to: readonly string[];
  readonly cc?: readonly string[];
  readonly bcc?: readonly string[];
  readonly subject: string;
  readonly sentAt?: string;
  readonly senderLabel: string;
  readonly isTest: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function recipientText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.filter((entry): entry is string => typeof entry === 'string').join(', ');
  }
  return '';
}

function emailList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function normalizeEmailList(values: readonly string[] | undefined): string[] {
  if (values === undefined) return [];
  return values
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function validPort(value: unknown): number | null {
  const port = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return port;
}

function parseDraftPayload(
  raw: Record<string, unknown>,
  id: string,
  fallbackUpdatedAt: string,
): MailDraft | null {
  if (raw['kind'] !== MAIL_DRAFT_KIND) return null;
  const title = stringValue(raw['title']).trim();
  if (title.length === 0) return null;
  return {
    id,
    title,
    to: recipientText(raw['to']),
    cc: recipientText(raw['cc']),
    bcc: recipientText(raw['bcc']),
    subject: stringValue(raw['subject']),
    preheader: stringValue(raw['preheader']),
    html: stringValue(raw['html']),
    updatedAt: stringValue(raw['updatedAt'], fallbackUpdatedAt) || fallbackUpdatedAt,
  };
}

function parseSmtpProfilePayload(
  raw: Record<string, unknown>,
  id: string,
  fallbackUpdatedAt: string,
): SmtpProfileFull | null {
  if (raw['kind'] !== SMTP_PROFILE_KIND) return null;
  const name = stringValue(raw['name']).trim();
  const host = stringValue(raw['host']).trim();
  const port = validPort(raw['port']);
  const password = raw['password'];
  if (name.length === 0 || host.length === 0 || port === null || typeof password !== 'string') {
    return null;
  }
  return {
    id,
    name,
    host,
    port,
    useSsl: booleanValue(raw['useSsl']),
    useStartTls: booleanValue(raw['useStartTls']),
    username: stringValue(raw['username']),
    password,
    fromAddress: stringValue(raw['fromAddress']),
    fromName: stringValue(raw['fromName']),
    updatedAt: stringValue(raw['updatedAt'], fallbackUpdatedAt) || fallbackUpdatedAt,
  };
}

function profileSummary(profile: SmtpProfileFull): SmtpProfileSummary {
  return {
    id: profile.id,
    name: profile.name,
    host: profile.host,
    port: profile.port,
    useSsl: profile.useSsl,
    useStartTls: profile.useStartTls,
    username: profile.username,
    fromAddress: profile.fromAddress,
    fromName: profile.fromName,
    updatedAt: profile.updatedAt,
  };
}

function parseHistoryPayload(
  raw: Record<string, unknown>,
  id: string,
  fallbackSentAt: string,
): MailHistoryRecord | null {
  if (raw['kind'] !== MAIL_HISTORY_KIND) return null;
  return {
    id,
    to: emailList(raw['to']),
    cc: emailList(raw['cc']),
    bcc: emailList(raw['bcc']),
    subject: stringValue(raw['subject']),
    sentAt: stringValue(raw['sentAt'], fallbackSentAt) || fallbackSentAt,
    senderLabel: stringValue(raw['senderLabel']),
    isTest: booleanValue(raw['isTest']),
  };
}

@Injectable({ providedIn: 'root' })
export class MailVaultService {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly syncEngine = inject(SyncEngineService);
  private readonly destroyRef = inject(DestroyRef);
  private sessionVersion = 0;
  private refreshVersion = 0;
  private destroyed = false;
  private userId = this.auth.user()?.id ?? null;
  private readable = this.auth.status() === 'authenticated' && this.vaultSession.unlocked();
  private readonly plaintextBuffers = new Set<Uint8Array>();

  private readonly draftsState = signal<readonly MailDraft[]>([]);
  private readonly profilesState = signal<readonly SmtpProfileSummary[]>([]);
  private readonly historyState = signal<readonly MailHistoryRecord[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  private readonly recordEnvelopes = new Map<string, string>();

  readonly drafts = this.draftsState.asReadonly();
  readonly profiles = this.profilesState.asReadonly();
  readonly history = this.historyState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly canRead = computed(
    () =>
      this.auth.status() === 'authenticated' &&
      this.vaultSession.unlocked() &&
      this.auth.user() !== null,
  );

  constructor() {
    const offLock = this.vaultSession.onLock(() => this.clear());
    const offSession = this.auth.onSessionCleared(() => this.clear());
    effect(() => this.syncSession());
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      offLock();
      offSession();
      this.clear();
    });
  }

  clear(): void {
    this.sessionVersion += 1;
    this.refreshVersion += 1;
    for (const buffer of this.plaintextBuffers) buffer.fill(0);
    this.plaintextBuffers.clear();
    this.loadingState.set(false);
    this.draftsState.set([]);
    this.profilesState.set([]);
    this.historyState.set([]);
    this.errorState.set(null);
    this.recordEnvelopes.clear();
  }

  private syncSession(): void {
    const userId = this.auth.user()?.id ?? null;
    const readable = this.auth.status() === 'authenticated' && this.vaultSession.unlocked();
    if (this.userId !== userId || this.readable !== readable) {
      this.userId = userId;
      this.readable = readable;
      this.clear();
    }
  }

  private captureSession(): number {
    this.syncSession();
    if (this.destroyed || !this.canRead()) throw new Error('Vault is locked.');
    return this.sessionVersion;
  }

  private isCurrent(version: number): boolean {
    this.syncSession();
    return !this.destroyed && this.canRead() && version === this.sessionVersion;
  }

  private assertCurrent(version: number): void {
    if (!this.isCurrent(version)) throw new Error('Vault session changed.');
  }

  async refresh(): Promise<void> {
    this.syncSession();
    if (this.destroyed || !this.canRead()) {
      this.clear();
      return;
    }
    const version = this.captureSession();
    const refresh = ++this.refreshVersion;
    const current = () => this.isCurrent(version) && refresh === this.refreshVersion;
    this.loadingState.set(true);
    this.errorState.set(null);
    const drafts: MailDraft[] = [];
    const profiles: SmtpProfileSummary[] = [];
    const history: MailHistoryRecord[] = [];
    const envelopes = new Map<string, string>();
    try {
      await this.syncEngine.loadLocalState();
      if (!current()) return;
      const activeRows = this.syncEngine.items().filter((row) => row.deletedAt === null);
      for (const row of activeRows) {
        if (row.itemType !== 'secret') continue;
        let plaintext: Uint8Array | null = null;
        try {
          plaintext = await this.vaultSession.decryptRecord(row.envelopeJson, row.id);
          if (!current()) return;
          let parsed: unknown;
          try {
            parsed = JSON.parse(new TextDecoder().decode(plaintext)) as unknown;
          } catch {
            continue;
          }
          if (!isRecord(parsed) || !isMailRecordKind(parsed['kind'])) continue;
          if (parsed['kind'] === MAIL_DRAFT_KIND) {
            const draft = parseDraftPayload(parsed, row.id, row.updatedAt);
            if (draft !== null) {
              drafts.push(draft);
              envelopes.set(row.id, row.envelopeJson);
            }
          } else if (parsed['kind'] === SMTP_PROFILE_KIND) {
            const profile = parseSmtpProfilePayload(parsed, row.id, row.updatedAt);
            if (profile !== null) {
              profiles.push(profileSummary(profile));
              envelopes.set(row.id, row.envelopeJson);
            }
          } else {
            const record = parseHistoryPayload(parsed, row.id, row.updatedAt);
            if (record !== null) {
              history.push(record);
              envelopes.set(row.id, row.envelopeJson);
            }
          }
        } catch {
          // A damaged or undecryptable row must not block reading the remaining mail records.
        } finally {
          if (plaintext !== null) plaintext.fill(0);
        }
      }
      drafts.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
      profiles.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
      history.sort((left, right) => right.sentAt.localeCompare(left.sentAt));
      if (!current()) return;
      this.draftsState.set(drafts);
      this.profilesState.set(profiles);
      this.historyState.set(history);
      this.recordEnvelopes.clear();
      for (const [id, envelope] of envelopes) this.recordEnvelopes.set(id, envelope);
    } catch {
      if (current()) this.errorState.set('Unable to read local encrypted mail data.');
    } finally {
      if (current()) this.loadingState.set(false);
    }
  }

  async saveDraft(input: MailDraftInput, existingId: string | null = null): Promise<MailDraft> {
    const version = this.captureSession();
    const now = new Date().toISOString();
    const id = existingId ?? globalThis.crypto.randomUUID();
    const draft: MailDraft = {
      id,
      title: input.title.trim() || 'Untitled email',
      to: recipientText(input.to),
      cc: recipientText(input.cc),
      bcc: recipientText(input.bcc),
      subject: input.subject,
      preheader: input.preheader,
      html: input.html,
      updatedAt: now,
    };
    await this.persistRecord(id, {
      kind: MAIL_DRAFT_KIND,
      version: 1,
      title: draft.title,
      to: draft.to,
      cc: draft.cc,
      bcc: draft.bcc,
      subject: draft.subject,
      preheader: draft.preheader,
      html: draft.html,
      updatedAt: draft.updatedAt,
    });
    this.assertCurrent(version);
    return this.draftsState().find((entry) => entry.id === id) ?? draft;
  }

  async deleteDraft(draft: MailDraft | string): Promise<void> {
    const version = this.captureSession();
    const id = typeof draft === 'string' ? draft : draft.id;
    const envelopeJson = await this.resolveEnvelope(id);
    this.assertCurrent(version);
    if (envelopeJson === null) return;
    await this.queueTombstone(id, envelopeJson);
    this.assertCurrent(version);
    await this.refresh();
  }

  async saveProfile(
    input: SmtpProfileInput,
    existingId: string | null = null,
  ): Promise<SmtpProfileSummary> {
    const version = this.captureSession();
    const name = input.name.trim();
    const host = input.host.trim();
    const port = validPort(input.port);
    if (name.length === 0) throw new Error('Enter a profile name.');
    if (host.length === 0) throw new Error('Enter an SMTP host.');
    if (port === null) throw new Error('Enter a valid SMTP port.');
    const fromAddress = input.fromAddress.trim();
    if (fromAddress.length === 0) throw new Error('Enter a from address.');
    let password = input.password;
    if (password.length === 0) {
      if (existingId === null) throw new Error('Password is required for a new SMTP profile.');
      const existing = await this.getProfileForSend(existingId);
      this.assertCurrent(version);
      if (existing === null || existing.password.length === 0) {
        throw new Error('Password is required for this SMTP profile.');
      }
      password = existing.password;
    }
    const now = new Date().toISOString();
    const id = existingId ?? globalThis.crypto.randomUUID();
    const profile: SmtpProfileFull = {
      id,
      name,
      host,
      port,
      useSsl: input.useSsl,
      useStartTls: input.useStartTls,
      username: input.username.trim(),
      password,
      fromAddress,
      fromName: input.fromName.trim(),
      updatedAt: now,
    };
    await this.persistRecord(id, {
      kind: SMTP_PROFILE_KIND,
      version: 1,
      name: profile.name,
      host: profile.host,
      port: profile.port,
      useSsl: profile.useSsl,
      useStartTls: profile.useStartTls,
      username: profile.username,
      password: profile.password,
      fromAddress: profile.fromAddress,
      fromName: profile.fromName,
      updatedAt: profile.updatedAt,
    });
    this.assertCurrent(version);
    return this.profilesState().find((entry) => entry.id === id) ?? profileSummary(profile);
  }

  async deleteProfile(profile: SmtpProfileSummary | string): Promise<void> {
    const version = this.captureSession();
    const id = typeof profile === 'string' ? profile : profile.id;
    const envelopeJson = await this.resolveEnvelope(id);
    this.assertCurrent(version);
    if (envelopeJson === null) return;
    await this.queueTombstone(id, envelopeJson);
    this.assertCurrent(version);
    await this.refresh();
  }

  async getProfileForSend(id: string): Promise<SmtpProfileFull | null> {
    const version = this.captureSession();
    await this.syncEngine.loadLocalState();
    if (!this.isCurrent(version)) return null;
    const row = this.syncEngine
      .items()
      .find((entry) => entry.id === id && entry.itemType === 'secret' && entry.deletedAt === null);
    const envelopeJson = row?.envelopeJson ?? null;
    if (envelopeJson === null) return null;
    let plaintext: Uint8Array | null = null;
    try {
      plaintext = await this.vaultSession.decryptRecord(envelopeJson, id);
      if (!this.isCurrent(version)) return null;
      const parsed: unknown = JSON.parse(new TextDecoder().decode(plaintext));
      if (!isRecord(parsed)) return null;
      return parseSmtpProfilePayload(parsed, id, row?.updatedAt ?? new Date().toISOString());
    } catch {
      return null;
    } finally {
      if (plaintext !== null) plaintext.fill(0);
    }
  }

  async recordHistory(input: MailHistoryInput): Promise<MailHistoryRecord> {
    const version = this.captureSession();
    const now = new Date().toISOString();
    const id = globalThis.crypto.randomUUID();
    const record: MailHistoryRecord = {
      id,
      to: normalizeEmailList(input.to),
      cc: normalizeEmailList(input.cc),
      bcc: normalizeEmailList(input.bcc),
      subject: stringValue(input.subject),
      sentAt: stringValue(input.sentAt, now) || now,
      senderLabel: stringValue(input.senderLabel),
      isTest: booleanValue(input.isTest),
    };
    await this.persistRecord(id, {
      kind: MAIL_HISTORY_KIND,
      version: 1,
      to: record.to,
      cc: record.cc,
      bcc: record.bcc,
      subject: record.subject,
      sentAt: record.sentAt,
      senderLabel: record.senderLabel,
      isTest: record.isTest,
      updatedAt: now,
    });
    this.assertCurrent(version);
    return this.historyState().find((entry) => entry.id === id) ?? record;
  }

  async deleteHistory(record: MailHistoryRecord | string): Promise<void> {
    const version = this.captureSession();
    const id = typeof record === 'string' ? record : record.id;
    const envelopeJson = await this.resolveEnvelope(id);
    this.assertCurrent(version);
    if (envelopeJson === null) return;
    await this.queueTombstone(id, envelopeJson);
    this.assertCurrent(version);
    await this.refresh();
  }

  private async persistRecord(id: string, payload: Record<string, unknown>): Promise<void> {
    const version = this.captureSession();
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    this.plaintextBuffers.add(plaintext);
    try {
      const envelopeJson = await this.vaultSession.encryptRecord(plaintext, id);
      this.assertCurrent(version);
      await this.syncEngine.queueMutation({ id, itemType: 'secret', envelopeJson });
      this.assertCurrent(version);
      await this.refresh();
      this.assertCurrent(version);
    } finally {
      plaintext.fill(0);
      this.plaintextBuffers.delete(plaintext);
    }
  }

  private async queueTombstone(id: string, envelopeJson: string): Promise<void> {
    await this.syncEngine.queueMutation({
      id,
      itemType: 'secret',
      envelopeJson,
      deleted: true,
    });
  }

  private async resolveEnvelope(id: string): Promise<string | null> {
    const cached = this.recordEnvelopes.get(id);
    if (cached !== undefined) return cached;
    await this.syncEngine.loadLocalState();
    const row = this.syncEngine
      .items()
      .find((entry) => entry.id === id && entry.itemType === 'secret');
    return row?.envelopeJson ?? null;
  }
}
