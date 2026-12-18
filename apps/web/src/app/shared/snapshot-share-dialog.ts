import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import {
  LucideCopy,
  LucideDownload,
  LucideInfo,
  LucideLoaderCircle,
  LucideLock,
  LucideQrCode,
  LucideShare2,
  LucideX,
} from '@lucide/angular';
import { sanitizeFilename } from '../core/download';
import {
  buildSnapshotShareUrl,
  generateQrDataUrl,
  SnapshotShareError,
} from '../core/snapshot-share';

@Component({
  selector: 'app-snapshot-share-dialog',
  imports: [
    LucideCopy,
    LucideDownload,
    LucideInfo,
    LucideLoaderCircle,
    LucideLock,
    LucideQrCode,
    LucideShare2,
    LucideX,
  ],
  templateUrl: './snapshot-share-dialog.html',
})
export class SnapshotShareDialog {
  private readonly destroyRef = inject(DestroyRef);

  readonly title = input.required<string>();
  readonly filename = input.required<string>();
  readonly markdown = input.required<string>();
  readonly language = input.required<string>();
  readonly closed = output<undefined>();

  protected readonly usePassword = signal(false);
  protected readonly passphrase = signal('');
  protected readonly shareUrl = signal<string | null>(null);
  protected readonly qrDataUrl = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly copied = signal(false);
  protected readonly qrUnavailable = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly urlLength = computed(() => this.shareUrl()?.length ?? 0);
  protected readonly urlTooLong = computed(() => this.urlLength() > 1800);
  protected readonly qrDownloadName = computed(
    () => `${sanitizeFilename(this.title(), 'shared-snapshot')}-qr.png`,
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.clearSensitive());
  }

  protected togglePassword(event: Event): void {
    const target = event.target;
    this.usePassword.set(target instanceof HTMLInputElement && target.checked);
    if (!this.usePassword()) this.passphrase.set('');
    this.invalidateLink();
  }

  protected updatePassphrase(event: Event): void {
    const target = event.target;
    this.passphrase.set(target instanceof HTMLInputElement ? target.value : '');
    this.invalidateLink();
  }

  protected async generate(): Promise<void> {
    if (this.busy()) return;
    const passphrase = this.usePassword() ? this.passphrase() : undefined;
    if (passphrase !== undefined && [...passphrase].length < 12) {
      this.localError.set('Password must be at least 12 characters.');
      return;
    }
    this.busy.set(true);
    this.localError.set(null);
    this.copied.set(false);
    this.invalidateLink();
    try {
      const base =
        typeof globalThis.location !== 'undefined' && globalThis.location.origin.length > 0
          ? `${globalThis.location.origin}/share`
          : '/share';
      const url = await buildSnapshotShareUrl(
        {
          title: this.title().trim() || 'Shared note',
          filename: this.filename().trim() || 'note.md',
          markdown: this.markdown(),
          language: this.language() || 'markdown',
        },
        passphrase,
        base,
      );
      this.shareUrl.set(url);
      try {
        const qr = await generateQrDataUrl(url);
        this.qrDataUrl.set(qr);
        this.qrUnavailable.set(false);
      } catch {
        this.qrDataUrl.set(null);
        this.qrUnavailable.set(true);
      }
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async copyLink(): Promise<void> {
    const url = this.shareUrl();
    if (url === null) return;
    this.localError.set(null);
    try {
      if (globalThis.navigator.clipboard === undefined)
        throw new Error('Clipboard is unavailable.');
      await globalThis.navigator.clipboard.writeText(url);
      this.copied.set(true);
    } catch {
      this.localError.set('Could not copy automatically. Select the link and copy it manually.');
    }
  }

  protected close(): void {
    this.clearSensitive();
    this.closed.emit(undefined);
  }

  private invalidateLink(): void {
    this.shareUrl.set(null);
    this.qrDataUrl.set(null);
    this.qrUnavailable.set(false);
    this.copied.set(false);
  }

  private clearSensitive(): void {
    this.passphrase.set('');
    this.invalidateLink();
  }

  private describeError(error: unknown): string {
    if (error instanceof SnapshotShareError) return error.message;
    return 'Could not create the offline snapshot link.';
  }
}
