import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  LucideChevronDown,
  LucideChevronRight,
  LucideCloudOff,
  LucideCode2,
  LucideCopy,
  LucideDownload,
  LucideExternalLink,
  LucideFilePlus,
  LucideFileText,
  LucideFolder,
  LucideFolderOpen,
  LucideFolderPlus,
  LucideFolderTree,
  LucideHistory,
  LucideInfo,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucideRotateCcw,
  LucideSave,
  LucideSettings2,
  LucideShare2,
  LucideShieldCheck,
  LucideTrash,
  LucideUpload,
  LucideWrapText,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import {
  CodeFormatterService,
  type FormatterErrorLocation,
  type FormatterSettings,
} from '../../core/code-formatter.service';
import { downloadTextFile, sanitizeFilename } from '../../core/download';
import {
  buildFileTree,
  fileTypeBadge,
  filterFileTree,
  type FileTreeEntry,
  type FileTreeNode,
} from '../../core/file-tree';
import { CodeEditor } from '../../shared/code-editor';
import { MarkdownViewer } from '../../shared/markdown-viewer';
import { DocumentExportMenu } from '../../shared/document-export-menu';
import { SnapshotShareDialog } from '../../shared/snapshot-share-dialog';
import {
  addNoteVersionSnapshot,
  languageFromFilename,
  NOTE_LANGUAGES,
  normalizeNoteFilename,
  normalizeNoteFolder,
  normalizeNoteVersions,
  parseTagsInput,
  VaultItemsService,
  type NoteVersionSnapshot,
  type VaultItem,
} from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { ToastService } from '../../core/toast.service';
import { StudioImportModal } from './studio-import-modal';

type StudioViewMode = 'edit' | 'split' | 'preview';
type NoteItem = VaultItem<'note'>;

interface OutlineHeading {
  readonly level: number;
  readonly text: string;
  readonly index: number;
}

type TreeRow =
  | {
      readonly type: 'folder';
      readonly key: string;
      readonly name: string;
      readonly path: string;
      readonly depth: number;
      readonly collapsed: boolean;
    }
  | {
      readonly type: 'file';
      readonly key: string;
      readonly entry: FileTreeEntry;
      readonly depth: number;
    };

interface ConfirmState {
  readonly type: 'file' | 'folder';
  readonly id?: string;
  readonly folder?: string;
  readonly label: string;
  readonly count: number;
}

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) {
    return target.value;
  }
  return '';
}

function checkedValue(event: Event): boolean {
  const target = event.target;
  return target instanceof HTMLInputElement && target.checked;
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function extractOutline(markdown: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  let inFence = false;
  let fenceMarker = '';
  for (const line of markdown.split(/\r?\n/u)) {
    const fence = /^\s*(```+|~~~+)/u.exec(line);
    if (fence !== null) {
      const marker = fence[1]?.[0] ?? '`';
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;
    const match = /^(#{1,4})\s+(.+?)\s*#*\s*$/u.exec(line);
    if (match === null) continue;
    const level = match[1]?.length ?? 1;
    const text = (match[2] ?? '').replace(/[*_`~]/gu, '').trim();
    if (text.length > 0) headings.push({ level, text, index: headings.length });
  }
  return headings;
}

export function buildSandboxedHtmlPreview(source: string): string {
  const csp =
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data: blob:;">';
  const head = /<head\b[^>]*>/iu.exec(source);
  if (head !== null) {
    const index = head.index + head[0].length;
    return `${source.slice(0, index)}${csp}${source.slice(index)}`;
  }
  const html = /<html\b[^>]*>/iu.exec(source);
  if (html !== null) {
    const index = html.index + html[0].length;
    return `${source.slice(0, index)}<head>${csp}</head>${source.slice(index)}`;
  }
  return `${csp}${source}`;
}

function flattenTree(
  node: FileTreeNode,
  collapsed: ReadonlySet<string>,
  depth: number,
  rows: TreeRow[],
): void {
  for (const folder of node.folders) {
    const isCollapsed = collapsed.has(folder.path);
    rows.push({
      type: 'folder',
      key: `folder:${folder.path}`,
      name: folder.name,
      path: folder.path,
      depth,
      collapsed: isCollapsed,
    });
    if (!isCollapsed) flattenTree(folder, collapsed, depth + 1, rows);
  }
  for (const file of node.files) {
    rows.push({
      type: 'file',
      key: `file:${file.id}`,
      entry: file,
      depth,
    });
  }
}

@Component({
  selector: 'app-studio-page',
  imports: [
    RouterLink,
    CodeEditor,
    MarkdownViewer,
    DocumentExportMenu,
    SnapshotShareDialog,
    StudioImportModal,
    LucideChevronDown,
    LucideChevronRight,
    LucideCloudOff,
    LucideCode2,
    LucideCopy,
    LucideDownload,
    LucideExternalLink,
    LucideFilePlus,
    LucideFileText,
    LucideFolder,
    LucideFolderOpen,
    LucideFolderPlus,
    LucideFolderTree,
    LucideHistory,
    LucideInfo,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucideRotateCcw,
    LucideSave,
    LucideSettings2,
    LucideShare2,
    LucideShieldCheck,
    LucideTrash,
    LucideUpload,
    LucideWrapText,
    LucideX,
  ],
  templateUrl: './studio.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudioPage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly items = inject(VaultItemsService);
  protected readonly formatter = inject(CodeFormatterService);
  private readonly toasts = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly editor = viewChild<CodeEditor>('codeEditor');
  private readonly previewPane = viewChild<ElementRef<HTMLElement>>('previewPane');
  private readonly splitContainer = viewChild<ElementRef<HTMLElement>>('splitContainer');

  protected readonly notes = this.items.notes;
  protected readonly pendingCount = this.items.pendingCount;
  protected readonly languages = NOTE_LANGUAGES;
  protected readonly formatterSettings = this.formatter.settings;
  protected readonly fileBadge = fileTypeBadge;
  protected readonly viewModes: readonly {
    readonly value: StudioViewMode;
    readonly label: string;
  }[] = [
    { value: 'edit', label: 'Edit' },
    { value: 'split', label: 'Split' },
    { value: 'preview', label: 'Preview' },
  ];

  protected readonly activeId = signal<string | null>(null);
  protected readonly draftTitle = signal('');
  protected readonly draftFilename = signal('untitled.md');
  protected readonly draftFolder = signal('');
  protected readonly draftLanguage = signal('markdown');
  protected readonly draftTags = signal('');
  protected readonly draftPinned = signal(false);
  protected readonly draftMarkdown = signal('');
  protected readonly draftVersions = signal<readonly NoteVersionSnapshot[]>([]);
  protected readonly viewMode = signal<StudioViewMode>('split');
  protected readonly splitPercent = signal(55);
  protected readonly scrollSync = signal(true);
  protected readonly editorLineWrapping = signal(true);
  protected readonly historyOpen = signal(false);
  protected readonly settingsOpen = signal(false);
  protected readonly shareOpen = signal(false);
  protected readonly importOpen = signal(false);
  protected readonly confirmState = signal<ConfirmState | null>(null);
  protected readonly search = signal('');
  protected readonly newFolderName = signal('');
  protected readonly selectedFolder = signal('');
  protected readonly extraFolders = signal<readonly string[]>([]);
  protected readonly collapsedFolders = signal<ReadonlySet<string>>(new Set());
  protected readonly busy = signal(false);
  protected readonly saving = signal(false);
  protected readonly formatting = signal(false);
  protected readonly deleting = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly formatterError = signal<{
    readonly message: string;
    readonly location?: FormatterErrorLocation;
  } | null>(null);
  protected readonly cursorPosition = signal<{ line: number; column: number }>({
    line: 1,
    column: 1,
  });
  private requestedItemId: string | null = null;
  private syncingScroll = false;

  protected readonly activeNote = computed<NoteItem | null>(() => {
    const id = this.activeId();
    if (id === null) return null;
    return this.notes().find((note) => note.id === id) ?? null;
  });

  protected readonly allFolders = computed(() => {
    const folders = new Set<string>(this.extraFolders());
    const addFolder = (path: string): void => {
      const normalized = normalizeNoteFolder(path);
      if (normalized.length === 0) return;
      const segments = normalized.split('/');
      let current = '';
      for (const segment of segments) {
        current = current.length > 0 ? `${current}/${segment}` : segment;
        folders.add(current);
      }
    };
    for (const note of this.notes()) addFolder(note.payload.folder ?? '');
    for (const folder of this.extraFolders()) addFolder(folder);
    return [...folders].sort((left, right) => left.localeCompare(right));
  });

  protected readonly tree = computed<FileTreeNode>(() => {
    const base = buildFileTree(
      this.notes().map((note) => ({
        id: note.id,
        title: note.payload.title,
        filename: note.payload.filename ?? 'note.md',
        folder: note.payload.folder ?? '',
        language: note.payload.language ?? 'markdown',
      })),
      this.extraFolders(),
    );
    const query = this.search().trim().toLowerCase();
    if (query.length === 0) return base;
    return (
      filterFileTree(base, (entry) =>
        `${entry.title} ${entry.filename} ${entry.folder ?? ''} ${entry.language ?? ''}`
          .toLowerCase()
          .includes(query),
      ) ?? { name: 'All files', path: '', folders: [], files: [] }
    );
  });

  protected readonly treeRows = computed<TreeRow[]>(() => {
    const rows: TreeRow[] = [];
    flattenTree(this.tree(), this.collapsedFolders(), 0, rows);
    return rows;
  });

  protected readonly isMarkdown = computed(() => {
    const language = this.draftLanguage();
    const filename = this.draftFilename().toLowerCase();
    return language === 'markdown' || filename.endsWith('.md') || filename.endsWith('.markdown');
  });

  protected readonly isHtml = computed(() => {
    const language = this.draftLanguage();
    const filename = this.draftFilename().toLowerCase();
    return language === 'html' || filename.endsWith('.html') || filename.endsWith('.htm');
  });

  protected readonly canPreview = computed(() => this.isMarkdown() || this.isHtml());
  protected readonly effectiveMode = computed<StudioViewMode>(() =>
    this.canPreview() ? this.viewMode() : 'edit',
  );
  protected readonly outline = computed(() => extractOutline(this.draftMarkdown()));
  protected readonly contentStats = computed(() => {
    const markdown = this.draftMarkdown();
    const trimmed = markdown.trim();
    return {
      words: trimmed.length === 0 ? 0 : trimmed.split(/\s+/u).length,
      characters: markdown.length,
    };
  });
  protected readonly htmlSrcdoc = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(buildSandboxedHtmlPreview(this.draftMarkdown())),
  );
  protected readonly dirty = computed(() => {
    const note = this.activeNote();
    if (note === null) {
      return (
        this.draftTitle().trim().length > 0 ||
        this.draftMarkdown().length > 0 ||
        this.draftFilename() !== 'untitled.md' ||
        this.draftFolder().length > 0
      );
    }
    return (
      note.payload.title !== this.draftTitle().trim() ||
      note.payload.filename !== normalizeNoteFilename(this.draftFilename(), this.draftTitle()) ||
      (note.payload.folder ?? '') !== normalizeNoteFolder(this.draftFolder()) ||
      (note.payload.language ?? 'markdown') !== this.draftLanguage() ||
      note.payload.pinned !== this.draftPinned() ||
      note.payload.tags.join(',') !== parseTagsInput(this.draftTags()).join(',') ||
      note.payload.markdown !== this.draftMarkdown()
    );
  });
  protected readonly sortedVersions = computed(() =>
    [...this.draftVersions()].sort((left, right) => right.savedAt.localeCompare(left.savedAt)),
  );

  constructor() {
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
      if (this.activeId() === null && this.requestedItemId === null) {
        const first = this.notes()[0];
        if (first !== undefined) this.openNote(first);
      }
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
    if (this.activeId() !== note.id) this.openNote(note);
  }

  protected reload(): Promise<void> {
    if (!this.items.canRead()) {
      this.items.clear();
      return Promise.resolve();
    }
    return this.items.refresh();
  }

  protected openNote(note: NoteItem): void {
    const filename = note.payload.filename ?? 'note.md';
    this.activeId.set(note.id);
    this.draftTitle.set(note.payload.title);
    this.draftFilename.set(filename);
    this.draftFolder.set(note.payload.folder ?? '');
    this.draftLanguage.set(note.payload.language ?? languageFromFilename(filename));
    this.draftTags.set(note.payload.tags.join(', '));
    this.draftPinned.set(note.payload.pinned);
    this.draftMarkdown.set(note.payload.markdown);
    this.draftVersions.set(note.payload.versions ?? []);
    this.viewMode.set(this.isMarkdown() || this.isHtml() ? 'split' : 'edit');
    this.formatterError.set(null);
    this.notice.set(null);
    this.localError.set(null);
    this.selectedFolder.set(note.payload.folder ?? '');
  }

  protected newFile(): void {
    this.activeId.set(null);
    this.draftTitle.set('Untitled file');
    this.draftFilename.set('untitled.md');
    this.draftFolder.set(this.selectedFolder());
    this.draftLanguage.set('markdown');
    this.draftTags.set('');
    this.draftPinned.set(false);
    this.draftMarkdown.set('');
    this.draftVersions.set([]);
    this.viewMode.set('split');
    this.formatterError.set(null);
    this.notice.set(null);
    this.localError.set(null);
  }

  protected openFileRow(entry: FileTreeEntry): void {
    const note = this.notes().find((candidate) => candidate.id === entry.id);
    if (note !== undefined) this.openNote(note);
  }

  protected selectFolder(path: string): void {
    this.selectedFolder.set(path);
  }

  protected toggleFolder(path: string): void {
    this.collapsedFolders.update((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  protected updateSearch(event: Event): void {
    this.search.set(fieldValue(event));
  }

  protected updateNewFolderName(event: Event): void {
    this.newFolderName.set(fieldValue(event));
  }

  protected createFolder(): void {
    const raw = normalizeNoteFolder(this.newFolderName());
    if (raw.length === 0) {
      this.localError.set('Enter a folder name or path without .. segments.');
      return;
    }
    const selected = this.selectedFolder();
    const folder =
      selected.length > 0 && raw !== selected && !raw.startsWith(`${selected}/`)
        ? normalizeNoteFolder(`${selected}/${raw}`)
        : raw;
    if (folder.length === 0) {
      this.localError.set('Enter a valid folder name.');
      return;
    }
    if (!this.allFolders().includes(folder)) {
      this.extraFolders.update((current) => [...current, folder]);
    }
    this.collapsedFolders.update((current) => {
      const next = new Set(current);
      let path = '';
      for (const segment of folder.split('/')) {
        path = path.length > 0 ? `${path}/${segment}` : segment;
        next.delete(path);
      }
      return next;
    });
    this.selectedFolder.set(folder);
    this.newFolderName.set('');
    this.localError.set(null);
    this.notice.set(`Folder ready: ${folder}`);
  }

  protected requestDeleteFile(note: NoteItem): void {
    this.confirmState.set({
      type: 'file',
      id: note.id,
      label: note.payload.filename ?? note.payload.title,
      count: 1,
    });
  }

  protected deleteFileRow(entry: FileTreeEntry): void {
    const note = this.notes().find((candidate) => candidate.id === entry.id);
    if (note !== undefined) this.requestDeleteFile(note);
  }

  protected requestDeleteFolder(path: string): void {
    const count = this.notesInFolder(path).length;
    this.confirmState.set({
      type: 'folder',
      folder: path,
      label: path,
      count,
    });
  }

  private notesInFolder(folder: string): NoteItem[] {
    return this.notes().filter((note) => {
      const noteFolder = note.payload.folder ?? '';
      return noteFolder === folder || noteFolder.startsWith(`${folder}/`);
    });
  }

  protected closeConfirm(): void {
    if (!this.deleting()) this.confirmState.set(null);
  }

  protected async confirmDelete(): Promise<void> {
    const state = this.confirmState();
    if (state === null || this.deleting()) return;
    this.deleting.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      if (state.type === 'file' && state.id !== undefined) {
        const note = this.notes().find((entry) => entry.id === state.id);
        if (note !== undefined) await this.items.deleteItem(note);
        if (this.activeId() === state.id) this.newFile();
        this.notice.set(`Deleted ${state.label}.`);
      } else if (state.type === 'folder' && state.folder !== undefined) {
        for (const note of this.notesInFolder(state.folder)) {
          await this.items.deleteItem(note);
        }
        this.extraFolders.update((folders) =>
          folders.filter(
            (folder) => folder !== state.folder && !folder.startsWith(`${state.folder}/`),
          ),
        );
        this.collapsedFolders.update((current) => {
          const next = new Set(current);
          for (const folder of [...next]) {
            if (folder === state.folder || folder.startsWith(`${state.folder}/`))
              next.delete(folder);
          }
          return next;
        });
        if (
          this.activeNote() !== null &&
          ((this.activeNote()?.payload.folder ?? '') === state.folder ||
            (this.activeNote()?.payload.folder ?? '').startsWith(`${state.folder}/`))
        ) {
          this.newFile();
        }
        this.selectedFolder.set('');
        this.notice.set(`Deleted folder ${state.folder}.`);
      }
      this.confirmState.set(null);
    } catch {
      this.localError.set('Could not delete the selected item. Check that your vault is unlocked.');
    } finally {
      this.deleting.set(false);
    }
  }

  protected updateDraftTitle(event: Event): void {
    this.draftTitle.set(fieldValue(event));
  }

  protected updateDraftFilename(event: Event): void {
    this.draftFilename.set(fieldValue(event));
  }

  protected updateDraftFolder(event: Event): void {
    this.draftFolder.set(fieldValue(event));
  }

  protected updateDraftLanguage(event: Event): void {
    const value = fieldValue(event);
    this.draftLanguage.set(value);
    if (value === 'markdown' || value === 'html') {
      this.viewMode.set('split');
    } else {
      this.viewMode.set('edit');
    }
  }

  protected updateDraftTags(event: Event): void {
    this.draftTags.set(fieldValue(event));
  }

  protected updateDraftPinned(event: Event): void {
    this.draftPinned.set(checkedValue(event));
  }

  protected updateDraftMarkdown(value: string): void {
    this.draftMarkdown.set(value);
  }

  protected async moveActiveFile(): Promise<void> {
    if (this.busy() || this.saving()) return;
    const title = this.draftTitle().trim() || 'Untitled file';
    const filename = normalizeNoteFilename(this.draftFilename(), title);
    const folder = normalizeNoteFolder(this.draftFolder());
    const note = this.activeNote();
    this.draftFilename.set(filename);
    this.draftFolder.set(folder);
    if (note === null) {
      this.selectedFolder.set(folder);
      this.notice.set('New file will be created in the chosen folder when saved.');
      return;
    }
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const saved = await this.items.updateNote(note.id, {
        ...note.payload,
        filename,
        folder,
      });
      this.draftFilename.set(saved.payload.filename ?? filename);
      this.draftFolder.set(saved.payload.folder ?? folder);
      this.selectedFolder.set(saved.payload.folder ?? '');
      this.notice.set(
        `Moved/renamed to ${saved.payload.folder ? `${saved.payload.folder}/` : ''}${saved.payload.filename ?? filename}.`,
      );
    } catch {
      this.localError.set('Could not move or rename the file.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveFile(): Promise<void> {
    await this.persistDraft(true);
  }

  private async persistDraft(runFormatOnSave: boolean): Promise<boolean> {
    if (this.saving() || this.busy() || this.formatting()) return false;
    if (runFormatOnSave && this.formatterSettings().formatOnSave) {
      const formatted = await this.formatCurrent(true);
      if (!formatted) return false;
    }
    this.saving.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const title = this.draftTitle().trim() || 'Untitled file';
      const filename = normalizeNoteFilename(this.draftFilename(), title);
      const folder = normalizeNoteFolder(this.draftFolder());
      const language = this.draftLanguage();
      const tags = parseTagsInput(this.draftTags());
      const markdown = this.draftMarkdown();
      const active = this.activeNote();
      let saved: NoteItem;
      if (active === null) {
        saved = await this.items.createNote({
          title,
          markdown,
          tags,
          pinned: this.draftPinned(),
          attachments: [],
          folder,
          filename,
          language,
          versions: normalizeNoteVersions(this.draftVersions()),
        });
      } else {
        const versions =
          active.payload.markdown === markdown
            ? normalizeNoteVersions(this.draftVersions())
            : addNoteVersionSnapshot(
                this.draftVersions(),
                active.payload.markdown,
                active.payload.updatedAt,
              );
        saved = await this.items.updateNote(active.id, {
          title,
          markdown,
          tags,
          pinned: this.draftPinned(),
          attachments: active.payload.attachments ?? [],
          folder,
          filename,
          language,
          versions,
        });
      }
      this.applySavedNote(saved);
      this.notice.set('Saved encrypted file.');
      this.toasts.show(
        'File encrypted & saved',
        `${filename} · version history snapshot ready.`,
        'success',
      );
      return true;
    } catch {
      this.localError.set('Could not save the file. Check that your vault is unlocked.');
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private applySavedNote(note: NoteItem): void {
    const filename = note.payload.filename ?? 'note.md';
    this.activeId.set(note.id);
    this.draftTitle.set(note.payload.title);
    this.draftFilename.set(filename);
    this.draftFolder.set(note.payload.folder ?? '');
    this.draftLanguage.set(note.payload.language ?? languageFromFilename(filename));
    this.draftTags.set(note.payload.tags.join(', '));
    this.draftPinned.set(note.payload.pinned);
    this.draftMarkdown.set(note.payload.markdown);
    this.draftVersions.set(note.payload.versions ?? []);
  }

  protected async manualSnapshot(): Promise<void> {
    if (this.saving() || this.busy() || this.formatting()) return;
    this.saving.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const title = this.draftTitle().trim() || 'Untitled file';
      const filename = normalizeNoteFilename(this.draftFilename(), title);
      const folder = normalizeNoteFolder(this.draftFolder());
      const versions = addNoteVersionSnapshot(this.draftVersions(), this.draftMarkdown());
      const active = this.activeNote();
      let saved: NoteItem;
      if (active === null) {
        saved = await this.items.createNote({
          title,
          markdown: this.draftMarkdown(),
          tags: parseTagsInput(this.draftTags()),
          pinned: this.draftPinned(),
          attachments: [],
          folder,
          filename,
          language: this.draftLanguage(),
          versions,
        });
      } else {
        saved = await this.items.updateNote(active.id, {
          ...active.payload,
          title,
          markdown: this.draftMarkdown(),
          tags: parseTagsInput(this.draftTags()),
          pinned: this.draftPinned(),
          folder,
          filename,
          language: this.draftLanguage(),
          versions,
        });
      }
      this.applySavedNote(saved);
      this.historyOpen.set(true);
      this.notice.set('Manual snapshot saved.');
    } catch {
      this.localError.set('Could not save a manual snapshot.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async restoreVersion(version: NoteVersionSnapshot): Promise<void> {
    if (this.saving() || this.busy() || this.formatting()) return;
    this.draftMarkdown.set(version.markdown);
    const restored = await this.persistDraft(false);
    if (!restored) return;
    this.notice.set(`Restored version from ${formatTimestamp(version.savedAt)}.`);
    this.toasts.show(
      'Version restored',
      'The previous snapshot is now the active draft.',
      'success',
    );
  }

  protected async formatCurrent(silent = false): Promise<boolean> {
    if (this.formatting()) return false;
    this.formatting.set(true);
    this.formatterError.set(null);
    if (!silent) this.notice.set(null);
    try {
      const result = await this.formatter.format(
        this.draftMarkdown(),
        this.draftFilename(),
        this.formatterSettings(),
      );
      if (result.ok) {
        this.draftMarkdown.set(result.formatted);
        if (!silent) {
          this.notice.set(`Formatted as ${result.language}.`);
          this.toasts.show('Formatting complete', `Language: ${result.language}`, 'success');
        }
        return true;
      }
      this.formatterError.set(
        result.location === undefined
          ? { message: result.error }
          : { message: result.error, location: result.location },
      );
      return false;
    } finally {
      this.formatting.set(false);
    }
  }

  protected jumpToFormatterError(): void {
    const location = this.formatterError()?.location;
    if (location === undefined) return;
    this.editor()?.jumpToLineColumn(location.line, location.column);
  }

  protected updateFormatterSetting(key: keyof FormatterSettings, event: Event): void {
    const target = event.target;
    if (key === 'singleQuote' || key === 'semi' || key === 'formatOnSave') {
      if (target instanceof HTMLInputElement)
        this.formatter.updateSettings({ [key]: target.checked });
      return;
    }
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    const raw = target.value;
    if (key === 'tabWidth') {
      const value = Number(raw);
      if (value === 2 || value === 4) this.formatter.updateSettings({ tabWidth: value });
    } else if (key === 'printWidth') {
      const value = Number(raw);
      if (value === 80 || value === 100 || value === 120) {
        this.formatter.updateSettings({ printWidth: value });
      }
    } else if (key === 'trailingComma') {
      if (raw === 'all' || raw === 'es5' || raw === 'none') {
        this.formatter.updateSettings({ trailingComma: raw });
      }
    } else if (key === 'htmlWhitespaceSensitivity') {
      if (raw === 'css' || raw === 'strict' || raw === 'ignore') {
        this.formatter.updateSettings({ htmlWhitespaceSensitivity: raw });
      }
    }
  }

  protected setViewMode(mode: StudioViewMode): void {
    if (!this.canPreview() && mode !== 'edit') return;
    this.viewMode.set(mode);
  }

  protected toggleScrollSync(event: Event): void {
    this.scrollSync.set(checkedValue(event));
  }

  protected startResize(event: PointerEvent): void {
    if (this.effectiveMode() !== 'split') return;
    const container = this.splitContainer()?.nativeElement;
    if (container === undefined) return;
    event.preventDefault();
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    const move = (moveEvent: PointerEvent): void => {
      const percent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      this.splitPercent.set(Math.max(20, Math.min(80, Math.round(percent))));
    };
    const up = (): void => {
      globalThis.removeEventListener('pointermove', move);
      globalThis.removeEventListener('pointerup', up);
    };
    globalThis.addEventListener('pointermove', move);
    globalThis.addEventListener('pointerup', up);
  }

  protected onEditorScroll(ratio: number): void {
    if (!this.scrollSync() || this.effectiveMode() !== 'split' || !this.isMarkdown()) return;
    if (this.syncingScroll) return;
    const pane = this.previewPane()?.nativeElement;
    if (pane === undefined) return;
    const max = pane.scrollHeight - pane.clientHeight;
    if (max <= 0) return;
    this.syncingScroll = true;
    pane.scrollTop = ratio * max;
    setTimeout(() => {
      this.syncingScroll = false;
    }, 60);
  }

  protected onPreviewScroll(event: Event): void {
    if (!this.scrollSync() || this.effectiveMode() !== 'split' || !this.isMarkdown()) return;
    if (this.syncingScroll) return;
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const max = target.scrollHeight - target.clientHeight;
    if (max <= 0) return;
    this.syncingScroll = true;
    this.editor()?.scrollToRatio(target.scrollTop / max);
    setTimeout(() => {
      this.syncingScroll = false;
    }, 60);
  }

  protected scrollToHeading(index: number): void {
    const pane = this.previewPane()?.nativeElement;
    if (pane === undefined) return;
    const heading = pane.querySelectorAll('h1, h2, h3, h4')[index];
    heading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected onMarkdownPreviewClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('.code-copy-btn');
    if (!(button instanceof HTMLButtonElement)) return;
    const code = button.closest('.code-block')?.querySelector('pre code')?.textContent ?? '';
    if (code.length === 0) return;
    if (globalThis.navigator.clipboard === undefined) {
      this.localError.set('Clipboard is unavailable in this browser.');
      return;
    }
    void globalThis.navigator.clipboard
      .writeText(code)
      .then(() => {
        button.textContent = 'Copied';
        setTimeout(() => {
          button.textContent = 'Copy';
        }, 1200);
      })
      .catch(() => {
        this.localError.set('Could not copy code automatically.');
      });
  }

  protected onCursorChange(position: { line: number; column: number }): void {
    this.cursorPosition.set(position);
  }

  protected async copyContent(): Promise<void> {
    if (globalThis.navigator.clipboard === undefined) {
      this.localError.set('Clipboard is unavailable in this browser.');
      return;
    }
    try {
      await globalThis.navigator.clipboard.writeText(this.draftMarkdown());
      this.notice.set('File content copied.');
      this.toasts.show('Content copied', 'Ready to paste anywhere.', 'success');
    } catch {
      this.localError.set('Could not copy file content automatically.');
    }
  }

  protected downloadContent(): void {
    const filename = sanitizeFilename(this.draftFilename(), 'file.txt');
    downloadTextFile(filename, this.draftMarkdown(), 'text/plain;charset=utf-8');
    this.toasts.show('File downloaded', filename, 'success');
  }

  protected toggleFormatOnSave(): void {
    this.formatter.updateSettings({ formatOnSave: !this.formatterSettings().formatOnSave });
  }

  protected toggleHistory(): void {
    this.historyOpen.update((value) => !value);
  }

  protected toggleSettings(): void {
    this.settingsOpen.update((value) => !value);
  }

  protected openShare(): void {
    if (this.busy() || this.saving()) return;
    this.shareOpen.set(true);
  }

  protected closeShare(): void {
    this.shareOpen.set(false);
  }

  protected openImport(): void {
    if (this.busy() || this.saving()) return;
    this.importOpen.set(true);
  }

  protected closeImport(): void {
    this.importOpen.set(false);
  }

  protected formatTimestamp(value: string): string {
    return formatTimestamp(value);
  }

  protected outlineIndent(level: number): number {
    return Math.max(0, level - 1) * 12;
  }

  @HostListener('document:keydown', ['$event'])
  protected onDocumentKeydown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (event.key === 'Escape' && this.confirmState() !== null) {
      event.preventDefault();
      this.closeConfirm();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && key === 's') {
      event.preventDefault();
      void this.saveFile();
      return;
    }
    if (event.shiftKey && event.altKey && key === 'f') {
      event.preventDefault();
      void this.formatCurrent();
    }
  }
}
