import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  LucideCheck,
  LucideClipboard,
  LucideClipboardPaste,
  LucideClock,
  LucideCopy,
  LucideEraser,
  LucideInfo,
  LucidePin,
  LucidePinOff,
  LucidePlus,
  LucideSearch,
  LucideShieldCheck,
  LucideStar,
  LucideStarOff,
  LucideTag,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import {
  ClipboardManagerService,
  type ClipboardEntry,
  type ClipboardEntryKind,
  type ClipboardExpiry,
} from '../../core/clipboard-manager.service';
import { VaultSessionService } from '../../core/vault-session.service';

type KindFilter = 'all' | ClipboardEntryKind;

const KIND_FILTERS: readonly { readonly id: KindFilter; readonly label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'text', label: 'Text' },
  { id: 'code', label: 'Code' },
  { id: 'link', label: 'Link' },
  { id: 'sensitive', label: 'Sensitive' },
];

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target.value;
  }
  return '';
}

@Component({
  selector: 'app-clipboard-page',
  host: { '(document:keydown.escape)': 'cancelClearAll()' },
  imports: [
    LucideCheck,
    LucideClipboard,
    LucideClipboardPaste,
    LucideClock,
    LucideCopy,
    LucideEraser,
    LucideInfo,
    LucidePin,
    LucidePinOff,
    LucidePlus,
    LucideSearch,
    LucideShieldCheck,
    LucideStar,
    LucideStarOff,
    LucideTag,
    LucideTrash,
    LucideX,
  ],
  templateUrl: './clipboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClipboardPage {
  private readonly manager = inject(ClipboardManagerService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly kindFilters = KIND_FILTERS;
  protected readonly entries = this.manager.entries;
  protected readonly expiry = this.manager.expiry;
  protected readonly clipboardCountdown = this.vaultSession.clipboardCountdown;
  protected readonly clipboardLabel = this.vaultSession.clipboardLabel;

  protected readonly captureInput = signal('');
  protected readonly pendingSensitive = signal<string | null>(null);
  protected readonly kindFilter = signal<KindFilter>('all');
  protected readonly favoritesOnly = signal(false);
  protected readonly query = signal('');
  protected readonly tagDrafts = signal<Record<string, string>>({});
  protected readonly confirmClear = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly localError = signal<string | null>(null);
  protected readonly nowTick = signal(Date.now());

  protected readonly filteredEntries = computed(() => {
    const now = this.nowTick();
    const kind = this.kindFilter();
    const favoritesOnly = this.favoritesOnly();
    const query = this.query().trim().toLowerCase();
    return [...this.entries()]
      .filter((entry) => entry.expiresAt === null || entry.expiresAt > now)
      .filter((entry) => {
        if (kind !== 'all' && entry.kind !== kind) return false;
        if (favoritesOnly && !entry.favorite) return false;
        if (query.length === 0) return true;
        return (
          entry.text.toLowerCase().includes(query) || entry.tags.some((tag) => tag.includes(query))
        );
      })
      .sort((left, right) => {
        if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
        return right.createdAt - left.createdAt;
      });
  });

  constructor() {
    const timer = globalThis.setInterval(() => {
      this.manager.pruneExpired();
      this.nowTick.set(Date.now());
    }, 30_000);
    this.destroyRef.onDestroy(() => {
      globalThis.clearInterval(timer);
    });
  }

  protected kindLabel(kind: ClipboardEntryKind): string {
    switch (kind) {
      case 'text':
        return 'Text';
      case 'code':
        return 'Code';
      case 'link':
        return 'Link';
      case 'sensitive':
        return 'Sensitive';
    }
  }

  protected onCaptureInput(event: Event): void {
    this.captureInput.set(fieldValue(event));
  }

  protected onCapturePaste(event: ClipboardEvent): void {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') ?? '';
    this.captureText(text);
  }

  protected addFromBox(): void {
    this.captureText(this.captureInput());
  }

  protected async pasteFromClipboard(): Promise<void> {
    this.localError.set(null);
    this.notice.set(null);
    if (typeof navigator === 'undefined' || navigator.clipboard?.readText === undefined) {
      this.localError.set('Clipboard read is not available in this browser context.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      this.captureText(text);
    } catch {
      this.localError.set('Unable to read the clipboard. Check browser permissions.');
    }
  }

  protected confirmSensitive(): void {
    const pending = this.pendingSensitive();
    if (pending === null) return;
    const result = this.manager.addEntry(pending, { allowSensitive: true });
    if (result.added) {
      this.pendingSensitive.set(null);
      this.captureInput.set('');
      this.localError.set(null);
      this.notice.set('Sensitive clip captured explicitly.');
    }
  }

  protected dismissSensitive(): void {
    this.pendingSensitive.set(null);
    this.manager.clearWarning();
  }

  protected onQueryInput(event: Event): void {
    this.query.set(fieldValue(event));
  }

  protected setKindFilter(kind: KindFilter): void {
    this.kindFilter.set(kind);
  }

  protected toggleFavoritesOnly(): void {
    this.favoritesOnly.update((value) => !value);
  }

  protected onExpiryChange(event: Event): void {
    const value = fieldValue(event);
    const expiry: ClipboardExpiry = value === '1h' || value === 'session' ? value : '15m';
    this.manager.setExpiry(expiry);
    this.notice.set(
      expiry === 'session'
        ? 'New clips expire on session end.'
        : `New clips expire after ${expiry}.`,
    );
  }

  protected async copyEntry(entry: ClipboardEntry): Promise<void> {
    const copied = await this.vaultSession.copySecret(entry.text, `${entry.kind} clip`);
    if (!copied) this.localError.set('Clipboard access is unavailable in this browser context.');
  }

  protected togglePin(id: string): void {
    this.manager.togglePin(id);
  }

  protected toggleFavorite(id: string): void {
    this.manager.toggleFavorite(id);
  }

  protected removeEntry(id: string): void {
    this.manager.removeEntry(id);
  }

  protected askClearAll(): void {
    this.confirmClear.set(true);
  }

  protected cancelClearAll(): void {
    this.confirmClear.set(false);
  }

  protected clearAll(): void {
    this.manager.clearAll();
    this.confirmClear.set(false);
    this.pendingSensitive.set(null);
    this.notice.set('Clipboard history cleared.');
  }

  protected tagValue(id: string): string {
    return this.tagDrafts()[id] ?? '';
  }

  protected onTagDraftInput(id: string, event: Event): void {
    const value = fieldValue(event);
    this.tagDrafts.update((current) => ({ ...current, [id]: value }));
  }

  protected addTag(entry: ClipboardEntry): void {
    const tag = this.tagValue(entry.id);
    if (tag.trim().length === 0) return;
    this.manager.addTag(entry.id, tag);
    this.tagDrafts.update((current) => ({ ...current, [entry.id]: '' }));
  }

  protected removeTag(id: string, tag: string): void {
    this.manager.removeTag(id, tag);
  }

  protected expiryLabel(entry: ClipboardEntry): string {
    if (entry.expiresAt === null) return 'Expires on session end';
    const remaining = entry.expiresAt - this.nowTick();
    if (remaining <= 0) return 'Expired';
    const minutes = Math.ceil(remaining / 60_000);
    return minutes <= 1 ? 'Expires in under 1 min' : `Expires in ${minutes} min`;
  }

  private captureText(text: string): void {
    const result = this.manager.addEntry(text);
    if (result.added) {
      this.captureInput.set('');
      this.pendingSensitive.set(null);
      this.localError.set(null);
      this.notice.set(`Captured ${result.kind} clip.`);
      return;
    }
    if (result.sensitive) {
      this.pendingSensitive.set(text);
      this.localError.set(null);
      this.notice.set(null);
      return;
    }
    this.localError.set(result.warning ?? 'Unable to capture clip.');
  }
}
