import { normalizeTags, validateHttpUrl } from './validation.js';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface NotePayload {
  readonly title: string;
  readonly markdown: string;
  readonly tags: string[];
  readonly pinned: boolean;
  readonly updatedAt: string;
}

export interface LinkPayload {
  readonly title: string;
  readonly url: string;
  readonly description: string;
  readonly tags: string[];
  readonly favorite: boolean;
  readonly updatedAt: string;
}

export interface TaskPayload {
  readonly title: string;
  readonly notes: string;
  readonly status: 'todo' | 'doing' | 'done';
  readonly priority: TaskPriority;
  readonly dueDate: string | null;
  readonly tags: string[];
  readonly updatedAt: string;
}

export class InvalidUrlError extends Error {
  constructor(message = 'Enter a valid http:// or https:// URL.') {
    super(message);
    this.name = 'InvalidUrlError';
  }
}

interface DraftOptions {
  readonly id?: string;
  readonly now?: string;
  readonly dedupKey?: string | null;
}

export interface NoteCaptureInput {
  readonly title: string;
  readonly markdown: string;
  readonly tags: readonly string[];
  readonly pinned: boolean;
}

export interface LinkCaptureInput {
  readonly title: string;
  readonly url: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly favorite: boolean;
}

export interface TaskCaptureInput {
  readonly title: string;
  readonly notes: string;
  readonly priority: TaskPriority;
  readonly dueDate: string | null;
  readonly tags: readonly string[];
}

export type CaptureDraft =
  | {
      readonly id: string;
      readonly kind: 'note';
      readonly createdAt: string;
      readonly dedupKey: string | null;
      readonly note: NoteCaptureInput;
    }
  | {
      readonly id: string;
      readonly kind: 'link';
      readonly createdAt: string;
      readonly dedupKey: string | null;
      readonly link: LinkCaptureInput;
    }
  | {
      readonly id: string;
      readonly kind: 'task';
      readonly createdAt: string;
      readonly dedupKey: string | null;
      readonly task: TaskCaptureInput;
    };

function baseOptions(options: DraftOptions = {}): {
  readonly id: string;
  readonly createdAt: string;
  readonly dedupKey: string | null;
} {
  return {
    id: options.id ?? globalThis.crypto.randomUUID(),
    createdAt: options.now ?? new Date().toISOString(),
    dedupKey: options.dedupKey ?? null,
  };
}

export function buildNotePayload(
  input: NoteCaptureInput,
  updatedAt: string = new Date().toISOString(),
): NotePayload {
  const title = input.title.trim();
  return {
    title: title.length === 0 ? 'Untitled note' : title,
    markdown: input.markdown,
    tags: normalizeTags(input.tags),
    pinned: input.pinned,
    updatedAt,
  };
}

export function buildLinkPayload(
  input: LinkCaptureInput,
  updatedAt: string = new Date().toISOString(),
): LinkPayload {
  const parsed = validateHttpUrl(input.url);
  if (parsed === null) throw new InvalidUrlError();
  const title = input.title.trim();
  return {
    title: title.length === 0 ? parsed.hostname : title,
    url: parsed.toString(),
    description: input.description.trim(),
    tags: normalizeTags(input.tags),
    favorite: input.favorite,
    updatedAt,
  };
}

export function normalizeDueDate(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return Number.isNaN(Date.parse(trimmed)) ? null : trimmed;
}

export function buildTaskPayload(
  input: TaskCaptureInput,
  updatedAt: string = new Date().toISOString(),
): TaskPayload {
  const title = input.title.trim();
  if (title.length === 0) throw new Error('Task title is required.');
  return {
    title,
    notes: input.notes.trim(),
    status: 'todo',
    priority: input.priority,
    dueDate: normalizeDueDate(input.dueDate),
    tags: normalizeTags(input.tags),
    updatedAt,
  };
}

export function createNoteDraft(
  input: {
    readonly title?: string;
    readonly markdown?: string;
    readonly tags?: readonly string[];
    readonly pinned?: boolean;
  },
  options?: DraftOptions,
): CaptureDraft {
  return {
    ...baseOptions(options),
    kind: 'note',
    note: {
      title: input.title ?? '',
      markdown: input.markdown ?? '',
      tags: normalizeTags(input.tags ?? []),
      pinned: input.pinned ?? false,
    },
  };
}

export function createLinkDraft(
  input: {
    readonly title?: string;
    readonly url: string;
    readonly description?: string;
    readonly tags?: readonly string[];
    readonly favorite?: boolean;
  },
  options?: DraftOptions,
): CaptureDraft {
  const parsed = validateHttpUrl(input.url);
  if (parsed === null) throw new InvalidUrlError();
  return {
    ...baseOptions(options),
    kind: 'link',
    link: {
      title: (input.title ?? '').trim(),
      url: parsed.toString(),
      description: (input.description ?? '').trim(),
      tags: normalizeTags(input.tags ?? []),
      favorite: input.favorite ?? false,
    },
  };
}

export function createTaskDraft(
  input: {
    readonly title: string;
    readonly notes?: string;
    readonly priority?: TaskPriority;
    readonly dueDate?: string | null;
    readonly tags?: readonly string[];
  },
  options?: DraftOptions,
): CaptureDraft {
  const title = input.title.trim();
  if (title.length === 0) throw new Error('Task title is required.');
  return {
    ...baseOptions(options),
    kind: 'task',
    task: {
      title,
      notes: (input.notes ?? '').trim(),
      priority: input.priority ?? 'medium',
      dueDate: normalizeDueDate(input.dueDate ?? null),
      tags: normalizeTags(input.tags ?? []),
    },
  };
}

export function buildPayloadForDraft(
  draft: CaptureDraft,
  updatedAt: string = new Date().toISOString(),
): {
  readonly itemType: CaptureDraft['kind'];
  readonly payload: NotePayload | LinkPayload | TaskPayload;
} {
  switch (draft.kind) {
    case 'note':
      return { itemType: 'note', payload: buildNotePayload(draft.note, updatedAt) };
    case 'link':
      return { itemType: 'link', payload: buildLinkPayload(draft.link, updatedAt) };
    case 'task':
      return { itemType: 'task', payload: buildTaskPayload(draft.task, updatedAt) };
  }
}
