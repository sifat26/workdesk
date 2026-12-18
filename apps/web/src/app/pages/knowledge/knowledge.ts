import { Component, computed, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, type SafeHtml, type SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LucideCloudOff,
  LucideCopy,
  LucideDownload,
  LucideFileText,
  LucideFolderTree,
  LucideImage,
  LucideFileUp,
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
  LucideShare2,
  LucideShieldCheck,
  LucideTag,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { downloadTextFile, sanitizeFilename } from '../../core/download';
import { renderMarkdownPreview } from '../../core/markdown';
import { SyncEngineService } from '../../core/sync-engine.service';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  isSafeHttpUrl,
  VaultItemsService,
  validateNoteAttachment,
  type AllowedImageMimeType,
  type NoteAttachment,
  type VaultItem,
} from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { SnapshotShareDialog } from '../../shared/snapshot-share-dialog';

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

const MAX_NOTE_ATTACHMENTS = 4;

function allowedImageMimeType(value: string): AllowedImageMimeType | null {
  const normalized = value.trim().toLowerCase();
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalized)
    ? (normalized as AllowedImageMimeType)
    : null;
}

function imageExtension(type: AllowedImageMimeType): string {
  if (type === 'image/png') return 'png';
  if (type === 'image/jpeg') return 'jpg';
  return 'webp';
}

function validatedAttachments(
  attachments: readonly NoteAttachment[] | undefined,
): NoteAttachment[] {
  if (attachments === undefined) return [];
  const validated: NoteAttachment[] = [];
  for (const attachment of attachments) {
    if (validated.length >= MAX_NOTE_ATTACHMENTS) break;
    const result = validateNoteAttachment(attachment);
    if (result !== null) validated.push(result);
  }
  return validated;
}

function isAllowedPdfFile(file: File): boolean {
  const type = file.type.trim().toLowerCase();
  if (type === 'application/pdf') return true;
  return type.length === 0 && file.name.toLowerCase().endsWith('.pdf');
}

@Component({
  selector: 'app-knowledge-page',
  imports: [
    RouterLink,
    SnapshotShareDialog,
    LucideCloudOff,
    LucideCopy,
    LucideDownload,
    LucideFileText,
    LucideFileUp,
    LucideFolderTree,
    LucideImage,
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
    LucideShare2,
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
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly query = signal('');
  protected readonly selectedTag = signal<string | null>(null);
  protected readonly view = signal<EditorView>('split');
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftTitle = signal('');
  protected readonly draftMarkdown = signal('');
  protected readonly draftTags = signal('');
  protected readonly draftPinned = signal(false);
  protected readonly draftPreview = signal('');
  protected readonly draftPreviewHtml = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.draftPreview()),
  );
  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly draftAttachments = signal<NoteAttachment[]>([]);
  protected readonly lightboxSrc = signal<string | null>(null);
  protected readonly pdfUrl = signal<SafeResourceUrl | null>(null);
  protected readonly shareOpen = signal(false);
  private pdfObjectUrl: string | null = null;
  private requestedItemId: string | null = null;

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
  protected readonly shareTitle = computed(() => this.draftTitle().trim() || 'Untitled note');
  protected readonly shareFilename = computed(() => {
    const id = this.editingId();
    const note = id === null ? undefined : this.notes().find((entry) => entry.id === id);
    return (
      note?.payload.filename ??
      `${sanitizeFilename(this.shareTitle().length > 0 ? this.shareTitle() : 'note')}.md`
    );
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
    this.destroyRef.onDestroy(() => this.revokePdf());
    this.requestedItemId = this.normalizeRequestedItemId(
      this.route.snapshot.queryParamMap.get('item'),
    );
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.requestedItemId = this.normalizeRequestedItemId(params.get('item'));
      this.applyRequestedItem();
    });
    void this.auth.initialize().then(async () => {
      await this.reload();
      this.applyRequestedItem();
    });
  }

  private normalizeRequestedItemId(value: string | null): string | null {
    const trimmed = value?.trim() ?? '';
    return trimmed.length > 0 ? trimmed : null;
  }

  private applyRequestedItem(): void {
    const id = this.requestedItemId;
    if (id === null) return;
    const note = this.notes().find((entry) => entry.id === id);
    if (note === undefined) return;
    if (!this.filteredNotes().some((entry) => entry.id === note.id)) {
      this.query.set('');
      this.selectedTag.set(null);
    }
    if (this.editingId() !== note.id) this.editNote(note);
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
        attachments: validatedAttachments(this.draftAttachments()),
      });
      this.editingId.set(created.id);
      this.draftTitle.set(created.payload.title);
      this.draftMarkdown.set(created.payload.markdown);
      this.draftTags.set(created.payload.tags.join(', '));
      this.draftPinned.set(false);
      this.draftAttachments.set(validatedAttachments(created.payload.attachments));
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
    if (view !== 'write') this.draftPreview.set(renderMarkdownPreview(this.draftMarkdown()));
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

  protected onPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (items === undefined) return;
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const file = item.getAsFile();
      if (file === null) continue;
      const type = allowedImageMimeType(item.type.length > 0 ? item.type : file.type);
      if (type === null) continue;
      event.preventDefault();
      void this.readAttachmentFile(file, type);
    }
  }

  protected onAttachmentFileSelected(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const files = [...(target.files ?? [])];
    target.value = '';
    let rejected = false;
    for (const file of files) {
      const type = allowedImageMimeType(file.type);
      if (type === null) {
        rejected = true;
        continue;
      }
      void this.readAttachmentFile(file, type);
    }
    if (rejected) {
      this.localError.set('Only PNG, JPEG or WebP images can be attached.');
    }
  }

  private readAttachmentFile(file: File, type: AllowedImageMimeType): Promise<void> {
    if (this.draftAttachments().length >= MAX_NOTE_ATTACHMENTS) {
      this.localError.set('Up to 4 image attachments per note.');
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (result.length === 0) {
          this.localError.set('Unable to read the image file.');
          return;
        }
        const candidate: NoteAttachment = {
          id: globalThis.crypto.randomUUID(),
          name: file.name || `pasted-image.${imageExtension(type)}`,
          mimeType: type,
          dataUrl: result,
        };
        const validated = validateNoteAttachment(candidate);
        if (validated === null) {
          this.localError.set('Image rejected: use PNG, JPEG or WebP under 256 KiB.');
          return;
        }
        const current = this.draftAttachments();
        if (current.length >= MAX_NOTE_ATTACHMENTS) {
          this.localError.set('Up to 4 image attachments per note.');
          return;
        }
        this.localError.set(null);
        this.draftAttachments.set([...current, validated]);
      };
      reader.onerror = () => {
        this.localError.set('Unable to read the image file.');
      };
      reader.onloadend = () => resolve();
      reader.readAsDataURL(file);
    });
  }

  protected removeAttachment(id: string): void {
    this.draftAttachments.update((current) => current.filter((entry) => entry.id !== id));
  }

  protected openLightbox(src: string): void {
    this.lightboxSrc.set(src);
  }

  protected closeLightbox(): void {
    this.lightboxSrc.set(null);
  }

  @HostListener('document:keydown.escape')
  protected onEscapePressed(): void {
    if (this.lightboxSrc() !== null) this.closeLightbox();
  }

  protected onPreviewContainerClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('button.code-copy-btn');
    if (!(button instanceof HTMLButtonElement)) return;
    const container = event.currentTarget;
    if (!(container instanceof HTMLElement) || !container.contains(button)) return;
    const code = button.closest('.code-block')?.querySelector('pre code');
    if (!(code instanceof HTMLElement)) return;
    void this.copyCodeBlock(code.textContent ?? '', button);
  }

  private async copyCodeBlock(text: string, button: HTMLButtonElement): Promise<void> {
    if (text.length === 0) {
      this.flashCopyStatus(button, 'Nothing to copy');
      return;
    }
    let copied = false;
    try {
      const clipboard = navigator.clipboard;
      if (clipboard !== undefined && typeof clipboard.writeText === 'function') {
        await clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) copied = this.fallbackCopyText(text);
    this.flashCopyStatus(button, copied ? 'Copied' : 'Copy failed');
  }

  private fallbackCopyText(text: string): boolean {
    if (typeof document.execCommand !== 'function') return false;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }

  private flashCopyStatus(button: HTMLButtonElement, label: string): void {
    button.textContent = label;
    window.setTimeout(() => {
      if (button.isConnected) button.textContent = 'Copy';
    }, 1400);
  }

  protected onPdfFileSelected(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const file = target.files?.[0];
    target.value = '';
    if (file === undefined) return;
    if (!isAllowedPdfFile(file)) {
      this.localError.set('Only local PDF files can be opened.');
      return;
    }
    this.revokePdf();
    try {
      const pdfBlob = new Blob([file], { type: 'application/pdf' });
      const objectUrl = URL.createObjectURL(pdfBlob);
      this.pdfObjectUrl = objectUrl;
      this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(objectUrl));
      this.localError.set(null);
    } catch {
      this.revokePdf();
      this.pdfUrl.set(null);
      this.localError.set('Unable to open the local PDF.');
    }
  }

  protected closePdf(): void {
    this.revokePdf();
    this.pdfUrl.set(null);
  }

  private revokePdf(): void {
    if (this.pdfObjectUrl !== null) {
      URL.revokeObjectURL(this.pdfObjectUrl);
      this.pdfObjectUrl = null;
    }
  }

  protected startNew(): void {
    this.editingId.set(null);
    this.draftTitle.set('');
    this.draftMarkdown.set('');
    this.draftTags.set('');
    this.draftPinned.set(false);
    this.draftPreview.set('');
    this.draftAttachments.set([]);
    this.localError.set(null);
    this.notice.set(null);
    this.closePdf();
  }

  protected editNote(note: NoteItem): void {
    this.editingId.set(note.id);
    this.draftTitle.set(note.payload.title);
    this.draftMarkdown.set(note.payload.markdown);
    this.draftTags.set(note.payload.tags.join(', '));
    this.draftPinned.set(note.payload.pinned);
    this.draftAttachments.set(validatedAttachments(note.payload.attachments));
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
        attachments: validatedAttachments(this.draftAttachments()),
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

  protected openShare(): void {
    if (this.busy()) return;
    if (this.draftTitle().trim().length === 0 && this.draftMarkdown().trim().length === 0) {
      this.localError.set('Add a title or some Markdown before sharing.');
      return;
    }
    this.localError.set(null);
    this.shareOpen.set(true);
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
