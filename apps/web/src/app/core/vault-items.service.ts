import { computed, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { SyncEngineService } from './sync-engine.service';
import { VaultSessionService } from './vault-session.service';

export type VaultItemType = 'note' | 'link' | 'task';
export type TaskStatus = 'todo' | 'doing' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
export const MAX_NOTE_ATTACHMENTS = 4;
export const MAX_NOTE_ATTACHMENT_BYTES = 256 * 1024;

export interface NoteAttachment {
  readonly id: string;
  readonly name: string;
  readonly mimeType: AllowedImageMimeType;
  readonly dataUrl: string;
}

const DATA_URL_PATTERN = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/u;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;
const MAX_DATA_URL_LENGTH = MAX_NOTE_ATTACHMENT_BYTES;
const MAX_ATTACHMENT_NAME_LENGTH = 120;
const MAX_ATTACHMENT_ID_LENGTH = 100;

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

export function validateNoteAttachment(input: NoteAttachment): NoteAttachment | null {
  const id = input.id.trim();
  const name = input.name.trim();
  if (
    id.length === 0 ||
    id.length > MAX_ATTACHMENT_ID_LENGTH ||
    hasControlCharacters(id) ||
    name.length === 0 ||
    name.length > MAX_ATTACHMENT_NAME_LENGTH ||
    hasControlCharacters(name) ||
    !ALLOWED_IMAGE_MIME_TYPES.includes(input.mimeType)
  ) {
    return null;
  }
  if (input.dataUrl.length > MAX_DATA_URL_LENGTH) return null;
  const match = DATA_URL_PATTERN.exec(input.dataUrl);
  if (match === null) return null;
  const mimeType = match[1] as AllowedImageMimeType;
  const payload = match[2] ?? '';
  if (mimeType !== input.mimeType || payload.length === 0 || !BASE64_PATTERN.test(payload)) {
    return null;
  }
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  const decodedBytes = (payload.length / 4) * 3 - padding;
  if (decodedBytes <= 0 || decodedBytes > MAX_NOTE_ATTACHMENT_BYTES) return null;
  return { id, name, mimeType, dataUrl: input.dataUrl };
}

export interface TaskSubtask {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
}

export interface NotePayload {
  readonly title: string;
  readonly markdown: string;
  readonly tags: string[];
  readonly pinned: boolean;
  readonly attachments?: readonly NoteAttachment[];
  readonly updatedAt: string;
}

export interface LinkPayload {
  readonly title: string;
  readonly url: string;
  readonly description: string;
  readonly tags: string[];
  readonly favorite: boolean;
  readonly collection?: string;
  readonly readLater?: boolean;
  readonly updatedAt: string;
}

export interface TaskPayload {
  readonly title: string;
  readonly notes: string;
  readonly status: TaskStatus;
  readonly priority: TaskPriority;
  readonly dueDate: string | null;
  readonly tags: string[];
  readonly subtasks: TaskSubtask[];
  readonly recurrence: TaskRecurrence;
  readonly project: string;
  readonly updatedAt: string;
}

export interface PayloadMap {
  note: NotePayload;
  link: LinkPayload;
  task: TaskPayload;
}

export interface VaultItem<TType extends VaultItemType = VaultItemType> {
  readonly id: string;
  readonly itemType: TType;
  readonly revision: number;
  readonly updatedAt: string;
  readonly payload: PayloadMap[TType];
  readonly envelopeJson: string;
}

export interface UnreadableItem {
  readonly id: string;
  readonly itemType: VaultItemType;
  readonly updatedAt: string;
  readonly reason: string;
  readonly envelopeJson: string;
}

export type NoteInput = Omit<NotePayload, 'updatedAt'> & {
  readonly attachments?: readonly NoteAttachment[];
  readonly updatedAt?: string;
};
export type LinkInput = Omit<LinkPayload, 'updatedAt'> & {
  readonly collection?: string;
  readonly readLater?: boolean;
  readonly updatedAt?: string;
};
export type TaskInput = Omit<TaskPayload, 'updatedAt' | 'subtasks' | 'recurrence' | 'project'> & {
  readonly subtasks?: readonly TaskSubtask[];
  readonly recurrence?: TaskRecurrence;
  readonly project?: string;
  readonly updatedAt?: string;
};

export class InvalidUrlError extends Error {
  constructor(message = 'Enter a valid http(s) URL.') {
    super(message);
    this.name = 'InvalidUrlError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function booleanValue(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const tag of tags) {
    const cleaned = tag.trim().replace(/^#+/u, '').toLowerCase();
    if (cleaned.length > 0) seen.add(cleaned);
  }
  return [...seen];
}

export function parseTagsInput(value: string): string[] {
  return normalizeTags(value.split(/[,\n]+/u));
}

export function validateHttpUrl(value: string): URL | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.hostname.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(value: string): boolean {
  return validateHttpUrl(value) !== null;
}

function normalizeDate(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const trimmed = value.trim();
  return Number.isNaN(Date.parse(trimmed)) ? null : trimmed;
}

function normalizeAttachments(value: unknown): NoteAttachment[] {
  if (!Array.isArray(value)) return [];
  const attachments: NoteAttachment[] = [];
  for (const entry of value) {
    if (attachments.length >= MAX_NOTE_ATTACHMENTS) break;
    if (!isRecord(entry)) continue;
    const candidate: NoteAttachment = {
      id: stringValue(entry['id']),
      name: stringValue(entry['name']),
      mimeType: stringValue(entry['mimeType']) as AllowedImageMimeType,
      dataUrl: stringValue(entry['dataUrl']),
    };
    const validated = validateNoteAttachment(candidate);
    if (validated !== null && !attachments.some((attachment) => attachment.id === validated.id)) {
      attachments.push(validated);
    }
  }
  return attachments;
}

function validateNotePayload(raw: unknown, fallbackUpdatedAt: string): NotePayload {
  if (!isRecord(raw)) throw new Error('Invalid note payload.');
  return {
    title: stringValue(raw['title']),
    markdown: stringValue(raw['markdown']),
    tags: normalizeTags(stringArray(raw['tags'])),
    pinned: booleanValue(raw['pinned']),
    attachments: normalizeAttachments(raw['attachments']),
    updatedAt: stringValue(raw['updatedAt'], fallbackUpdatedAt),
  };
}

function validateLinkPayload(raw: unknown, fallbackUpdatedAt: string): LinkPayload {
  if (!isRecord(raw)) throw new Error('Invalid link payload.');
  const url = stringValue(raw['url']);
  if (!isSafeHttpUrl(url)) throw new Error('Saved bookmark URL is not http(s).');
  return {
    title: stringValue(raw['title']),
    url,
    description: stringValue(raw['description']),
    tags: normalizeTags(stringArray(raw['tags'])),
    favorite: booleanValue(raw['favorite']),
    collection: stringValue(raw['collection']),
    readLater: booleanValue(raw['readLater']),
    updatedAt: stringValue(raw['updatedAt'], fallbackUpdatedAt),
  };
}

function normalizeSubtasks(value: unknown): TaskSubtask[] {
  if (!Array.isArray(value)) return [];
  const subtasks: TaskSubtask[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const title = stringValue(entry['title']).trim();
    if (title.length === 0) continue;
    const id = stringValue(entry['id']).trim();
    subtasks.push({
      id: id.length > 0 ? id : globalThis.crypto.randomUUID(),
      title,
      done: booleanValue(entry['done']),
    });
  }
  return subtasks;
}

function normalizeRecurrence(value: unknown): TaskRecurrence {
  return value === 'daily' || value === 'weekly' || value === 'monthly' ? value : 'none';
}

function normalizeProject(value: unknown): string {
  return stringValue(value).trim();
}

function validateTaskPayload(raw: unknown, fallbackUpdatedAt: string): TaskPayload {
  if (!isRecord(raw)) throw new Error('Invalid task payload.');
  const status = raw['status'];
  const priority = raw['priority'];
  const validStatus: TaskStatus =
    status === 'todo' || status === 'doing' || status === 'done' ? status : 'todo';
  const validPriority: TaskPriority =
    priority === 'low' || priority === 'medium' || priority === 'high' ? priority : 'medium';
  return {
    title: stringValue(raw['title']),
    notes: stringValue(raw['notes']),
    status: validStatus,
    priority: validPriority,
    dueDate: normalizeDate(raw['dueDate']),
    tags: normalizeTags(stringArray(raw['tags'])),
    subtasks: normalizeSubtasks(raw['subtasks']),
    recurrence: normalizeRecurrence(raw['recurrence']),
    project: normalizeProject(raw['project']),
    updatedAt: stringValue(raw['updatedAt'], fallbackUpdatedAt),
  };
}

interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

function parseDateOnly(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value.trim());
  if (match === null) return null;
  const year = Number.parseInt(match[1] ?? '', 10);
  const month = Number.parseInt(match[2] ?? '', 10);
  const day = Number.parseInt(match[3] ?? '', 10);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatDateOnly(date: Date): string {
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function calculateNextDueDate(
  dueDate: string | null,
  recurrence: TaskRecurrence,
  from: Date = new Date(),
): string | null {
  if (recurrence === 'none') return null;
  const parts = dueDate === null ? null : parseDateOnly(dueDate);
  let base: Date;
  if (parts !== null) {
    base = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  } else if (dueDate !== null && !Number.isNaN(Date.parse(dueDate))) {
    base = new Date(dueDate);
  } else {
    base = new Date(Date.UTC(from.getFullYear(), from.getMonth(), from.getDate()));
  }
  const originalDay = base.getUTCDate();
  if (recurrence === 'daily') base.setUTCDate(originalDay + 1);
  else if (recurrence === 'weekly') base.setUTCDate(originalDay + 7);
  else {
    base.setUTCDate(1);
    base.setUTCMonth(base.getUTCMonth() + 1);
    const lastDay = new Date(
      Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0),
    ).getUTCDate();
    base.setUTCDate(Math.min(originalDay, lastDay));
  }
  return dueDate === null || parts !== null ? formatDateOnly(base) : base.toISOString();
}

export function buildNextRecurringTaskInput(
  payload: TaskPayload,
  from: Date = new Date(),
): TaskInput | null {
  if (payload.recurrence === 'none') return null;
  return {
    title: payload.title,
    notes: payload.notes,
    status: 'todo',
    priority: payload.priority,
    dueDate: calculateNextDueDate(payload.dueDate, payload.recurrence, from),
    tags: [...payload.tags],
    subtasks: payload.subtasks.map((subtask) => ({
      id: globalThis.crypto.randomUUID(),
      title: subtask.title,
      done: false,
    })),
    recurrence: payload.recurrence,
    project: payload.project,
  };
}

function validatePayload<TType extends VaultItemType>(
  itemType: TType,
  raw: unknown,
  fallbackUpdatedAt: string,
): PayloadMap[TType] {
  if (itemType === 'note') return validateNotePayload(raw, fallbackUpdatedAt) as PayloadMap[TType];
  if (itemType === 'link') return validateLinkPayload(raw, fallbackUpdatedAt) as PayloadMap[TType];
  return validateTaskPayload(raw, fallbackUpdatedAt) as PayloadMap[TType];
}

function isVaultItemType(value: string): value is VaultItemType {
  return value === 'note' || value === 'link' || value === 'task';
}

@Injectable({ providedIn: 'root' })
export class VaultItemsService {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly syncEngine = inject(SyncEngineService);

  private readonly itemsState = signal<readonly VaultItem[]>([]);
  private readonly unreadableState = signal<readonly UnreadableItem[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);

  readonly items = this.itemsState.asReadonly();
  readonly unreadable = this.unreadableState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly canRead = computed(
    () =>
      this.auth.status() === 'authenticated' &&
      this.vaultSession.unlocked() &&
      this.auth.user() !== null,
  );
  readonly notes = computed(() =>
    this.itemsState().filter((item): item is VaultItem<'note'> => item.itemType === 'note'),
  );
  readonly links = computed(() =>
    this.itemsState().filter((item): item is VaultItem<'link'> => item.itemType === 'link'),
  );
  readonly tasks = computed(() =>
    this.itemsState().filter((item): item is VaultItem<'task'> => item.itemType === 'task'),
  );
  readonly pendingCount = this.syncEngine.pendingCount;

  constructor() {
    if (typeof this.vaultSession.onLock === 'function') {
      this.vaultSession.onLock(() => this.clear());
    }
  }

  clear(): void {
    this.itemsState.set([]);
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
    const items: VaultItem[] = [];
    const unreadable: UnreadableItem[] = [];
    try {
      await this.syncEngine.loadLocalState();
      const activeRows = this.syncEngine.items().filter((row) => row.deletedAt === null);
      for (const row of activeRows) {
        if (!isVaultItemType(row.itemType)) continue;
        let plaintext: Uint8Array | null = null;
        try {
          plaintext = await this.vaultSession.decryptRecord(row.envelopeJson, row.id);
          const parsed: unknown = JSON.parse(new TextDecoder().decode(plaintext));
          const payload = validatePayload(row.itemType, parsed, row.updatedAt);
          items.push({
            id: row.id,
            itemType: row.itemType,
            revision: row.revision,
            updatedAt: row.updatedAt,
            payload,
            envelopeJson: row.envelopeJson,
          } as VaultItem);
        } catch {
          unreadable.push({
            id: row.id,
            itemType: row.itemType,
            updatedAt: row.updatedAt,
            reason: 'Unable to decrypt or validate this item.',
            envelopeJson: row.envelopeJson,
          });
        } finally {
          if (plaintext !== null) plaintext.fill(0);
        }
      }
      items.sort((left, right) => right.payload.updatedAt.localeCompare(left.payload.updatedAt));
      this.itemsState.set(items);
      this.unreadableState.set(unreadable);
    } catch {
      this.errorState.set('Unable to read local encrypted items.');
    } finally {
      this.loadingState.set(false);
    }
  }

  createNote(input: NoteInput): Promise<VaultItem<'note'>> {
    const payload: NotePayload = {
      title: input.title.trim(),
      markdown: input.markdown,
      tags: normalizeTags(input.tags),
      pinned: input.pinned,
      attachments: normalizeAttachments(input.attachments ?? []),
      updatedAt: new Date().toISOString(),
    };
    return this.saveItem('note', globalThis.crypto.randomUUID(), payload);
  }

  updateNote(id: string, input: NoteInput): Promise<VaultItem<'note'>> {
    const payload: NotePayload = {
      title: input.title.trim(),
      markdown: input.markdown,
      tags: normalizeTags(input.tags),
      pinned: input.pinned,
      attachments: normalizeAttachments(input.attachments ?? []),
      updatedAt: new Date().toISOString(),
    };
    return this.saveItem('note', id, payload);
  }

  createLink(input: LinkInput): Promise<VaultItem<'link'>> {
    const validatedUrl = this.validateLinkUrl(input.url);
    const payload: LinkPayload = {
      title: input.title.trim(),
      url: validatedUrl,
      description: input.description.trim(),
      tags: normalizeTags(input.tags),
      favorite: input.favorite,
      collection: (input.collection ?? '').trim(),
      readLater: input.readLater === true,
      updatedAt: new Date().toISOString(),
    };
    return this.saveItem('link', globalThis.crypto.randomUUID(), payload);
  }

  updateLink(id: string, input: LinkInput): Promise<VaultItem<'link'>> {
    const validatedUrl = this.validateLinkUrl(input.url);
    const payload: LinkPayload = {
      title: input.title.trim(),
      url: validatedUrl,
      description: input.description.trim(),
      tags: normalizeTags(input.tags),
      favorite: input.favorite,
      collection: (input.collection ?? '').trim(),
      readLater: input.readLater === true,
      updatedAt: new Date().toISOString(),
    };
    return this.saveItem('link', id, payload);
  }

  createTask(input: TaskInput): Promise<VaultItem<'task'>> {
    const payload: TaskPayload = {
      title: input.title.trim(),
      notes: input.notes.trim(),
      status: input.status,
      priority: input.priority,
      dueDate: normalizeDate(input.dueDate),
      tags: normalizeTags(input.tags),
      subtasks: normalizeSubtasks(input.subtasks ?? []),
      recurrence: normalizeRecurrence(input.recurrence ?? 'none'),
      project: normalizeProject(input.project ?? ''),
      updatedAt: new Date().toISOString(),
    };
    return this.saveItem('task', globalThis.crypto.randomUUID(), payload);
  }

  updateTask(id: string, input: TaskInput): Promise<VaultItem<'task'>> {
    const payload: TaskPayload = {
      title: input.title.trim(),
      notes: input.notes.trim(),
      status: input.status,
      priority: input.priority,
      dueDate: normalizeDate(input.dueDate),
      tags: normalizeTags(input.tags),
      subtasks: normalizeSubtasks(input.subtasks ?? []),
      recurrence: normalizeRecurrence(input.recurrence ?? 'none'),
      project: normalizeProject(input.project ?? ''),
      updatedAt: new Date().toISOString(),
    };
    return this.saveItem('task', id, payload);
  }

  async deleteItem(item: VaultItem): Promise<void> {
    if (!this.canRead()) throw new Error('Vault is locked.');
    await this.syncEngine.queueMutation({
      id: item.id,
      itemType: item.itemType,
      envelopeJson: item.envelopeJson,
      deleted: true,
    });
    await this.refresh();
  }

  private validateLinkUrl(value: string): string {
    const parsed = validateHttpUrl(value);
    if (parsed === null) throw new InvalidUrlError();
    return parsed.toString();
  }

  private async saveItem<TType extends VaultItemType>(
    itemType: TType,
    id: string,
    payload: PayloadMap[TType],
  ): Promise<VaultItem<TType>> {
    if (!this.canRead()) throw new Error('Vault is locked.');
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    try {
      const envelopeJson = await this.vaultSession.encryptRecord(plaintext, id);
      await this.syncEngine.queueMutation({ id, itemType, envelopeJson });
      await this.refresh();
      const saved = this.itemsState().find((item) => item.id === id);
      if (saved === undefined) throw new Error('Saved item could not be read back.');
      return saved as VaultItem<TType>;
    } finally {
      plaintext.fill(0);
    }
  }
}
