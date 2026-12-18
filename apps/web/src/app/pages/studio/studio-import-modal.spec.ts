import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { strToU8, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { MAX_DOCX_FILE_BYTES, type BulkImportPreview } from '../../core/bulk-importer';
import { VaultItemsService } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { StudioImportModal } from './studio-import-modal';

interface ModalHarness {
  onFilesSelected(event: Event): Promise<void>;
  onFolderSelected(event: Event): Promise<void>;
  onDrop(event: DragEvent): Promise<void>;
  startImport(): Promise<void>;
  close(): void;
  preview(): BulkImportPreview;
  reading(): boolean;
  allSkipped(): readonly { path: string; reason: string }[];
  warnings(): readonly { path: string; reason: string }[];
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {
    throw new Error('Deferred not initialized');
  };
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

function docxBytes(): Uint8Array<ArrayBuffer> {
  return zipSync({
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    'word/document.xml': strToU8(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Word content</w:t></w:r></w:p></w:body></w:document>',
    ),
  });
}

function eventFor(files: File[]): Event {
  const input = document.createElement('input');
  input.type = 'file';
  Object.defineProperty(input, 'files', { value: files });
  return { target: input } as unknown as Event;
}

async function setup() {
  const canRead = signal(true);
  const lockListeners = new Set<() => void>();
  const sessionListeners = new Set<() => void>();
  const createNote = vi.fn().mockResolvedValue({ id: 'new-note' });
  const updateNote = vi.fn().mockResolvedValue({ id: 'updated-note' });
  await TestBed.configureTestingModule({
    imports: [StudioImportModal],
    providers: [
      {
        provide: VaultItemsService,
        useValue: { canRead, notes: signal([]), createNote, updateNote },
      },
      {
        provide: VaultSessionService,
        useValue: {
          onLock: (listener: () => void) => {
            lockListeners.add(listener);
            return () => lockListeners.delete(listener);
          },
        },
      },
      {
        provide: AuthService,
        useValue: {
          onSessionCleared: (listener: () => void) => {
            sessionListeners.add(listener);
            return () => sessionListeners.delete(listener);
          },
        },
      },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(StudioImportModal);
  fixture.detectChanges();
  const modal = fixture.componentInstance as unknown as ModalHarness;
  return {
    fixture,
    modal,
    createNote,
    canRead,
    lock: () => {
      canRead.set(false);
      for (const listener of lockListeners) listener();
    },
    signOut: () => {
      canRead.set(false);
      for (const listener of sessionListeners) listener();
    },
  };
}

afterEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

describe('Studio Word import modal', () => {
  it('previews DOCX as Markdown and saves only the converted note through VaultItemsService', async () => {
    const { fixture, modal, createNote } = await setup();
    await modal.onFilesSelected(eventFor([new File([docxBytes().buffer], 'Word.docx')]));
    fixture.detectChanges();
    expect(modal.preview().candidates[0]?.filename).toBe('Word.md');
    expect(modal.preview().candidates[0]?.markdown).toBe('Word content');
    expect(modal.warnings()[0]?.reason).toContain('lossy');
    expect(createNote).not.toHaveBeenCalled();
    expect(
      fixture.nativeElement.querySelector('[data-testid="import-word-warning"]')?.textContent,
    ).toContain('lossy');
    await modal.startImport();
    expect(createNote).toHaveBeenCalledWith(
      expect.objectContaining({
        filename: 'Word.md',
        markdown: 'Word content',
        language: 'markdown',
      }),
    );
  });

  it('rejects a DOCX above 10 MiB before arrayBuffer and continues other files', async () => {
    const { modal } = await setup();
    const large = new File(['x'], 'large.docx');
    Object.defineProperty(large, 'size', { value: MAX_DOCX_FILE_BYTES + 1 });
    const read = vi.spyOn(large, 'arrayBuffer');
    await modal.onFilesSelected(eventFor([large, new File(['plain'], 'note.txt')]));
    expect(read).not.toHaveBeenCalled();
    expect(modal.allSkipped()).toContainEqual({ path: 'large.docx', reason: 'oversized' });
    expect(modal.preview().candidates[0]?.filename).toBe('note.txt');
  });

  it('supports folder selection and nested ZIP Word files with parent folders preserved', async () => {
    const { modal } = await setup();
    const archive = new File([zipSync({ 'Nested/Word.docx': docxBytes() }).buffer], 'bundle.zip');
    Object.defineProperty(archive, 'webkitRelativePath', { value: 'Root/bundle.zip' });
    await modal.onFolderSelected(eventFor([archive]));
    expect(modal.preview().candidates[0]?.path).toBe('Root/Nested/Word.md');
  });

  it('converts DOCX from recursive directory drops', async () => {
    const { modal } = await setup();
    const file = new File([docxBytes().buffer], 'Word.docx');
    const fileEntry = {
      fullPath: '/Dropped/Word.docx',
      isFile: true,
      isDirectory: false,
      file: (resolve: (value: File) => void) => resolve(file),
    };
    let returned = false;
    const directory = {
      fullPath: '/Dropped',
      isDirectory: true,
      isFile: false,
      createReader: () => ({
        readEntries: (resolve: (entries: unknown[]) => void) => {
          resolve(returned ? [] : [fileEntry]);
          returned = true;
        },
      }),
    };
    await modal.onDrop({
      preventDefault: vi.fn(),
      dataTransfer: { items: [{ webkitGetAsEntry: () => directory }] },
    } as unknown as DragEvent);
    expect(modal.preview().candidates[0]?.path).toBe('Dropped/Word.md');
  });

  it('continues a mixed Word/text selection when one conversion fails', async () => {
    const { modal, createNote } = await setup();
    await modal.onFilesSelected(
      eventFor([
        new File(['broken'], 'bad.docx'),
        new File([docxBytes().buffer], 'good.docx'),
        new File(['text'], 'plain.md'),
      ]),
    );
    expect(modal.allSkipped()).toContainEqual({ path: 'bad.docx', reason: 'invalid-docx' });
    expect(modal.preview().candidates.map((file) => file.filename)).toEqual([
      'good.md',
      'plain.md',
    ]);
    await modal.startImport();
    expect(createNote).toHaveBeenCalledTimes(2);
  });

  it.each(['close', 'lock', 'signout', 'destroy'] as const)(
    'discards late file results after %s',
    async (boundary) => {
      const { fixture, modal, createNote, lock, signOut } = await setup();
      const read = deferred<ArrayBuffer>();
      const file = new File(['word'], 'Word.docx');
      vi.spyOn(file, 'arrayBuffer').mockReturnValue(read.promise);
      const selection = modal.onFilesSelected(eventFor([file]));
      expect(modal.reading()).toBe(true);
      if (boundary === 'close') modal.close();
      if (boundary === 'lock') lock();
      if (boundary === 'signout') signOut();
      if (boundary === 'destroy') fixture.destroy();
      read.resolve(docxBytes().buffer);
      await selection;
      expect(modal.preview().candidates).toEqual([]);
      expect(modal.warnings()).toEqual([]);
      expect(createNote).not.toHaveBeenCalled();
    },
  );

  it('keeps the latest selection when an earlier read resolves afterwards', async () => {
    const { modal } = await setup();
    const read = deferred<ArrayBuffer>();
    const file = new File(['word'], 'Old.docx');
    vi.spyOn(file, 'arrayBuffer').mockReturnValue(read.promise);
    const old = modal.onFilesSelected(eventFor([file]));
    await modal.onFilesSelected(eventFor([new File(['latest'], 'latest.md')]));
    read.resolve(docxBytes().buffer);
    await old;
    expect(modal.preview().candidates.map((file) => file.filename)).toEqual(['latest.md']);
    expect(modal.warnings()).toEqual([]);
  });
});
