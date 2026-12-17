import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideCloudOff,
  LucideDownload,
  LucideExternalLink,
  LucideInfo,
  LucideLink,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideSave,
  LucideSearch,
  LucideStar,
  LucideStarOff,
  LucideTag,
  LucideTrash,
  LucideUpload,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { downloadTextFile } from '../../core/download';
import {
  exportLinksHtml as buildLinksHtml,
  exportLinksJson as buildLinksJson,
  parseLinksHtml,
  parseLinksJson,
  planLinkImport,
} from '../../core/link-bookmarks';
import { SyncEngineService } from '../../core/sync-engine.service';
import {
  InvalidUrlError,
  parseTagsInput,
  VaultItemsService,
  validateHttpUrl,
  type VaultItem,
} from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';

type LinkItem = VaultItem<'link'>;

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target.value;
  }
  return '';
}

@Component({
  selector: 'app-links-page',
  imports: [
    RouterLink,
    LucideCloudOff,
    LucideDownload,
    LucideExternalLink,
    LucideInfo,
    LucideLink,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideSave,
    LucideSearch,
    LucideStar,
    LucideStarOff,
    LucideTag,
    LucideTrash,
    LucideUpload,
    LucideX,
  ],
  templateUrl: './links.html',
})
export class LinksPage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly items = inject(VaultItemsService);
  protected readonly syncEngine = inject(SyncEngineService);
  private readonly importFileInput = viewChild<ElementRef<HTMLInputElement>>('linkImportFile');

  protected readonly query = signal('');
  protected readonly selectedTag = signal<string | null>(null);
  protected readonly favoritesOnly = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftTitle = signal('');
  protected readonly draftUrl = signal('');
  protected readonly draftDescription = signal('');
  protected readonly draftTags = signal('');
  protected readonly draftFavorite = signal(false);
  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly transferBusy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly urlError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly syncing = this.syncEngine.syncing;
  protected readonly pendingCount = this.items.pendingCount;

  protected readonly allTags = computed(() => {
    const tags = new Set<string>();
    for (const link of this.items.links()) for (const tag of link.payload.tags) tags.add(tag);
    return [...tags].sort((left, right) => left.localeCompare(right));
  });

  protected readonly filteredLinks = computed(() => {
    const query = this.query().trim().toLowerCase();
    const tag = this.selectedTag();
    const favoritesOnly = this.favoritesOnly();
    return [...this.items.links()]
      .filter((link) => {
        if (favoritesOnly && !link.payload.favorite) return false;
        if (tag !== null && !link.payload.tags.includes(tag)) return false;
        if (query.length === 0) return true;
        return (
          link.payload.title.toLowerCase().includes(query) ||
          link.payload.url.toLowerCase().includes(query) ||
          link.payload.description.toLowerCase().includes(query) ||
          link.payload.tags.some((candidate) => candidate.includes(query))
        );
      })
      .sort((left, right) => {
        if (left.payload.favorite !== right.payload.favorite) return left.payload.favorite ? -1 : 1;
        return right.payload.updatedAt.localeCompare(left.payload.updatedAt);
      });
  });

  protected readonly pendingDeleteLink = computed<LinkItem | null>(() => {
    const id = this.confirmDeleteId();
    if (id === null) return null;
    return this.items.links().find((link) => link.id === id) ?? null;
  });

  constructor() {
    void this.auth.initialize().then(() => this.reload());
  }

  protected reload(): Promise<void> {
    if (!this.items.canRead()) {
      this.items.clear();
      return Promise.resolve();
    }
    return this.items.refresh();
  }

  protected onQueryInput(event: Event): void {
    this.query.set(fieldValue(event));
  }

  protected toggleTag(tag: string): void {
    this.selectedTag.update((current) => (current === tag ? null : tag));
  }

  protected toggleFavoritesOnly(): void {
    this.favoritesOnly.update((value) => !value);
  }

  protected onTitleInput(event: Event): void {
    this.draftTitle.set(fieldValue(event));
  }

  protected onUrlInput(event: Event): void {
    this.draftUrl.set(fieldValue(event));
    this.urlError.set(null);
  }

  protected onDescriptionInput(event: Event): void {
    this.draftDescription.set(fieldValue(event));
  }

  protected onTagsInput(event: Event): void {
    this.draftTags.set(fieldValue(event));
  }

  protected onFavoriteChange(event: Event): void {
    const target = event.target;
    this.draftFavorite.set(target instanceof HTMLInputElement ? target.checked : false);
  }

  protected startNew(): void {
    this.editingId.set(null);
    this.draftTitle.set('');
    this.draftUrl.set('');
    this.draftDescription.set('');
    this.draftTags.set('');
    this.draftFavorite.set(false);
    this.urlError.set(null);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected editLink(link: LinkItem): void {
    this.editingId.set(link.id);
    this.draftTitle.set(link.payload.title);
    this.draftUrl.set(link.payload.url);
    this.draftDescription.set(link.payload.description);
    this.draftTags.set(link.payload.tags.join(', '));
    this.draftFavorite.set(link.payload.favorite);
    this.urlError.set(null);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelEdit(): void {
    this.startNew();
  }

  protected async saveLink(): Promise<void> {
    if (this.busy()) return;
    if (!this.items.canRead()) {
      this.localError.set('Unlock your synced vault to save links.');
      return;
    }
    const parsedUrl = validateHttpUrl(this.draftUrl());
    if (parsedUrl === null) {
      this.urlError.set('Enter a valid http:// or https:// URL. Other schemes are rejected.');
      return;
    }
    this.urlError.set(null);
    const title =
      this.draftTitle().trim().length === 0 ? parsedUrl.hostname : this.draftTitle().trim();
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const data = {
        title,
        url: parsedUrl.toString(),
        description: this.draftDescription().trim(),
        tags: parseTagsInput(this.draftTags()),
        favorite: this.draftFavorite(),
      };
      const editingId = this.editingId();
      if (editingId === null) {
        await this.items.createLink(data);
      } else {
        await this.items.updateLink(editingId, data);
      }
      this.startNew();
      this.notice.set('Bookmark encrypted locally and queued for sync.');
    } catch (error) {
      if (error instanceof InvalidUrlError) {
        this.urlError.set(error.message);
      } else {
        this.localError.set('Unable to encrypt and save the bookmark.');
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected async toggleFavorite(link: LinkItem): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.updateLink(link.id, {
        ...link.payload,
        favorite: !link.payload.favorite,
      });
    } catch {
      this.localError.set('Unable to update the bookmark.');
    } finally {
      this.busy.set(false);
    }
  }

  protected askDelete(id: string): void {
    this.confirmDeleteId.set(id);
  }

  protected cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  protected async deleteLink(link: LinkItem): Promise<void> {
    if (this.busy() || !this.items.canRead()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.items.deleteItem(link);
      if (this.editingId() === link.id) this.startNew();
      this.confirmDeleteId.set(null);
      this.notice.set('Bookmark tombstone queued for sync.');
    } catch {
      this.localError.set('Unable to delete the bookmark.');
    } finally {
      this.busy.set(false);
    }
  }

  protected exportLinksJson(): void {
    if (this.transferBusy()) return;
    const links = this.items.links().map((link) => link.payload);
    downloadTextFile('workdesk-links.json', buildLinksJson(links), 'application/json');
    this.notice.set(`Exported ${links.length} bookmark(s) as JSON.`);
  }

  protected exportLinksHtml(): void {
    if (this.transferBusy()) return;
    const links = this.items.links().map((link) => link.payload);
    downloadTextFile('workdesk-links.html', buildLinksHtml(links), 'text/html;charset=utf-8');
    this.notice.set(`Exported ${links.length} bookmark(s) as Netscape HTML.`);
  }

  protected triggerImport(): void {
    if (this.transferBusy()) return;
    this.importFileInput()?.nativeElement.click();
  }

  protected async onImportFileSelected(event: Event): Promise<void> {
    const target = event.target;
    const file = target instanceof HTMLInputElement ? target.files?.[0] : undefined;
    if (file === undefined) return;
    this.transferBusy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const text = await file.text();
      const lowerName = file.name.toLowerCase();
      const looksLikeHtml =
        lowerName.endsWith('.html') ||
        lowerName.endsWith('.htm') ||
        /<!doctype netscape-bookmark-file|<a\b[^>]*href=/iu.test(text.slice(0, 4000));
      const parsed = looksLikeHtml ? parseLinksHtml(text) : parseLinksJson(text);
      const existing = this.items.links().map((link) => ({ url: link.payload.url }));
      const plan = planLinkImport(existing, parsed.links);
      let created = 0;
      for (const link of plan.toCreate) {
        await this.items.createLink({
          title: link.title,
          url: link.url,
          description: link.description,
          tags: link.tags,
          favorite: link.favorite,
        });
        created += 1;
      }
      const rejected = parsed.rejected + plan.rejected;
      this.notice.set(
        `Imported ${created} bookmark(s); skipped ${plan.duplicates} duplicate(s) and ${rejected} invalid URL(s).`,
      );
    } catch (error) {
      this.localError.set(
        error instanceof Error && error.message.length > 0
          ? error.message
          : 'Unable to import bookmarks file.',
      );
    } finally {
      if (target instanceof HTMLInputElement) target.value = '';
      this.transferBusy.set(false);
    }
  }

  protected async syncNow(): Promise<void> {
    if (!this.items.canRead() || this.syncing()) return;
    await this.syncEngine.syncNow();
    await this.items.refresh();
  }
}
