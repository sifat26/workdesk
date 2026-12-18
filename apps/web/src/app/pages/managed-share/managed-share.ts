import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiError, type PublicShare } from '@workdesk/api-client';
import { combineLatest } from 'rxjs';
import {
  LucideArrowLeft,
  LucideCloud,
  LucideCopy,
  LucideDownload,
  LucideExternalLink,
  LucideFileText,
  LucideInfo,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucideSave,
  LucideShieldCheck,
} from '@lucide/angular';
import { API_CLIENT } from '../../core/api-client';
import { AuthService } from '../../core/auth.service';
import { downloadTextFile, sanitizeFilename } from '../../core/download';
import {
  decryptManagedShare,
  ManagedShareError,
  parseManagedShareKey,
} from '../../core/managed-share';
import { renderMarkdownPreview } from '../../core/markdown';
import type { SnapshotShareData } from '../../core/snapshot-share';
import { VaultItemsService } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';

function languageLabel(language: string): string {
  return language.length > 0 ? language.toUpperCase() : 'TEXT';
}

@Component({
  selector: 'app-managed-share-page',
  imports: [
    RouterLink,
    LucideArrowLeft,
    LucideCloud,
    LucideCopy,
    LucideDownload,
    LucideExternalLink,
    LucideFileText,
    LucideInfo,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucideSave,
    LucideShieldCheck,
  ],
  templateUrl: './managed-share.html',
})
export class ManagedSharePage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly items = inject(VaultItemsService);
  private readonly api = inject(API_CLIENT);
  private readonly route = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly slug = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly decrypting = signal(false);
  protected readonly requiresPasscode = signal(false);
  protected readonly passcode = signal('');
  protected readonly snapshot = signal<SnapshotShareData | null>(null);
  protected readonly remoteShare = signal<PublicShare | null>(null);
  protected readonly fragmentKey = signal<string | null>(null);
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
  protected readonly canSave = computed(
    () =>
      this.auth.status() === 'authenticated' &&
      this.auth.user() !== null &&
      this.vaultSession.unlocked() &&
      this.items.canRead(),
  );
  protected readonly downloadFilename = computed(() => {
    const current = this.snapshot();
    if (current === null) return 'shared.md';
    const cleaned = sanitizeFilename(current.filename || current.title || 'shared.md', 'shared.md');
    return cleaned.length > 0 ? cleaned : 'shared.md';
  });

  private loadSequence = 0;
  private disposed = false;
  private saveSequence = 0;
  private unlockSequence = 0;

  constructor() {
    const clearSave = () => {
      this.saveSequence += 1;
      this.unlockSequence += 1;
      this.decrypting.set(false);
      this.saving.set(false);
      this.savedId.set(null);
      this.saveError.set(null);
      this.notice.set(null);
      this.passcode.set('');
    };
    const removeLock = this.vaultSession.onLock(clearSave);
    const removeSession = this.auth.onSessionCleared(clearSave);
    this.destroyRef.onDestroy(() => {
      this.disposed = true;
      this.loadSequence += 1;
      clearSave();
      removeLock();
      removeSession();
      this.passcode.set('');
      this.snapshot.set(null);
      this.remoteShare.set(null);
      this.fragmentKey.set(null);
    });
    void this.auth.initialize().catch(() => undefined);
    combineLatest([this.route.paramMap, this.route.fragment])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, fragment]) => {
        const slug = params.get('slug');
        this.slug.set(slug);
        void this.load(slug, fragment === null ? '' : `#${fragment}`);
      });
  }

  protected async load(slug: string | null, hash: string): Promise<void> {
    if (this.disposed) return;
    const sequence = ++this.loadSequence;
    this.unlockSequence += 1;
    this.saveSequence += 1;
    this.saving.set(false);
    this.decrypting.set(false);
    this.loading.set(true);
    this.localError.set(null);
    this.notice.set(null);
    this.saveError.set(null);
    this.copied.set(false);
    this.savedId.set(null);
    this.snapshot.set(null);
    this.passcode.set('');
    this.requiresPasscode.set(false);
    this.remoteShare.set(null);
    this.fragmentKey.set(null);
    if (slug === null || slug.trim().length === 0) {
      this.loading.set(false);
      this.localError.set('This shared document link is missing its share ID.');
      return;
    }
    const key = parseManagedShareKey(hash);
    if (key === null) {
      this.loading.set(false);
      this.localError.set(
        'This link is missing its decryption key. The URL fragment (#k=...) must be included.',
      );
      return;
    }
    this.fragmentKey.set(key);
    try {
      const remote = await this.api.getPublicShare(slug);
      if (sequence !== this.loadSequence) return;
      this.remoteShare.set(remote);
      if (remote.hasPasscode) {
        this.loading.set(false);
        this.requiresPasscode.set(true);
        return;
      }
      try {
        const decoded = await decryptManagedShare(remote, key);
        if (sequence !== this.loadSequence) return;
        this.snapshot.set(decoded);
      } catch (error) {
        if (sequence !== this.loadSequence) return;
        this.localError.set(this.describeDecryptError(error));
      }
    } catch (error) {
      if (sequence !== this.loadSequence) return;
      this.localError.set(this.describeApiError(error));
    } finally {
      if (sequence === this.loadSequence) this.loading.set(false);
    }
  }

  protected updatePasscode(event: Event): void {
    const target = event.target;
    this.passcode.set(target instanceof HTMLInputElement ? target.value : '');
  }

  protected async unlock(): Promise<void> {
    if (this.disposed || this.decrypting() || this.loading()) return;
    const sequence = this.loadSequence;
    const unlockSequence = ++this.unlockSequence;
    const remote = this.remoteShare();
    const key = this.fragmentKey();
    if (remote === null || key === null) {
      this.localError.set(
        'This shared document could not be loaded. Reload the link and try again.',
      );
      return;
    }
    if (this.passcode().length === 0) {
      this.localError.set('Enter the passcode for this protected share.');
      return;
    }
    this.decrypting.set(true);
    this.localError.set(null);
    const passcode = this.passcode();
    this.passcode.set('');
    try {
      const decoded = await decryptManagedShare(remote, key, passcode);
      if (sequence !== this.loadSequence || unlockSequence !== this.unlockSequence) return;
      this.snapshot.set(decoded);
      this.requiresPasscode.set(false);
      this.passcode.set('');
    } catch (error) {
      if (sequence !== this.loadSequence || unlockSequence !== this.unlockSequence) return;
      this.localError.set(this.describeDecryptError(error));
    } finally {
      if (sequence === this.loadSequence && unlockSequence === this.unlockSequence)
        this.decrypting.set(false);
    }
  }

  protected async copyMarkdown(): Promise<void> {
    const sequence = this.loadSequence;
    const current = this.snapshot();
    if (current === null) return;
    this.localError.set(null);
    try {
      if (globalThis.navigator.clipboard === undefined)
        throw new Error('Clipboard is unavailable.');
      await globalThis.navigator.clipboard.writeText(current.markdown);
      if (sequence !== this.loadSequence) return;
      this.copied.set(true);
      this.notice.set('Markdown copied to clipboard.');
    } catch {
      if (sequence !== this.loadSequence) return;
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
    if (this.disposed || current === null || this.saving()) return;
    if (!this.canSave()) {
      this.saveError.set('Sign in and unlock your vault to save an encrypted copy.');
      return;
    }
    this.saving.set(true);
    const sequence = ++this.saveSequence;
    const routeSequence = this.loadSequence;
    const owner = this.auth.user();
    const isCurrent = () =>
      !this.disposed &&
      this.canSave() &&
      sequence === this.saveSequence &&
      routeSequence === this.loadSequence &&
      this.auth.user()?.id === owner?.id &&
      this.auth.user()?.deviceId === owner?.deviceId;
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
      if (!isCurrent()) return;
      this.savedId.set(saved.id);
      this.notice.set('Saved an encrypted copy to your WorkDesk vault.');
    } catch {
      if (!isCurrent()) return;
      this.saveError.set(
        'Could not save this shared document to your vault. Unlock your vault and try again.',
      );
    } finally {
      if (sequence === this.saveSequence) this.saving.set(false);
    }
  }

  protected onPreviewClick(event: MouseEvent): void {
    const sequence = this.loadSequence;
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
        if (sequence !== this.loadSequence) return;
        button.textContent = 'Copied';
        setTimeout(() => {
          if (sequence !== this.loadSequence) return;
          button.textContent = 'Copy';
        }, 1200);
      })
      .catch(() => {
        if (sequence !== this.loadSequence) return;
        this.localError.set('Could not copy code automatically.');
      });
  }

  private describeDecryptError(error: unknown): string {
    if (error instanceof ManagedShareError) {
      if (error.code === 'wrong-passcode') {
        return 'Incorrect passcode. Check the passcode and try again.';
      }
      if (error.code === 'passcode-required') {
        return 'Enter the passcode for this protected share.';
      }
      return error.message;
    }
    return 'This shared document could not be decrypted. The link key may be invalid or the content was modified.';
  }

  private describeApiError(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 404) {
        return 'This shared document was not found. It may have expired, been revoked, or the link is incorrect.';
      }
      if (error.status === 410) {
        return 'This shared document has expired or was revoked.';
      }
      if (error.status === 400 || error.status === 422) {
        return 'This shared document link is invalid.';
      }
      if (error.status === 403) {
        return 'This shared document is not available.';
      }
      if (error.status === 429) {
        return 'Too many requests. Try again later.';
      }
      return 'Could not load this shared document. Try again later.';
    }
    return 'Could not load this shared document. Check your connection and try again.';
  }
}
