import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import {
  CodeFormatterService,
  DEFAULT_FORMATTER_SETTINGS,
  type FormatterSettings,
  type FormatterResult,
} from '../../core/code-formatter.service';
import {
  VaultItemsService,
  type NotePayload,
  type VaultItem,
} from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { CodeEditor } from '../../shared/code-editor';
import { DocumentExportMenu } from '../../shared/document-export-menu';
import { MarkdownViewer } from '../../shared/markdown-viewer';
import { buildSandboxedHtmlPreview, StudioPage } from './studio';

@Component({
  selector: 'app-code-editor',
  template: `
    <textarea
      class="editor-stub"
      [value]="value()"
      (input)="valueChange.emit($any($event.target).value)"
    ></textarea>
  `,
})
class CodeEditorStub {
  readonly value = input('');
  readonly language = input('');
  readonly filename = input('');
  readonly readOnly = input(false);
  readonly lineWrapping = input(true);
  readonly valueChange = output<string>();
  readonly cursorChange = output<{ line: number; column: number }>();
  readonly scrollRatioChange = output<number>();
  readonly jumpSpy = vi.fn<(line: number, column: number) => void>();
  readonly scrollSpy = vi.fn<(ratio: number) => void>();
  inserted = '';
  focused = false;
  jumpToLineColumn(line: number, column: number): void {
    this.jumpSpy(line, column);
  }
  scrollToRatio(ratio: number): void {
    this.scrollSpy(ratio);
  }
  insertAtCursor(text: string): void {
    this.inserted = text;
  }
  focus(): void {
    this.focused = true;
  }
  getContent(): string {
    return this.value();
  }
}

function makeNote(
  id: string,
  title: string,
  markdown: string,
  filename: string,
  folder: string,
  language: string,
  versions: NotePayload['versions'] = [],
): VaultItem<'note'> {
  return {
    id,
    itemType: 'note',
    revision: 1,
    updatedAt: '2026-12-17T00:00:00Z',
    envelopeJson: '{}',
    payload: {
      title,
      markdown,
      tags: ['docs'],
      pinned: false,
      attachments: [],
      folder,
      filename,
      language,
      versions,
      updatedAt: '2026-12-17T00:00:00Z',
    },
  };
}

async function waitFor(check: () => boolean, timeoutMs = 2500): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for studio state.');
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
}

async function setup(options?: {
  item?: string;
  notes?: VaultItem<'note'>[];
  unlocked?: boolean;
  authenticated?: boolean;
  formatResult?: FormatterResult;
  formatOnSave?: boolean;
}) {
  const notesState = signal<VaultItem<'note'>[]>(options?.notes ?? []);
  const canRead = signal(
    (options?.unlocked ?? true) && (options?.authenticated ?? true),
  ).asReadonly();
  const unlocked = signal(options?.unlocked ?? true);
  const authStatus = signal<'loading' | 'authenticated' | 'unauthenticated'>(
    options?.authenticated === false ? 'unauthenticated' : 'authenticated',
  );
  const createNote = vi.fn(async (input: NotePayload) => {
    const created = makeNote(
      globalThis.crypto.randomUUID(),
      input.title,
      input.markdown,
      input.filename ?? 'note.md',
      input.folder ?? '',
      input.language ?? 'markdown',
      input.versions ?? [],
    );
    notesState.update((current) => [created, ...current]);
    return created;
  });
  const updateNote = vi.fn(async (id: string, input: NotePayload) => {
    const existing = notesState().find((note) => note.id === id);
    const updated = makeNote(
      id,
      input.title,
      input.markdown,
      input.filename ?? existing?.payload.filename ?? 'note.md',
      input.folder ?? existing?.payload.folder ?? '',
      input.language ?? existing?.payload.language ?? 'markdown',
      input.versions ?? existing?.payload.versions ?? [],
    );
    notesState.update((current) => current.map((note) => (note.id === id ? updated : note)));
    return updated;
  });
  const deleteItem = vi.fn(async (item: VaultItem) => {
    notesState.update((current) => current.filter((note) => note.id !== item.id));
  });
  const itemsStub = {
    notes: notesState.asReadonly(),
    pendingCount: signal(0).asReadonly(),
    canRead,
    refresh: vi.fn(async () => undefined),
    clear: vi.fn(),
    createNote,
    updateNote,
    deleteItem,
  };
  const settings = signal<FormatterSettings>({
    ...DEFAULT_FORMATTER_SETTINGS,
    formatOnSave: options?.formatOnSave ?? false,
  });
  const formatterStub = {
    settings: settings.asReadonly(),
    updateSettings: vi.fn((patch: Partial<FormatterSettings>) => {
      settings.update((current) => ({ ...current, ...patch }));
    }),
    format: vi.fn(
      async (source: string): Promise<FormatterResult> =>
        options?.formatResult ?? { ok: true, formatted: source, language: 'plaintext' },
    ),
  };
  const queryParams = options?.item === undefined ? {} : { item: options.item };
  await TestBed.configureTestingModule({
    imports: [StudioPage],
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: {
          status: authStatus.asReadonly(),
          user: signal({ id: 'user-1', email: 'studio@example.test' }).asReadonly(),
          initialize: async () => undefined,
        },
      },
      { provide: VaultSessionService, useValue: { unlocked: unlocked.asReadonly() } },
      { provide: VaultItemsService, useValue: itemsStub },
      { provide: CodeFormatterService, useValue: formatterStub },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: { queryParamMap: convertToParamMap(queryParams) },
          queryParamMap: of(convertToParamMap(queryParams)),
        },
      },
    ],
  })
    .overrideComponent(StudioPage, {
      remove: { imports: [CodeEditor] },
      add: { imports: [CodeEditorStub] },
    })
    .compileComponents();
  const fixture = TestBed.createComponent(StudioPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, notesState, createNote, updateNote, deleteItem, formatterStub, settings };
}

function setInput(
  fixture: Awaited<ReturnType<typeof setup>>['fixture'],
  selector: string,
  value: string,
): void {
  const element = fixture.nativeElement.querySelector(selector) as
    HTMLInputElement | HTMLSelectElement;
  element.value = value;
  element.dispatchEvent(
    new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
  );
  fixture.detectChanges();
}

function click(fixture: Awaited<ReturnType<typeof setup>>['fixture'], selector: string): void {
  const element = fixture.nativeElement.querySelector(selector) as HTMLElement;
  element.click();
  fixture.detectChanges();
}

describe('StudioPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('builds a nested folder tree, opens a query-param file and switches files', async () => {
    const md = makeNote('note-md', 'Readme', '# Heading', 'readme.md', 'docs', 'markdown');
    const ts = makeNote(
      'note-ts',
      'Script',
      'const answer = 42;',
      'script.ts',
      'src',
      'typescript',
    );
    const { fixture } = await setup({ item: 'note-ts', notes: [md, ts] });
    await waitFor(
      () =>
        (
          fixture.nativeElement.querySelector(
            '[data-testid="studio-title-input"]',
          ) as HTMLInputElement
        ).value === 'Script',
    );
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('docs');
    expect(text).toContain('src');
    expect(text).toContain('readme.md');
    expect(text).toContain('script.ts');
    expect(
      (
        fixture.nativeElement.querySelector(
          '[data-testid="studio-language-select"]',
        ) as HTMLSelectElement
      ).value,
    ).toBe('typescript');
    expect(fixture.nativeElement.querySelector('[data-testid="studio-mode-split"]')).toBeNull();

    const fileButtons = [
      ...fixture.nativeElement.querySelectorAll('[data-testid="studio-tree"] button'),
    ] as HTMLButtonElement[];
    fileButtons.find((button) => button.textContent?.includes('readme.md'))?.click();
    fixture.detectChanges();
    expect(
      (
        fixture.nativeElement.querySelector(
          '[data-testid="studio-title-input"]',
        ) as HTMLInputElement
      ).value,
    ).toBe('Readme');
    expect(fixture.nativeElement.querySelector('[data-testid="studio-mode-split"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="studio-toc"]')).not.toBeNull();
    const exportMenu = fixture.debugElement.query(By.directive(DocumentExportMenu))
      .componentInstance as DocumentExportMenu;
    expect(exportMenu.markdown()).toBe('# Heading');
    expect(exportMenu.filename()).toBe('readme.md');
    expect(exportMenu.language()).toBe('markdown');
    const viewer = fixture.debugElement.query(By.directive(MarkdownViewer))
      .componentInstance as MarkdownViewer;
    expect(viewer.markdown()).toBe('# Heading');
  });

  it('creates folders and saves a new file with folder, filename and language', async () => {
    const { fixture, createNote } = await setup({ notes: [] });
    setInput(fixture, '[data-testid="studio-folder-name"]', 'Projects/Alpha');
    click(fixture, '[data-testid="studio-create-folder"]');
    expect(fixture.nativeElement.textContent as string).toContain('Projects');
    click(fixture, '[data-testid="studio-new-file"]');
    setInput(fixture, '[data-testid="studio-title-input"]', 'Scratch notes');
    setInput(fixture, '[data-testid="studio-filename-input"]', 'scratch.ts');
    setInput(fixture, '[data-testid="studio-folder-input"]', 'Projects/Alpha');
    setInput(fixture, '[data-testid="studio-language-select"]', 'typescript');
    const editor = fixture.nativeElement.querySelector(
      'textarea.editor-stub',
    ) as HTMLTextAreaElement;
    editor.value = 'const scratch = true;';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    click(fixture, '[data-testid="studio-save"]');
    await waitFor(() => createNote.mock.calls.length === 1);
    expect(createNote).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Scratch notes',
        markdown: 'const scratch = true;',
        filename: 'scratch.ts',
        folder: 'Projects/Alpha',
        language: 'typescript',
        versions: [],
      }),
    );
    await waitFor(
      () =>
        (
          fixture.nativeElement.querySelector(
            '[data-testid="studio-title-input"]',
          ) as HTMLInputElement
        ).value === 'Scratch notes',
    );
  });

  it('auto-snapshots previous content on save and restores a version from the history drawer', async () => {
    const originalVersion = {
      id: 'version-1',
      savedAt: '2026-12-15T10:00:00Z',
      markdown: '# Older version',
    };
    const note = makeNote('note-md', 'Readme', '# Current heading', 'readme.md', '', 'markdown', [
      originalVersion,
    ]);
    const { fixture, updateNote } = await setup({ item: 'note-md', notes: [note] });
    await waitFor(
      () =>
        (
          fixture.nativeElement.querySelector(
            '[data-testid="studio-title-input"]',
          ) as HTMLInputElement
        ).value === 'Readme',
    );
    const editor = fixture.nativeElement.querySelector(
      'textarea.editor-stub',
    ) as HTMLTextAreaElement;
    editor.value = '# Updated heading';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    click(fixture, '[data-testid="studio-save"]');
    await waitFor(() => updateNote.mock.calls.length === 1);
    const savedInput = updateNote.mock.calls[0]?.[1];
    expect(savedInput?.markdown).toBe('# Updated heading');
    expect(savedInput?.versions?.[0]?.markdown).toBe('# Current heading');
    expect(savedInput?.versions?.some((version) => version.markdown === '# Older version')).toBe(
      true,
    );

    click(fixture, '[data-testid="studio-history-toggle"]');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="version-drawer"]')).not.toBeNull();
    await waitFor(
      () => fixture.nativeElement.querySelectorAll('[data-testid="version-restore"]').length > 0,
    );
    const entries = [
      ...fixture.nativeElement.querySelectorAll('[data-testid="version-entry"]'),
    ] as HTMLElement[];
    const older = entries.find((entry) => entry.textContent?.includes('Older version'));
    (older?.querySelector('[data-testid="version-restore"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await waitFor(() => updateNote.mock.calls.length === 2);
    expect(updateNote.mock.calls[1]?.[1].markdown).toBe('# Older version');
  });

  it('shows formatter syntax errors with a jump-to-location button and handles save shortcut', async () => {
    const note = makeNote('note-ts', 'Script', 'const broken = ;', 'script.ts', '', 'typescript');
    const { fixture, formatterStub, updateNote } = await setup({
      item: 'note-ts',
      notes: [note],
      formatResult: {
        ok: false,
        error: 'Unexpected token',
        location: { line: 3, column: 7 },
      },
    });
    await waitFor(
      () =>
        (
          fixture.nativeElement.querySelector(
            '[data-testid="studio-title-input"]',
          ) as HTMLInputElement
        ).value === 'Script',
    );
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'f',
        altKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await waitFor(() => formatterStub.format.mock.calls.length === 1);
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="formatter-error"]') !== null,
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain('Unexpected token');
    expect(fixture.nativeElement.textContent as string).toContain('Jump to line 3, col 7');
    const stub = fixture.debugElement.query(By.directive(CodeEditorStub))
      .componentInstance as CodeEditorStub;
    click(fixture, '[data-testid="formatter-jump"]');
    expect(stub.jumpSpy).toHaveBeenCalledWith(3, 7);

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true }),
    );
    await waitFor(() => updateNote.mock.calls.length === 1);
  });

  it('injects the restrictive CSP into local HTML preview documents', () => {
    const withHead = buildSandboxedHtmlPreview(
      '<html><head><title>Demo</title></head><body><h1>Hello</h1><script>alert(1)</script></body></html>',
    );
    expect(withHead).toContain("default-src 'none'");
    expect(withHead).toContain("style-src 'unsafe-inline'");
    expect(withHead).toContain('img-src data: blob:');
    expect(withHead.indexOf('Content-Security-Policy')).toBeLessThan(withHead.indexOf('<title>'));
    expect(withHead).toContain('<h1>Hello</h1>');

    const fragment = buildSandboxedHtmlPreview('<style>h1{color:red}</style><h1>Hello</h1>');
    expect(fragment.startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
    expect(fragment).toContain('style-src');
  });

  it('shows the vault lock gate without exposing the file workbench', async () => {
    const { fixture } = await setup({ notes: [], unlocked: false });
    expect(fixture.nativeElement.textContent as string).toContain(
      'Unlock your vault to open files',
    );
    expect(fixture.nativeElement.querySelector('[data-testid="studio-workbench"]')).toBeNull();
  });

  it('asks for confirmation before deleting a folder and its files', async () => {
    const note = makeNote('note-a', 'Alpha', 'body', 'alpha.md', 'notes', 'markdown');
    const { fixture, deleteItem } = await setup({ item: 'note-a', notes: [note] });
    await waitFor(
      () =>
        (
          fixture.nativeElement.querySelector(
            '[data-testid="studio-title-input"]',
          ) as HTMLInputElement
        ).value === 'Alpha',
    );
    const folderDelete = fixture.nativeElement.querySelector(
      '[data-testid="studio-tree"] [aria-label="Delete folder notes"]',
    ) as HTMLButtonElement;
    folderDelete.click();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="studio-delete-confirm"]'),
    ).not.toBeNull();
    click(fixture, '[data-testid="studio-confirm-delete"]');
    await waitFor(() => deleteItem.mock.calls.length === 1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="studio-delete-confirm"]')).toBeNull();
  });
});
