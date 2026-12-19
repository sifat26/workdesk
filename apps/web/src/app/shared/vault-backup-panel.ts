import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideDownload,
  LucideInfo,
  LucideLoaderCircle,
  LucideShieldCheck,
  LucideUpload,
} from '@lucide/angular';
import { AuthService } from '../core/auth.service';
import { BackupValidationError, VaultBackupService } from '../core/vault-backup.service';

@Component({
  selector: 'app-vault-backup-panel',
  imports: [LucideDownload, LucideInfo, LucideLoaderCircle, LucideShieldCheck, LucideUpload],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4"
      data-testid="vault-backup-panel"
    >
      <div class="flex items-start gap-2">
        <span
          class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
        >
          <svg lucideShieldCheck [size]="17"></svg>
        </span>
        <div>
          <h2 class="text-sm font-semibold">Encrypted export / restore</h2>
          <p class="text-xs leading-5 text-muted-foreground">
            Downloads only ciphertext envelopes plus opaque vault bootstrap metadata. No plaintext
            secrets are included.
          </p>
        </div>
      </div>

      @if (error()) {
        <p role="alert" class="text-xs text-danger" data-testid="vault-backup-error">
          {{ error() }}
        </p>
      }
      @if (notice()) {
        <p role="status" class="text-xs text-success" data-testid="vault-backup-notice">
          {{ notice() }}
        </p>
      }

      @if (user() !== null) {
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            [disabled]="busy()"
            data-testid="vault-backup-export"
            (click)="exportBackup()"
          >
            @if (busy()) {
              <svg lucideLoaderCircle [size]="14" class="animate-spin"></svg>
            } @else {
              <svg lucideDownload [size]="14"></svg>
            }
            Export encrypted backup
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium transition-colors hover:bg-surface-muted disabled:opacity-60"
            [disabled]="busy()"
            data-testid="vault-backup-import"
            (click)="triggerImport()"
          >
            <svg lucideUpload [size]="14"></svg>
            Import / restore backup
          </button>
          <input
            #fileInput
            type="file"
            accept=".json,application/json"
            class="hidden"
            data-testid="vault-backup-file"
            (change)="onFileSelected($event)"
          />
        </div>
        <p class="flex items-start gap-1.5 text-[11px] leading-4 text-muted-foreground">
          <svg lucideInfo [size]="13" class="mt-0.5 shrink-0"></svg>
          Restoring queues ciphertext into the sync outbox with conflict protection instead of
          overwriting newer items.
        </p>
      } @else {
        <p class="text-xs text-muted-foreground">
          Sign in to export or restore an encrypted backup.
        </p>
      }
    </section>
  `,
})
export class VaultBackupPanel {
  private readonly auth = inject(AuthService);
  private readonly backups = inject(VaultBackupService);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly user = this.auth.user;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected async exportBackup(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const { backup, json } = await this.backups.exportBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const stamp = backup.exportedAt.replace(/[-:.]/gu, '').slice(0, 15);
      anchor.href = url;
      anchor.download = `workdesk-${stamp}.workdesk-backup.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      this.notice.set(`Encrypted backup exported (${backup.items.length} ciphertext item(s)).`);
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected triggerImport(): void {
    this.fileInput()?.nativeElement.click();
  }

  protected async onFileSelected(event: Event): Promise<void> {
    const target = event.target;
    const file = target instanceof HTMLInputElement ? target.files?.[0] : undefined;
    if (file === undefined) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const text = await file.text();
      const result = await this.backups.importBackupText(text);
      this.notice.set(
        `Imported ${result.imported} ciphertext item(s) into the sync outbox${
          result.skipped > 0 ? `; skipped ${result.skipped} newer/existing item(s)` : ''
        }.`,
      );
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      if (target instanceof HTMLInputElement) target.value = '';
      this.busy.set(false);
    }
  }

  private describeError(error: unknown): string {
    if (error instanceof BackupValidationError) return error.message;
    if (error instanceof Error && error.message.length > 0) return error.message;
    return 'The encrypted backup operation failed.';
  }
}
