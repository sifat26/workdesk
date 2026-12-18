import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCloudOff,
  LucideCopy,
  LucideDownload,
  LucideFileText,
  LucideInfo,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucideSave,
  LucideShieldCheck,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { downloadTextFile, sanitizeFilename } from '../../core/download';
import { renderMarkdownPreview } from '../../core/markdown';
import {
  decodeSnapshotShare,
  isEncryptedSnapshotLink,
  SnapshotShareError,
  type SnapshotShareData,
} from '../../core/snapshot-share';
import { VaultItemsService } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';

function languageLabel(language: string): string {
  return language.length > 0 ? language.toUpperCase() : 'TEXT';
}

@Component({
  selector: 'app-share-page',
  imports: [
    RouterLink,
    LucideArrowLeft,
    LucideCloudOff,
    LucideCopy,
    LucideDownload,
    LucideFileText,
    LucideInfo,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucideSave,
    LucideShieldCheck,
  ],
  templateUrl: './share.html',
})
export class SharePage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly items = inject(VaultItemsService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly decrypting = signal(false);
  protected readonly requiresPassphrase = signal(false);
  protected readonly passphrase = signal('');
  protected readonly snapshot = signal<SnapshotShareData | null>(null);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly copied = signal(false);
  protected readonly savedId = signal<string | null>(null);

  protected readonly isMarkdown = computed(() => {
    const current = this.snapshot();
    if (current === null) return false;
    return (
      current.language === 'markdown' ||
      current.filename.toLowerCase().endsWith('.md') ||
      current.filename.toLowerCase().endsWith('.markdown')
    );
  });
  protected readonly previewHtml = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(renderMarkdownPreview(this.snapshot()?.markdown ?? '')),
  );
  protected readonly languageLabel = computed(() => languageLabel(this.snapshot()?.language ?? ''));
  protected readonly canSave = computed(() => this.items.canRead());
  protected readonly downloadFilename = computed(() => {
    const current = this.snapshot();
    if (current === null) return 'shared.md';
    const cleaned = sanitizeFilename(current.filename || current.title || 'shared.md', 'shared.md');
    return cleaned.length > 0 ? cleaned : 'shared.md';
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.passphrase.set('');
      this.snapshot.set(null);
    });
    void this.auth.initialize().catch(() => undefined);
    void this.loadFromHash();
  }

  @HostListener('window:hashchange')
  protected onHashChange(): void {
    void this.loadFromHash();
  }

  protected async loadFromHash(): Promise<void> {
    const hash = globalThis.location?.hash ?? '';
    this.notice.set(null);
    this.saveError.set(null);
    this.copied.set(false);
    this.savedId.set(null);
    this.localError.set(null);
    this.snapshot.set(null);
    this.passphrase.set('');
    this.requiresPassphrase.set(false);
    if (hash.length <= 1) {
      this.loading.set(false);
      this.localError.set('No shared snapshot was found in this link.');
      return;
    }
    if (isEncryptedSnapshotLink(hash)) {
      this.loading.set(false);
      this.requiresPassphrase.set(true);
      return;
    }
    this.loading.set(true);
    try {
      this.snapshot.set(await decodeSnapshotShare(hash));
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected updatePassphrase(event: Event): void {
    const target = event.target;
    this.passphrase.set(target instanceof HTMLInputElement ? target.value : '');
  }

  protected async unlock(): Promise<void> {
    if (this.decrypting()) return;
    if (this.passphrase().length === 0) {
      this.localError.set('Enter the passphrase for this protected snapshot.');
      return;
    }
    const hash = globalThis.location?.hash ?? '';
    this.decrypting.set(true);
    this.localError.set(null);
    try {
      const decoded = await decodeSnapshotShare(hash, this.passphrase());
      this.snapshot.set(decoded);
      this.requiresPassphrase.set(false);
      this.passphrase.set('');
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.decrypting.set(false);
    }
  }

  protected async copyMarkdown(): Promise<void> {
    const current = this.snapshot();
    if (current === null) return;
    this.localError.set(null);
    try {
      if (globalThis.navigator.clipboard === undefined)
        throw new Error('Clipboard is unavailable.');
      await globalThis.navigator.clipboard.writeText(current.markdown);
      this.copied.set(true);
      this.notice.set('Markdown copied to clipboard.');
    } catch {
      this.localError.set('Could not copy automatically. Select the content and copy it manually.');
    }
  }

  protected downloadMarkdown(): void {
    const current = this.snapshot();
    if (current === null) return;
    downloadTextFile(
      this.downloadFilename(),
      current.markdown,
      this.isMarkdown() ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
    );
  }

  protected async saveCopy(): Promise<void> {
    const current = this.snapshot();
    if (current === null || this.saving()) return;
    if (!this.canSave()) {
      this.saveError.set('Sign in and unlock your vault to save an encrypted copy.');
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.notice.set(null);
    try {
      const saved = await this.items.createNote({
        title: current.title.trim() || 'Shared snapshot',
        markdown: current.markdown,
        tags: [],
        pinned: false,
        attachments: [],
        folder: '',
        filename: current.filename,
        language: current.language,
        versions: [],
      });
      this.savedId.set(saved.id);
      this.notice.set('Saved an encrypted copy to your WorkDesk vault.');
    } catch (error) {
      this.saveError.set(
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : 'Could not save this snapshot to your vault.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected onPreviewClick(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest('.code-copy-btn');
    if (!(button instanceof HTMLButtonElement)) return;
    const code = button.closest('.code-block')?.querySelector('pre code')?.textContent ?? '';
    if (code.length === 0) return;
    const clipboard = globalThis.navigator.clipboard;
    if (clipboard === undefined) {
      this.localError.set('Clipboard is unavailable in this browser.');
      return;
    }
    void clipboard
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

  private describeError(error: unknown): string {
    if (error instanceof SnapshotShareError) {
      if (error.code === 'wrong-password') {
        return 'Incorrect passphrase. Check the password and try again.';
      }
      return error.message;
    }
    return 'This shared snapshot could not be decoded. The link may be incomplete or damaged.';
  }
}
