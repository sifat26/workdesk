import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { encodeSnapshotShare, type SnapshotShareData } from '../../core/snapshot-share';
import { VaultItemsService } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { SharePage } from './share';

async function waitFor(check: () => boolean, timeoutMs = 3000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for UI state.');
    await new Promise<void>((resolve) => setTimeout(resolve, 15));
  }
}

async function setup(canSave: boolean) {
  const createNote = vi.fn(async () => ({ id: 'saved-note-id' }));
  const canRead = signal(canSave).asReadonly();
  await TestBed.configureTestingModule({
    imports: [SharePage],
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: {
          status: signal<'loading' | 'authenticated' | 'unauthenticated'>(
            canSave ? 'authenticated' : 'unauthenticated',
          ),
          user: signal(canSave ? { id: 'user-1', email: 'user@example.test' } : null),
          initialize: async () => undefined,
        },
      },
      { provide: VaultSessionService, useValue: { unlocked: signal(canSave).asReadonly() } },
      {
        provide: VaultItemsService,
        useValue: {
          canRead,
          createNote,
        },
      },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(SharePage);
  fixture.detectChanges();
  return { fixture, createNote, canRead };
}

describe('SharePage', () => {
  beforeEach(() => {
    globalThis.location.hash = '';
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    globalThis.location.hash = '';
    vi.restoreAllMocks();
  });

  it('decodes and sanitizes an unprotected Markdown snapshot without an account', async () => {
    const snapshot: SnapshotShareData = {
      title: 'Offline roadmap',
      filename: 'roadmap.md',
      language: 'markdown',
      markdown: '# Shared heading\n\nA **safe** paragraph.\n\n<script>window.__xss = true</script>',
    };
    globalThis.location.hash = `#${await encodeSnapshotShare(snapshot)}`;
    const { fixture } = await setup(false);
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="share-title"]') !== null,
    );
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(
      fixture.nativeElement.querySelector('[data-testid="share-title"]')?.textContent,
    ).toContain('Offline roadmap');
    expect(text).toContain('Shared heading');
    expect(text).toContain('safe');
    expect(fixture.nativeElement.querySelector('[data-testid="share-preview"] h1')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="share-preview"] script')).toBeNull();
    const exportMenu = fixture.nativeElement.querySelector('app-document-export') as HTMLElement;
    expect(exportMenu).not.toBeNull();
    exportMenu
      .querySelector('summary, button')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(exportMenu.textContent).toContain('Export .docx');
    expect(exportMenu.textContent).toContain('Export PDF');
    expect(fixture.nativeElement.querySelector('app-markdown-viewer')).not.toBeNull();
    expect(text).toContain('Sign in');
    expect(
      (fixture.nativeElement.querySelector('[data-testid="share-save-copy"]') as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="share-save-hint"]')).not.toBeNull();
  });

  it('requires the passphrase, rejects a wrong one and decrypts with the right one', async () => {
    const passphrase = 'correct horse battery';
    const snapshot: SnapshotShareData = {
      title: 'Protected notes',
      filename: 'protected.md',
      language: 'markdown',
      markdown: 'Confidential **content** for a protected snapshot.',
    };
    globalThis.location.hash = `#${await encodeSnapshotShare(snapshot, passphrase)}`;
    const { fixture } = await setup(false);
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="share-unlock-form"]') !== null,
    );
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector(
      '[data-testid="share-passphrase-input"]',
    ) as HTMLInputElement;
    input.value = 'wrong passphrase 123';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector(
      '[data-testid="share-unlock-form"]',
    ) as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(() =>
      (fixture.nativeElement.textContent as string).includes('Incorrect passphrase'),
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="share-title"]')).toBeNull();

    const retry = fixture.nativeElement.querySelector(
      '[data-testid="share-passphrase-input"]',
    ) as HTMLInputElement;
    retry.value = passphrase;
    retry.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector('[data-testid="share-unlock-form"]') as HTMLFormElement
    ).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="share-title"]') !== null,
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain('Confidential');
    expect(fixture.nativeElement.textContent as string).toContain('content');
    expect(fixture.nativeElement.textContent as string).not.toContain('Incorrect passphrase');
  });

  it('saves an encrypted copy through VaultItemsService only when signed in and unlocked', async () => {
    const snapshot: SnapshotShareData = {
      title: 'Saved shared note',
      filename: 'saved-shared.md',
      language: 'markdown',
      markdown: 'Copy me into my encrypted vault.',
    };
    globalThis.location.hash = `#${await encodeSnapshotShare(snapshot)}`;
    const { fixture, createNote } = await setup(true);
    await waitFor(
      () => fixture.nativeElement.querySelector('[data-testid="share-save-copy"]') !== null,
    );
    fixture.detectChanges();

    const save = fixture.nativeElement.querySelector(
      '[data-testid="share-save-copy"]',
    ) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    save.click();
    await waitFor(() => createNote.mock.calls.length === 1);
    await waitFor(() =>
      (fixture.nativeElement.textContent as string).includes('Saved an encrypted copy'),
    );
    fixture.detectChanges();

    expect(createNote).toHaveBeenCalledWith({
      title: 'Saved shared note',
      markdown: 'Copy me into my encrypted vault.',
      tags: [],
      pinned: false,
      attachments: [],
      folder: '',
      filename: 'saved-shared.md',
      language: 'markdown',
      versions: [],
    });
    expect(fixture.nativeElement.textContent as string).toContain('Open in File Studio');
  });

  it('shows a clear error for a malformed or empty snapshot link', async () => {
    const { fixture } = await setup(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain('Unable to open this snapshot');

    globalThis.location.hash = '#v1=not-valid';
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain('Unable to open this snapshot');
    expect(fixture.nativeElement.querySelector('[data-testid="share-preview"]')).toBeNull();
  });
});
