import { Component, computed, inject, output, signal } from '@angular/core';
import {
  LucideFileArchive,
  LucideFileText,
  LucideFiles,
  LucideFolderOpen,
  LucideInfo,
  LucideLoaderCircle,
  LucideShieldCheck,
  LucideUpload,
  LucideX,
} from '@lucide/angular';
import {
  applyImportDuplicateStrategy,
  DEFAULT_IMPORT_CLEANUP_OPTIONS,
  prepareBulkImport,
  shouldIgnoreImportPath,
  unpackZipImport,
  type BulkImportPreview,
  type ImportCleanupOptions,
  type ImportConflictStrategy,
  type ImportSkipped,
  type ImportWritePlan,
  type RawImportFile,
} from '../../core/bulk-importer';
import {
  addNoteVersionSnapshot,
  VaultItemsService,
  type VaultItem,
} from '../../core/vault-items.service';

interface ImportSummary {
  readonly imported: number;
  readonly overwritten: number;
  readonly failed: number;
  readonly cancelled: boolean;
  readonly total: number;
}

@Component({
  selector: 'app-studio-import-modal',
  imports: [
    LucideFiles,
    LucideFileArchive,
    LucideFileText,
    LucideFolderOpen,
    LucideInfo,
    LucideLoaderCircle,
    LucideShieldCheck,
    LucideUpload,
    LucideX,
  ],
  templateUrl: './studio-import-modal.html',
})
export class StudioImportModal {
  private readonly items = inject(VaultItemsService);

  readonly closed = output<undefined>();

  protected readonly rawFiles = signal<readonly RawImportFile[]>([]);
  protected readonly cleanup = signal<ImportCleanupOptions>({
    ...DEFAULT_IMPORT_CLEANUP_OPTIONS,
  });
  protected readonly strategy = signal<ImportConflictStrategy>('skip');
  protected readonly extraSkipped = signal<readonly ImportSkipped[]>([]);
  protected readonly busy = signal(false);
  protected readonly progress = signal(0);
  protected readonly totalToWrite = signal(0);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly summary = signal<ImportSummary | null>(null);
  protected cancelRequested = false;

  protected readonly existingNotes = computed(() =>
    this.items.notes().map((note) => ({
      id: note.id,
      folder: note.payload.folder ?? '',
      filename: note.payload.filename ?? '',
      title: note.payload.title,
    })),
  );
  protected readonly preview = computed<BulkImportPreview>(() =>
    prepareBulkImport(this.rawFiles(), this.cleanup(), this.existingNotes()),
  );
  protected readonly allSkipped = computed<readonly ImportSkipped[]>(() => [
    ...this.extraSkipped(),
    ...this.preview().skipped,
  ]);
  protected readonly writePlan = computed<ImportWritePlan>(() =>
    applyImportDuplicateStrategy(this.preview(), this.strategy()),
  );
  protected readonly previewFiles = computed(() => this.preview().candidates.slice(0, 24));
  protected readonly strategies: readonly { value: ImportConflictStrategy; label: string }[] = [
    { value: 'skip', label: 'Skip duplicates' },
    { value: 'keep-both', label: 'Keep both' },
    { value: 'overwrite', label: 'Overwrite existing' },
  ];

  protected close(): void {
    if (this.busy()) return;
    this.closed.emit(undefined);
  }

  protected prevent(event: Event): void {
    event.preventDefault();
  }

  protected toggleCleanup(key: keyof ImportCleanupOptions, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.cleanup.update((current) => ({ ...current, [key]: target.checked }));
    this.summary.set(null);
    this.notice.set(null);
  }

  protected changeStrategy(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const value = target.value;
    if (value === 'skip' || value === 'keep-both' || value === 'overwrite') {
      this.strategy.set(value);
      this.summary.set(null);
    }
  }

  protected async onFolderSelected(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const files = [...(target.files ?? [])];
    target.value = '';
    await this.acceptFiles(files, true);
  }

  protected async onFilesSelected(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const files = [...(target.files ?? [])];
    target.value = '';
    await this.acceptFiles(files, false);
  }

  protected async onZipSelected(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const file = target.files?.[0];
    target.value = '';
    if (file === undefined) return;
    await this.acceptZipFile(file, '');
  }

  protected async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const transfer = event.dataTransfer;
    if (transfer === null) return;
    this.localError.set(null);
    this.notice.set(null);
    this.summary.set(null);
    const raw: RawImportFile[] = [];
    const skipped: ImportSkipped[] = [];
    const entries = [...(transfer.items ?? [])]
      .map((item) => item.webkitGetAsEntry?.() ?? null)
      .filter((entry): entry is FileSystemEntry => entry !== null);
    if (entries.length > 0) {
      for (const entry of entries) {
        await this.walkEntry(entry, raw, skipped);
      }
    } else {
      await this.readFileList([...transfer.files], raw, skipped, false);
    }
    this.commitSelection(raw, skipped);
  }

  protected async startImport(): Promise<void> {
    if (this.busy()) return;
    const plan = applyImportDuplicateStrategy(this.preview(), this.strategy());
    if (plan.files.length === 0) {
      this.localError.set('There are no importable files to save.');
      return;
    }
    this.localError.set(null);
    this.notice.set(null);
    this.summary.set(null);
    this.cancelRequested = false;
    this.busy.set(true);
    this.totalToWrite.set(plan.files.length);
    this.progress.set(0);
    let imported = 0;
    let overwritten = 0;
    let failed = 0;
    let cancelled = false;
    try {
      for (let index = 0; index < plan.files.length; index += 1) {
        if (this.cancelRequested) {
          cancelled = true;
          break;
        }
        if (!this.items.canRead()) {
          this.localError.set('Vault locked. Remaining files were not imported.');
          break;
        }
        const file = plan.files[index];
        if (file === undefined) continue;
        try {
          if (file.action === 'overwrite' && file.existingId !== undefined) {
            const existing = this.items.notes().find((note) => note.id === file.existingId);
            if (existing !== undefined) {
              await this.items.updateNote(existing.id, this.importNoteInput(file, existing));
              overwritten += 1;
            } else {
              await this.items.createNote(this.importNoteInput(file, null));
              imported += 1;
            }
          } else {
            await this.items.createNote(this.importNoteInput(file, null));
            imported += 1;
          }
        } catch {
          failed += 1;
        }
        this.progress.set(index + 1);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    } finally {
      this.busy.set(false);
    }
    this.summary.set({ imported, overwritten, failed, cancelled, total: plan.files.length });
    if (cancelled) this.notice.set('Import cancelled. Files already saved remain encrypted.');
    else if (failed > 0) {
      this.localError.set(
        `${failed} file(s) could not be saved. Other files were processed without aborting the batch.`,
      );
    } else {
      this.notice.set(`Imported ${imported + overwritten} file(s) into your encrypted vault.`);
    }
  }

  protected cancelImport(): void {
    if (this.busy()) this.cancelRequested = true;
  }

  private importNoteInput(
    file: ImportWritePlan['files'][number],
    existing: VaultItem<'note'> | null,
  ) {
    return {
      title: file.title,
      markdown: file.markdown,
      tags: file.tags,
      pinned: existing?.payload.pinned ?? false,
      attachments: existing?.payload.attachments ?? [],
      folder: file.folder,
      filename: file.filename,
      language: file.language,
      versions:
        existing === null
          ? []
          : addNoteVersionSnapshot(
              existing.payload.versions,
              existing.payload.markdown,
              existing.payload.updatedAt,
            ),
    };
  }

  private async acceptFiles(files: readonly File[], folderPicker: boolean): Promise<void> {
    if (this.busy()) return;
    this.localError.set(null);
    this.notice.set(null);
    this.summary.set(null);
    const raw: RawImportFile[] = [];
    const skipped: ImportSkipped[] = [];
    await this.readFileList(files, raw, skipped, folderPicker);
    this.commitSelection(raw, skipped);
  }

  private async acceptZipFile(file: File, prefix: string): Promise<void> {
    this.localError.set(null);
    this.notice.set(null);
    this.summary.set(null);
    const raw: RawImportFile[] = [];
    const skipped: ImportSkipped[] = [];
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const unpacked = unpackZipImport(bytes, prefix);
      raw.push(...unpacked.files);
      skipped.push(...unpacked.skipped);
    } catch {
      skipped.push({ path: file.name, reason: 'unreadable' });
    }
    this.commitSelection(raw, skipped);
  }

  private commitSelection(raw: RawImportFile[], skipped: ImportSkipped[]): void {
    this.rawFiles.set(raw);
    this.extraSkipped.set(skipped);
    if (raw.length === 0) {
      this.localError.set(
        skipped.length > 0
          ? 'No supported files were found in the selection. See skipped details below.'
          : 'No files were found in the selection.',
      );
    }
  }

  private async readFileList(
    files: readonly File[],
    raw: RawImportFile[],
    skipped: ImportSkipped[],
    folderPicker: boolean,
  ): Promise<void> {
    for (const file of files) {
      const relative =
        folderPicker || (file as File & { webkitRelativePath?: string }).webkitRelativePath
          ? ((file as File & { webkitRelativePath?: string }).webkitRelativePath ?? file.name)
          : file.name;
      if (this.cleanup().ignoreJunk && shouldIgnoreImportPath(relative)) {
        skipped.push({ path: relative, reason: 'junk' });
        continue;
      }
      if (file.name.toLowerCase().endsWith('.zip')) {
        try {
          const unpacked = unpackZipImport(new Uint8Array(await file.arrayBuffer()), '');
          raw.push(...unpacked.files);
          skipped.push(...unpacked.skipped);
        } catch {
          skipped.push({ path: relative, reason: 'unreadable' });
        }
        continue;
      }
      try {
        raw.push({ path: relative, bytes: new Uint8Array(await file.arrayBuffer()) });
      } catch {
        skipped.push({ path: relative, reason: 'unreadable' });
      }
    }
  }

  private async walkEntry(
    entry: FileSystemEntry,
    raw: RawImportFile[],
    skipped: ImportSkipped[],
  ): Promise<void> {
    const path = entry.fullPath.replace(/^\/+/u, '');
    if (this.cleanup().ignoreJunk && shouldIgnoreImportPath(path)) {
      skipped.push({ path, reason: 'junk' });
      return;
    }
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      try {
        const file = await new Promise<File>((resolve, reject) => {
          fileEntry.file(resolve, reject);
        });
        if (file.name.toLowerCase().endsWith('.zip')) {
          const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
          const unpacked = unpackZipImport(new Uint8Array(await file.arrayBuffer()), parent);
          raw.push(...unpacked.files);
          skipped.push(...unpacked.skipped);
        } else {
          raw.push({ path, bytes: new Uint8Array(await file.arrayBuffer()) });
        }
      } catch {
        skipped.push({ path, reason: 'unreadable' });
      }
      return;
    }
    if (!entry.isDirectory) return;
    const directory = entry as FileSystemDirectoryEntry;
    const reader = directory.createReader();
    for (;;) {
      let children: FileSystemEntry[];
      try {
        children = await new Promise<FileSystemEntry[]>((resolve, reject) => {
          reader.readEntries(resolve, reject);
        });
      } catch {
        skipped.push({ path, reason: 'unreadable' });
        break;
      }
      if (children.length === 0) break;
      for (const child of children) await this.walkEntry(child, raw, skipped);
    }
  }
}
