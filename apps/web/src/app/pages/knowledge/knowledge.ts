import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideCloudOff,
  LucideCopy,
  LucideDownload,
  LucideFileText,
  LucideInfo,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucidePin,
  LucidePinOff,
  LucidePlus,
  LucideRefreshCw,
  LucideSave,
  LucideSearch,
  LucideShieldCheck,
  LucideTag,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { downloadTextFile, sanitizeFilename } from '../../core/download';
import { renderMarkdownPreview } from '../../core/markdown';
import { SyncEngineService } from '../../core/sync-engine.service';
import { isSafeHttpUrl, VaultItemsService, type VaultItem } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';

type EditorView = 'write' | 'split' | 'preview';
type NoteItem = VaultItem<'note'>;

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target.value;
  }
  return '';
}

function parseTagInput(value: string): string[] {
  return value
    .split(/[,\n]+/u)
    .map((tag) => tag.trim().replace(/^#+/u, '').toLowerCase())
    .filter((tag) => tag.length > 0);
}

@Component({
  selector: 'app-knowledge-page',
  imports: [
    RouterLink,
    LucideCloudOff,
    LucideCopy,
    LucideDownload,
    LucideFileText,
    LucideInfo,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucidePin,
    LucidePinOff,
    LucidePlus,
    LucideRefreshCw,
    LucideSave,
    LucideSearch,
    LucideShieldCheck,
    LucideTag,
    LucideTrash,
    LucideX,
  ],
  templateUrl: './knowledge.html',
})
export class KnowledgePage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly items = inject(VaultItemsService);
  protected readonly syncEngine = inject(SyncEngineService);

  protected readonly query = signal('');
  protected readonly selectedTag = signal<string | null>(null);
  protected readonly view = signal<EditorView>('split');
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftTitle = signal('');
  protected readonly draftMarkdown = signal('');
  protected readonly draftTags = signal('');
  protected readonly draftPinned = signal(false);
  protected readonly draftPreview = signal('');
  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly notes = this.items.notes;
  protected readonly pendingCount = this.items.pendingCount;
  protected readonly syncing = this.syncEngine.syncing;

  protected readonly tagCounts = computed(() => {
    const counts = new Map<string, number>();
    for (const note of this.notes()) {
      for (const tag of note.payload.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([tag, count]) => ({ tag, count }));
  });

  protected readonly contentStats = computed(() => {
    const markdown = this.draftMarkdown();
    const trimmed = markdown.trim();
    return {
      words: trimmed.length === 0 ? 0 : trimmed.split(/\s+/u).length,
      characters: markdown.length,
    };
  });

  protected readonly pinnedNotes = computed(() =>
    this.filteredNotes().filter((note) => note.payload.pinned),
  );
  protected readonly regularNotes = computed(() =>
    this.filteredNotes().filter((note) => !note.payload.pinned),
  );

  protected readonly filteredNotes = computed(() => {
    const query = this.query().trim().toLowerCase();
    const tag = this.selectedTag();
    return [...this.notes()]
      .filter((note) => {
        const matchesTag = tag === null || note.payload.tags.includes(tag);
        if (!matchesTag) return false;
        if (query.length === 0) return true;
        return (
          note.payload.title.toLowerCase().includes(query) ||
          note.payload.markdown.toLowerCase().includes(query) ||
          note.payload.tags.some((candidate) => candidate.includes(query))
        );
      })
      .sort((left, right) => {
        if (left.payload.pinned !== right.payload.pinned) return left.payload.pinned ? -1 : 1;
        return right.payload.updatedAt.localeCompare(left.payload.updatedAt);
      });
  });

  protected readonly pendingDeleteNote = computed<NoteItem | null>(() => {
    const id = this.confirmDeleteId();
    if (id === null) return null;
    return this.notes().find((note) => note.id === id) ?? null;
  });

  protected readonly safeUrl = (url: string): string => (isSafeHttpUrl(url) ? url : '#');

  constructor() {
    void this.auth.initialize().then(() => this.reload());
  }

  protected reload(): Promise<void> {
    if (!this.items.canRead()) {
      this.items.clear();
      return Promise.resolve();
    }
    return this.items.refresh();
  }

  protected onQueryInput(event: Event): void {
    this.query.set(fieldValue(event));
  }

  protected toggleTag(tag: string): void {
    this.selectedTag.update((current) => (current === tag ? null : tag));
  }

  protected clearTagFilter(): void {
    this.selectedTag.set(null);
  }

  protected downloadMarkdown(): void {
    const title = this.draftTitle().trim();
    if (title.length === 0 && this.draftMarkdown().trim().length === 0) {
      this.localError.set('Nothing to download yet.');
      return;
    }
    const filename = `${sanitizeFilename(title.length > 0 ? title : 'note')}.md`;
    downloadTextFile(filename, this.draftMarkdown(), 'text/markdown;charset=utf-8');
    this.localError.set(null);
    this.notice.set(`Downloaded ${filename} locally.`);
  }

  protected async duplicateNote(): Promise<void> {
    if (this.busy()) return;
    if (!this.items.canRead()) {
      this.localError.set('Unlock your synced vault to duplicate notes.');
      return;
    }
    const existing =
      this.editingId() === null
        ? undefined
        : this.notes().find((note) => note.id === this.editingId());
    const baseTitle =
      this.draftTitle().trim().length > 0
        ? this.draftTitle().trim()
        : existing?.payload.title || 'Untitled note';
    const baseMarkdown = this.draftMarkdown();
    if (baseMarkdown.trim().length === 0 && this.draftTitle().trim().length === 0) {
      this.localError.set('Nothing to duplicate yet.');
      return;
    }
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const created = await this.items.createNote({
        title: `${baseTitle} (copy)`,
        markdown: baseMarkdown,
        tags: parseTagInput(this.draftTags()),
        pinned: false,
      });
      this.editingId.set(created.id);
      this.draftTitle.set(created.payload.title);
      this.draftMarkdown.set(created.payload.markdown);
      this.draftTags.set(created.payload.tags.join(', '));
      this.draftPinned.set(false);
      this.draftPreview.set(renderMarkdownPreview(created.payload.markdown));
      this.notice.set('Note duplicated as a new encrypted note.');
    } catch {
      this.localError.set('Unable to duplicate the note.');
    } finally {
      this.busy.set(false);
    }
  }

  protected setView(view: EditorView): void {
    this.view.set(view);
  }

  protected onTitleInput(event: Event): void {
    this.draftTitle.set(fieldValue(event));
  }

  protected onTagsInput(event: Event): void {
    this.draftTags.set(fieldValue(event));
  }

  protected onMarkdownInput(event: Event): void {
    const value = fieldValue(event);
    this.draftMarkdown.set(value);
    if (this.view() !== 'write') this.draftPreview.set(renderMarkdownPreview(value));
  }

  protected onPinnedChange(event: Event): void {
    const target = event.target;
    this.draftPinned.set(target instanceof HTMLInputElement ? target.checked : false);
  }

  protected startNew(): void {
    this.editingId.set(null);
    this.draftTitle.set('');
    this.draftMarkdown.set('');
    this.draftTags.set('');
    this.draftPinned.set(false);
    this.draftPreview.set('');
    this.localError.set(null);
    this.notice.set(null);
  }

  protected editNote(note: NoteItem): void {
    this.editingId.set(note.id);
    this.draftTitle.set(note.payload.title);
    this.draftMarkdown.set(note.payload.markdown);
    this.draftTags.set(note.payload.tags.join(', '));
    this.draftPinned.set(note.payload.pinned);
    this.draftPreview.set(renderMarkdownPreview(note.payload.markdown));
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelEdit(): void {
    this.startNew();
  }

  protected async togglePinned(note: NoteItem): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.updateNote(note.id, { ...note.payload, pinned: !note.payload.pinned });
    } catch {
      this.localError.set('Unable to update the note.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveNote(): Promise<void> {
    if (this.busy()) return;
    if (!this.items.canRead()) {
      this.localError.set('Unlock your synced vault to save notes.');
      return;
    }
    const title = this.draftTitle().trim();
    if (title.length === 0 && this.draftMarkdown().trim().length === 0) {
      this.localError.set('Add a title or some markdown content first.');
      return;
    }
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const data = {
        title: title.length === 0 ? 'Untitled note' : title,
        markdown: this.draftMarkdown(),
        tags: parseTagInput(this.draftTags()),
        pinned: this.draftPinned(),
      };
      const editingId = this.editingId();
      if (editingId === null) {
        await this.items.createNote(data);
      } else {
        await this.items.updateNote(editingId, data);
      }
      this.startNew();
      this.notice.set('Note encrypted locally and queued for sync.');
    } catch {
      this.localError.set('Unable to encrypt and save the note.');
    } finally {
      this.busy.set(false);
    }
  }

  protected askDelete(id: string): void {
    this.confirmDeleteId.set(id);
  }

  protected cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  protected async deleteNote(note: NoteItem): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.deleteItem(note);
      if (this.editingId() === note.id) this.startNew();
      this.confirmDeleteId.set(null);
      this.notice.set('Note tombstone queued for sync.');
    } catch {
      this.localError.set('Unable to delete the note.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async syncNow(): Promise<void> {
    if (!this.items.canRead() || this.syncing()) return;
    await this.syncEngine.syncNow();
    await this.items.refresh();
  }
}
