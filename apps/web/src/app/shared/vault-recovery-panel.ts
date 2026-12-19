import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { downloadTextFile, sanitizeFilename } from '../core/download';
import { formatRecoveryKitText } from '../core/recovery-key';
import { VaultSessionService } from '../core/vault-session.service';

@Component({
  selector: 'app-vault-recovery-panel',
  imports: [RouterLink],
  templateUrl: './vault-recovery-panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VaultRecoveryPanel {
  private readonly auth = inject(AuthService);
  private readonly vault = inject(VaultSessionService);
  private readonly destroyRef = inject(DestroyRef);
  private version = 0;

  protected readonly user = this.auth.user;
  protected readonly unlocked = this.vault.unlocked;
  protected readonly configured = this.vault.hasRecoveryKey;
  protected readonly pending = signal(false);
  protected readonly busy = computed(() => this.pending() || this.vault.busy());
  protected readonly confirmRotation = signal(false);
  protected readonly generated = signal<{
    readonly key: string;
    readonly email: string;
    readonly userId: string;
    readonly createdAt: string;
  } | null>(null);
  protected readonly localError = signal<string | null>(null);
  protected readonly error = computed(() => this.localError() ?? this.vault.error());
  protected readonly notice = signal<string | null>(null);

  constructor() {
    const unsubscribe = this.vault.onLock(() => this.clear());
    this.destroyRef.onDestroy(() => {
      unsubscribe();
      this.clear();
    });
  }

  protected requestGenerate(): void {
    if (this.busy() || !this.unlocked() || this.user() === null) return;
    if (this.configured()) {
      this.confirmRotation.set(true);
    } else {
      void this.generate();
    }
  }

  protected cancelRotation(): void {
    this.confirmRotation.set(false);
  }

  protected async generate(): Promise<void> {
    const user = this.user();
    if (this.busy() || !this.unlocked() || user === null || this.destroyRef.destroyed) return;
    const version = ++this.version;
    this.generated.set(null);
    this.confirmRotation.set(false);
    this.localError.set(null);
    this.notice.set(null);
    this.pending.set(true);
    try {
      const key = await this.vault.generateRecoveryKey();
      if (!this.isCurrent(version, user.id)) return;
      if (key !== null) {
        this.generated.set({
          key,
          email: user.email,
          userId: user.id,
          createdAt: new Date().toISOString(),
        });
      }
    } catch {
      if (this.isCurrent(version, user.id)) {
        this.localError.set('Unable to generate a recovery key. Please try again.');
      }
    } finally {
      if (version === this.version) this.pending.set(false);
    }
  }

  protected hideKey(): void {
    this.clear();
  }

  protected async copyKey(): Promise<void> {
    const generated = this.generated();
    const version = this.version;
    if (generated === null || !this.isCurrent(version, generated.userId)) return;
    this.localError.set(null);
    this.notice.set(null);
    const copied = await this.vault.copySecret(generated.key, 'recovery key');
    if (!this.isCurrent(version, generated.userId)) return;
    if (copied) {
      this.notice.set(
        'Recovery key copied. Clipboard clears after 20 seconds, best effort while this tab is focused.',
      );
    } else {
      this.localError.set('Clipboard access is unavailable. Download the Recovery Kit instead.');
    }
  }

  protected downloadKit(): void {
    const generated = this.generated();
    if (generated === null || !this.isCurrent(this.version, generated.userId)) return;
    this.localError.set(null);
    try {
      const filename = sanitizeFilename(
        `workdesk-recovery-kit-${generated.createdAt.slice(0, 10)}`,
      );
      downloadTextFile(
        `${filename}.txt`,
        formatRecoveryKitText(generated.email, generated.key, generated.createdAt),
      );
      this.notice.set('Recovery Kit download requested. Store this plaintext file somewhere safe.');
    } catch {
      this.localError.set('Unable to download the Recovery Kit. Copy the key before hiding it.');
    }
  }

  private isCurrent(version: number, userId: string): boolean {
    return (
      !this.destroyRef.destroyed &&
      version === this.version &&
      this.unlocked() &&
      this.user()?.id === userId
    );
  }

  private clear(): void {
    this.version += 1;
    this.generated.set(null);
    this.pending.set(false);
    this.confirmRotation.set(false);
    this.localError.set(null);
    this.notice.set(null);
  }
}
