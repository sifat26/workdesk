import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, type ShareMetadata } from '@workdesk/api-client';
import {
  LucideCloud,
  LucideCloudOff,
  LucideCopy,
  LucideDownload,
  LucideExternalLink,
  LucideInfo,
  LucideLoaderCircle,
  LucideLock,
  LucideQrCode,
  LucideRefreshCw,
  LucideRotateCcw,
  LucideShare2,
  LucideShieldCheck,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import { API_CLIENT } from '../core/api-client';
import { AuthService } from '../core/auth.service';
import { VaultSessionService } from '../core/vault-session.service';
import { sanitizeFilename } from '../core/download';
import {
  buildManagedShareUrl,
  decryptManagedShare,
  encryptManagedShare,
  MANAGED_SHARE_MIN_PASSPHRASE_LENGTH,
  ManagedShareError,
  type ManagedShareEncryptedPayload,
} from '../core/managed-share';
import {
  ManagedShareSessionStore,
  type ManagedShareSessionEntry,
} from '../core/managed-share-session.store';
import {
  buildSnapshotShareUrl,
  generateQrDataUrl,
  SnapshotShareError,
} from '../core/snapshot-share';

type ShareDialogTab = 'cloud' | 'offline';
type CloudExpiry = 'never' | '24h' | '7d' | '30d';

interface ActiveManagedShare {
  readonly slug: string;
  readonly fragmentKey: string;
  readonly hasPasscode: boolean;
  readonly expiresAt: string | null;
  readonly updatedAt: string;
  readonly url: string;
  readonly encrypted: ManagedShareEncryptedPayload;
}

interface ShareOperation {
  readonly epoch: number;
  readonly owner: string;
  readonly unlocked: boolean;
}

function expiryHours(value: CloudExpiry): number | undefined {
  switch (value) {
    case '24h':
      return 24;
    case '7d':
      return 168;
    case '30d':
      return 720;
    default:
      return undefined;
  }
}

function isCloudExpiry(value: string): value is CloudExpiry {
  return value === 'never' || value === '24h' || value === '7d' || value === '30d';
}

@Component({
  selector: 'app-snapshot-share-dialog',
  imports: [
    RouterLink,
    LucideCloud,
    LucideCloudOff,
    LucideCopy,
    LucideDownload,
    LucideExternalLink,
    LucideInfo,
    LucideLoaderCircle,
    LucideLock,
    LucideQrCode,
    LucideRefreshCw,
    LucideRotateCcw,
    LucideShare2,
    LucideShieldCheck,
    LucideTrash,
    LucideX,
  ],
  templateUrl: './snapshot-share-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
})
export class SnapshotShareDialog {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(API_CLIENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly managedShareSession = inject(ManagedShareSessionStore);

  readonly title = input.required<string>();
  readonly filename = input.required<string>();
  readonly markdown = input.required<string>();
  readonly language = input.required<string>();
  readonly documentId = input<string | null>(null);
  readonly closed = output<undefined>();

  protected readonly activeTab = signal<ShareDialogTab>('cloud');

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

  protected readonly cloudExpiry = signal<CloudExpiry>('never');
  protected readonly cloudUsePasscode = signal(false);
  protected readonly cloudPassphrase = signal('');
  protected readonly cloudAction = signal<'create' | 'sync' | 'revoke' | null>(null);
  protected readonly cloudBusy = computed(() => this.cloudAction() !== null);
  protected readonly cloudError = signal<string | null>(null);
  protected readonly cloudNotice = signal<string | null>(null);
  protected readonly cloudCopied = signal(false);
  protected readonly cloudQrDataUrl = signal<string | null>(null);
  protected readonly cloudQrUnavailable = signal(false);
  protected readonly activeLink = signal<ActiveManagedShare | null>(null);
  protected readonly shares = signal<readonly ShareMetadata[]>([]);
  protected readonly sharesLoading = signal(false);
  protected readonly sharesError = signal<string | null>(null);
  protected readonly revokingSlug = signal<string | null>(null);
  protected readonly cloudQrDownloadName = computed(
    () => `${sanitizeFilename(this.title(), 'shared-snapshot')}-managed-qr.png`,
  );

  private disposed = false;
  private epoch = 0;
  private listSequence = 0;
  private offlineSequence = 0;
  private observedIdentity: string | null = null;

  constructor() {
    const removeLock = this.vaultSession.onLock(() => this.clearSensitive());
    const removeSession = this.auth.onSessionCleared(() => this.clearSensitive());
    this.destroyRef.onDestroy(() => {
      this.disposed = true;
      this.clearSensitive();
      removeLock();
      removeSession();
    });
    effect(() => {
      const user = this.auth.user();
      const identity = `${this.auth.status()}:${user?.id}:${user?.deviceId}`;
      if (identity === this.observedIdentity) return;
      this.observedIdentity = identity;
      untracked(() => {
        this.clearSensitive();
        if (!this.disposed && this.auth.status() === 'authenticated') void this.loadShares();
      });
    });
    void this.auth.initialize().catch(() => undefined);
    effect(() => {
      this.currentPayload();
      untracked(() => this.invalidateLink());
    });
  }

  protected selectTab(tab: ShareDialogTab): void {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
    if (tab === 'cloud' && this.auth.status() === 'authenticated') {
      void this.loadShares();
    }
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
    if (this.disposed || this.busy()) return;
    const operation = this.operation();
    const passphrase = this.usePassword() ? this.passphrase() : undefined;
    if (passphrase !== undefined && [...passphrase].length < 12) {
      this.localError.set('Password must be at least 12 characters.');
      return;
    }
    this.busy.set(true);
    this.localError.set(null);
    this.copied.set(false);
    this.invalidateLink();
    const sequence = this.offlineSequence;
    try {
      const base =
        typeof globalThis.location !== 'undefined' && globalThis.location.origin.length > 0
          ? `${globalThis.location.origin}/share`
          : '/share';
      const url = await buildSnapshotShareUrl(this.currentPayload(), passphrase, base);
      if (!this.isCurrent(operation) || sequence !== this.offlineSequence) return;
      this.shareUrl.set(url);
      this.passphrase.set('');
      try {
        const qr = await generateQrDataUrl(url);
        if (
          !this.isCurrent(operation) ||
          sequence !== this.offlineSequence ||
          this.shareUrl() !== url
        )
          return;
        this.qrDataUrl.set(qr);
        this.qrUnavailable.set(false);
      } catch {
        if (
          !this.isCurrent(operation) ||
          sequence !== this.offlineSequence ||
          this.shareUrl() !== url
        )
          return;
        this.qrDataUrl.set(null);
        this.qrUnavailable.set(true);
      }
    } catch (error) {
      if (!this.isCurrent(operation) || sequence !== this.offlineSequence) return;
      this.localError.set(this.describeError(error));
    } finally {
      if (this.isCurrent(operation)) this.busy.set(false);
    }
  }

  protected async copyLink(): Promise<void> {
    const operation = this.operation();
    const url = this.shareUrl();
    if (url === null) return;
    this.localError.set(null);
    try {
      if (globalThis.navigator.clipboard === undefined)
        throw new Error('Clipboard is unavailable.');
      await globalThis.navigator.clipboard.writeText(url);
      if (!this.isCurrent(operation) || this.shareUrl() !== url) return;
      this.copied.set(true);
    } catch {
      if (!this.isCurrent(operation)) return;
      this.localError.set('Could not copy automatically. Select the link and copy it manually.');
    }
  }

  protected updateCloudExpiry(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLSelectElement && isCloudExpiry(target.value)) {
      this.cloudExpiry.set(target.value);
    }
  }

  protected toggleCloudPasscode(event: Event): void {
    const target = event.target;
    this.cloudUsePasscode.set(target instanceof HTMLInputElement && target.checked);
    if (!this.cloudUsePasscode()) this.cloudPassphrase.set('');
  }

  protected updateCloudPassphrase(event: Event): void {
    const target = event.target;
    this.cloudPassphrase.set(target instanceof HTMLInputElement ? target.value : '');
  }

  protected async generateCloud(): Promise<void> {
    if (this.disposed || this.cloudBusy()) return;
    const operation = this.operation();
    if (this.auth.status() !== 'authenticated') {
      this.cloudError.set('Sign in to create a managed cloud link.');
      return;
    }
    const passcode = this.cloudUsePasscode() ? this.cloudPassphrase() : undefined;
    if (passcode !== undefined && [...passcode].length < MANAGED_SHARE_MIN_PASSPHRASE_LENGTH) {
      this.cloudError.set(
        `Passcode must be at least ${MANAGED_SHARE_MIN_PASSPHRASE_LENGTH} characters.`,
      );
      return;
    }
    this.cloudAction.set('create');
    this.invalidateSharesRequest();
    this.cloudError.set(null);
    this.cloudNotice.set(null);
    this.cloudCopied.set(false);
    this.cloudQrDataUrl.set(null);
    this.cloudQrUnavailable.set(false);
    try {
      const encrypted = await encryptManagedShare(this.currentPayload(), passcode);
      if (!this.isCurrent(operation)) return;
      const hours = expiryHours(this.cloudExpiry());
      const metadata = await this.withCloudAuth(operation, (token) =>
        this.api.createShare(token, {
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          hasPasscode: encrypted.hasPasscode,
          algorithm: encrypted.algorithm,
          ...(hours === undefined ? {} : { expiresInHours: hours }),
        }),
      );
      if (!this.isCurrent(operation)) return;
      this.cloudPassphrase.set('');
      const url = buildManagedShareUrl(metadata.slug, encrypted.fragmentKey);
      this.activeLink.set({
        slug: metadata.slug,
        fragmentKey: encrypted.fragmentKey,
        hasPasscode: metadata.hasPasscode,
        expiresAt: metadata.expiresAt,
        updatedAt: metadata.updatedAt,
        url,
        encrypted,
      });
      this.rememberSessionEntry(
        metadata.slug,
        encrypted.fragmentKey,
        metadata.hasPasscode,
        encrypted,
      );
      this.shares.update((list) => [
        metadata,
        ...list.filter((share) => share.slug !== metadata.slug),
      ]);
      this.cloudNotice.set(
        'Managed short link created. Share the full link including the #k= fragment.',
      );
      await this.refreshCloudQr(url, operation);
    } catch (error) {
      if (!this.isCurrent(operation)) return;
      this.cloudError.set(
        this.describeCloudError(error, 'Could not create the managed short link.'),
      );
    } finally {
      if (this.isCurrent(operation)) this.cloudAction.set(null);
    }
  }

  protected async syncLatest(): Promise<void> {
    const operation = this.operation();
    const active = this.activeLink();
    if (this.disposed || active === null || this.cloudBusy()) return;
    if (this.auth.status() !== 'authenticated') {
      this.cloudError.set('Sign in to update a managed cloud link.');
      return;
    }
    // Preserve the active link's protection, independently of the new-link toggle.
    const passcode = active.hasPasscode ? this.cloudPassphrase() : undefined;
    if (passcode !== undefined && [...passcode].length < MANAGED_SHARE_MIN_PASSPHRASE_LENGTH) {
      this.cloudError.set(
        `Passcode must be at least ${MANAGED_SHARE_MIN_PASSPHRASE_LENGTH} characters.`,
      );
      return;
    }
    this.cloudAction.set('sync');
    this.invalidateSharesRequest();
    this.cloudError.set(null);
    this.cloudNotice.set(null);
    this.cloudCopied.set(false);
    try {
      if (active.hasPasscode)
        await decryptManagedShare(active.encrypted, active.fragmentKey, passcode);
      if (!this.isCurrent(operation)) return;
      const encrypted = await encryptManagedShare(
        this.currentPayload(),
        passcode,
        active.fragmentKey,
      );
      if (!this.isCurrent(operation)) return;
      const metadata = await this.withCloudAuth(operation, (token) =>
        this.api.updateShare(token, active.slug, {
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          hasPasscode: encrypted.hasPasscode,
          algorithm: encrypted.algorithm,
        }),
      );
      if (!this.isCurrent(operation)) return;
      this.cloudPassphrase.set('');
      const url = buildManagedShareUrl(metadata.slug, active.fragmentKey);
      this.activeLink.set({
        slug: metadata.slug,
        fragmentKey: active.fragmentKey,
        hasPasscode: metadata.hasPasscode,
        expiresAt: metadata.expiresAt,
        updatedAt: metadata.updatedAt,
        url,
        encrypted,
      });
      this.rememberSessionEntry(metadata.slug, active.fragmentKey, metadata.hasPasscode, encrypted);
      this.shares.update((list) =>
        list.map((share) => (share.slug === metadata.slug ? metadata : share)),
      );
      this.cloudNotice.set('Shared copy updated. The existing link now opens the latest edits.');
    } catch (error) {
      if (!this.isCurrent(operation)) return;
      this.cloudError.set(this.describeCloudError(error, 'Could not update the shared copy.'));
    } finally {
      if (this.isCurrent(operation)) this.cloudAction.set(null);
    }
  }

  protected async revokeActive(): Promise<void> {
    const active = this.activeLink();
    if (active === null) return;
    await this.revokeShare(active.slug);
  }

  protected async revokeShare(slug: string): Promise<void> {
    if (this.disposed || this.cloudBusy()) return;
    const operation = this.operation();
    if (this.auth.status() !== 'authenticated') {
      this.sharesError.set('Sign in to revoke managed shares.');
      return;
    }
    this.cloudAction.set('revoke');
    this.invalidateSharesRequest();
    this.revokingSlug.set(slug);
    this.cloudError.set(null);
    this.sharesError.set(null);
    this.cloudNotice.set(null);
    this.cloudCopied.set(false);
    try {
      await this.withCloudAuth(operation, (token) => this.api.deleteShare(token, slug));
      if (!this.isCurrent(operation)) return;
      this.managedShareSession.forget(slug);
      this.shares.update((list) => list.filter((share) => share.slug !== slug));
      if (this.activeLink()?.slug === slug) {
        this.activeLink.set(null);
        this.cloudQrDataUrl.set(null);
        this.cloudQrUnavailable.set(false);
        this.cloudPassphrase.set('');
      }
      this.cloudNotice.set('Managed share revoked. The link no longer works.');
    } catch (error) {
      if (!this.isCurrent(operation)) return;
      const message = this.describeCloudError(error, 'Could not revoke that share. Try again.');
      if (this.activeLink()?.slug === slug) this.cloudError.set(message);
      else this.sharesError.set(message);
    } finally {
      if (this.isCurrent(operation)) {
        this.revokingSlug.set(null);
        this.cloudAction.set(null);
      }
    }
  }

  protected async loadShares(): Promise<void> {
    if (this.disposed || this.sharesLoading() || this.cloudBusy()) return;
    const operation = this.operation();
    const sequence = ++this.listSequence;
    if (this.auth.status() !== 'authenticated') {
      this.shares.set([]);
      return;
    }
    this.sharesLoading.set(true);
    this.sharesError.set(null);
    try {
      const list = await this.withCloudAuth(operation, (token) => this.api.listShares(token));
      if (!this.isCurrent(operation) || sequence !== this.listSequence) return;
      const nextShares = Array.isArray(list) ? [...list] : [];
      this.shares.set(nextShares);
      for (const [slug] of this.managedShareSession.list()) {
        if (!nextShares.some((share) => share.slug === slug)) {
          this.managedShareSession.forget(slug);
        }
      }
      const active = this.activeLink();
      if (active !== null && !nextShares.some((share) => share.slug === active.slug)) {
        this.managedShareSession.forget(active.slug);
        this.activeLink.set(null);
        this.cloudQrDataUrl.set(null);
        this.cloudPassphrase.set('');
      } else if (active === null) {
        const restored = this.restoreSessionLink(nextShares);
        if (restored !== null) {
          this.activeLink.set(restored);
          void this.refreshCloudQr(restored.url, operation);
        }
      }
    } catch (error) {
      if (!this.isCurrent(operation) || sequence !== this.listSequence) return;
      this.sharesError.set(
        this.describeCloudError(error, 'Could not load your active shares. Try again.'),
      );
    } finally {
      if (this.isCurrent(operation) && sequence === this.listSequence)
        this.sharesLoading.set(false);
    }
  }

  protected async copyCloudLink(): Promise<void> {
    const operation = this.operation();
    const active = this.activeLink();
    if (active === null) return;
    this.cloudError.set(null);
    try {
      if (globalThis.navigator.clipboard === undefined)
        throw new Error('Clipboard is unavailable.');
      await globalThis.navigator.clipboard.writeText(active.url);
      if (!this.isCurrent(operation) || this.activeLink() !== active) return;
      this.cloudCopied.set(true);
    } catch {
      if (!this.isCurrent(operation)) return;
      this.cloudError.set('Could not copy automatically. Select the link and copy it manually.');
    }
  }

  protected formatTimestamp(value: string | null): string {
    if (value === null) return 'Never';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString();
  }

  protected formatExpiry(value: string | null): string {
    return value === null ? 'Never expires' : `Expires ${this.formatTimestamp(value)}`;
  }

  protected close(): void {
    this.disposed = true;
    this.clearSensitive();
    this.closed.emit(undefined);
  }

  private currentPayload() {
    return {
      title: this.title().trim() || 'Shared note',
      filename: this.filename().trim() || 'note.md',
      markdown: this.markdown(),
      language: this.language() || 'markdown',
    };
  }

  private async refreshCloudQr(url: string, operation: ShareOperation): Promise<void> {
    try {
      const qr = await generateQrDataUrl(url);
      if (!this.isCurrent(operation) || this.activeLink()?.url !== url) return;
      this.cloudQrDataUrl.set(qr);
      this.cloudQrUnavailable.set(false);
    } catch {
      if (!this.isCurrent(operation) || this.activeLink()?.url !== url) return;
      this.cloudQrDataUrl.set(null);
      this.cloudQrUnavailable.set(true);
    }
  }

  private invalidateLink(): void {
    this.offlineSequence += 1;
    this.shareUrl.set(null);
    this.qrDataUrl.set(null);
    this.qrUnavailable.set(false);
    this.copied.set(false);
  }

  private rememberSessionEntry(
    slug: string,
    fragmentKey: string,
    hasPasscode: boolean,
    encrypted: ManagedShareEncryptedPayload,
  ): void {
    const payload = this.currentPayload();
    this.managedShareSession.remember(slug, {
      fragmentKey,
      hasPasscode,
      encrypted,
      documentId: this.documentId(),
      filename: payload.filename,
      title: payload.title,
    });
  }

  private restoreSessionLink(shares: readonly ShareMetadata[]): ActiveManagedShare | null {
    const documentId = this.documentId();
    if (documentId === null) return null;
    const sharesBySlug = new Map(shares.map((share) => [share.slug, share]));
    const candidates: { share: ShareMetadata; entry: ManagedShareSessionEntry }[] = [];
    for (const [slug, entry] of this.managedShareSession.list()) {
      const share = sharesBySlug.get(slug);
      if (share === undefined) continue;
      if (entry.hasPasscode !== share.hasPasscode) {
        this.managedShareSession.forget(slug);
        continue;
      }
      if (entry.documentId !== documentId) continue;
      candidates.push({ share, entry });
    }
    if (candidates.length === 0) return null;
    candidates.sort((left, right) => right.share.updatedAt.localeCompare(left.share.updatedAt));
    const selected = candidates[0];
    if (selected === undefined) return null;
    return {
      slug: selected.share.slug,
      fragmentKey: selected.entry.fragmentKey,
      hasPasscode: selected.share.hasPasscode,
      expiresAt: selected.share.expiresAt,
      updatedAt: selected.share.updatedAt,
      url: buildManagedShareUrl(selected.share.slug, selected.entry.fragmentKey),
      encrypted: selected.entry.encrypted,
    };
  }

  private clearSensitive(): void {
    this.epoch += 1;
    this.invalidateSharesRequest();
    this.busy.set(false);
    this.cloudAction.set(null);
    this.revokingSlug.set(null);
    this.localError.set(null);
    this.passphrase.set('');
    this.invalidateLink();
    this.cloudPassphrase.set('');
    this.activeLink.set(null);
    this.cloudQrDataUrl.set(null);
    this.cloudQrUnavailable.set(false);
    this.cloudCopied.set(false);
    this.cloudError.set(null);
    this.cloudNotice.set(null);
    this.shares.set([]);
    this.sharesError.set(null);
  }

  private operation(): ShareOperation {
    const user = this.auth.user();
    return {
      epoch: this.epoch,
      owner: `${this.auth.status()}:${user?.id}:${user?.deviceId}`,
      unlocked: this.vaultSession.unlocked(),
    };
  }

  private isCurrent(operation: ShareOperation): boolean {
    const current = this.operation();
    return (
      !this.disposed &&
      operation.epoch === current.epoch &&
      operation.owner === current.owner &&
      operation.unlocked === current.unlocked
    );
  }

  private withCloudAuth<T>(
    operation: ShareOperation,
    request: (token: string) => Promise<T>,
  ): Promise<T> {
    return this.auth.withAuth((token) => {
      if (!this.isCurrent(operation) || this.auth.status() !== 'authenticated')
        throw new Error('Share session changed.');
      return request(token);
    });
  }

  private invalidateSharesRequest(): void {
    this.listSequence += 1;
    this.sharesLoading.set(false);
  }

  private describeError(error: unknown): string {
    if (error instanceof SnapshotShareError) return error.message;
    return 'Could not create the offline snapshot link.';
  }

  private describeCloudError(error: unknown, fallback: string): string {
    if (error instanceof ManagedShareError) return error.message;
    if (error instanceof ApiError) {
      if (error.status === 401) return 'Your session expired. Sign in again.';
      if (error.status === 403) return 'You do not have permission to manage this share.';
      if (error.status === 404) return 'This share link no longer exists or was already revoked.';
      if (error.status === 409) return 'The share could not be updated. Reload and try again.';
      if (error.status === 413) return 'The encrypted share is too large for the server.';
      if (error.status === 429) return 'Too many share requests. Wait a moment and try again.';
      if (error.status >= 500)
        return 'The share service is temporarily unavailable. Try again later.';
      return 'The share request was rejected. Check the link settings and try again.';
    }
    return fallback;
  }
}
