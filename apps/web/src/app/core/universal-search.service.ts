import { computed, inject, Injectable } from '@angular/core';
import { AuthService } from './auth.service';
import {
  AutofillProfilesService,
  autofillCategoryLabel,
  type AutofillProfile,
} from './autofill-profiles.service';
import { NAV_ITEMS, type NavIconName } from './navigation';
import { VaultItemsService, type VaultItem } from './vault-items.service';
import { secretKindLabel, VaultSecretsService, type VaultSecret } from './vault-secrets.service';
import { VaultSessionService } from './vault-session.service';

export const UNIVERSAL_SEARCH_GROUPS = [
  'Pages',
  'Notes',
  'Links',
  'Tasks',
  'Vault',
  'Autofill',
] as const;

export type UniversalSearchGroup = (typeof UNIVERSAL_SEARCH_GROUPS)[number];

export const UNIVERSAL_SEARCH_LIMIT_PER_GROUP = 5;

export interface UniversalSearchResult {
  readonly key: string;
  readonly group: UniversalSearchGroup;
  readonly title: string;
  readonly subtitle: string;
  readonly path: string;
  readonly icon?: NavIconName;
}

export interface UniversalSearchSources {
  readonly canSearchContent: boolean;
  readonly notes: readonly VaultItem<'note'>[];
  readonly links: readonly VaultItem<'link'>[];
  readonly tasks: readonly VaultItem<'task'>[];
  readonly secrets: readonly VaultSecret[];
  readonly profiles: readonly AutofillProfile[];
}

export interface UniversalSearchGroupResults {
  readonly group: UniversalSearchGroup;
  readonly items: readonly UniversalSearchResult[];
}

export function emptyUniversalSearchSources(): UniversalSearchSources {
  return {
    canSearchContent: false,
    notes: [],
    links: [],
    tasks: [],
    secrets: [],
    profiles: [],
  };
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function matchesTokens(haystack: string, query: string): boolean {
  const normalizedHaystack = normalize(haystack);
  return query
    .split(/\s+/u)
    .filter((token) => token.length > 0)
    .every((token) => normalizedHaystack.includes(token));
}

function compactText(value: string): string {
  return value.replace(/\s+/gu, ' ').trim();
}

function excerpt(value: string, query: string, maxLength = 100): string {
  const text = compactText(value);
  if (text.length <= maxLength) return text;
  const index = text.toLowerCase().indexOf(query);
  const start = index <= 0 ? 0 : Math.max(0, index - 32);
  const slice = text.slice(start, start + maxLength);
  return `${start > 0 ? '…' : ''}${slice}${start + maxLength < text.length ? '…' : ''}`;
}

function itemPath(route: string, id: string): string {
  return `${route}?item=${encodeURIComponent(id)}`;
}

function tagText(tags: readonly string[]): string {
  return tags.map((tag) => `#${tag}`).join(' ');
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function pageResults(query: string, limitPerGroup: number): UniversalSearchResult[] {
  const matching = NAV_ITEMS.filter((item) =>
    query.length === 0
      ? true
      : matchesTokens(`${item.label} ${item.description} ${item.path}`, query),
  );
  const limited = query.length === 0 ? matching : matching.slice(0, limitPerGroup);
  return limited.map((item) => ({
    key: `page:${item.path}`,
    group: 'Pages',
    title: item.label,
    subtitle: item.description,
    path: item.path,
    icon: item.icon,
  }));
}

function noteResults(
  notes: readonly VaultItem<'note'>[],
  query: string,
  limit: number,
): UniversalSearchResult[] {
  return notes
    .filter((note) =>
      matchesTokens(
        `${note.payload.title} ${note.payload.tags.join(' ')} ${note.payload.markdown}`,
        query,
      ),
    )
    .sort((left, right) => right.payload.updatedAt.localeCompare(left.payload.updatedAt))
    .slice(0, limit)
    .map((note) => {
      const markdown = compactText(note.payload.markdown);
      const titleMatch = matchesTokens(note.payload.title, query);
      const tags = tagText(note.payload.tags);
      const subtitle =
        !titleMatch && markdown.length > 0
          ? excerpt(markdown, query)
          : tags || excerpt(markdown, query);
      return {
        key: `note:${note.id}`,
        group: 'Notes',
        title: note.payload.title || 'Untitled note',
        subtitle,
        path: itemPath('/knowledge', note.id),
      };
    });
}

function linkResults(
  links: readonly VaultItem<'link'>[],
  query: string,
  limit: number,
): UniversalSearchResult[] {
  return links
    .map((link) => ({ link, hostname: safeHostname(link.payload.url) }))
    .filter(({ link, hostname }) =>
      matchesTokens(
        `${link.payload.title} ${hostname} ${link.payload.collection ?? ''} ${link.payload.tags.join(' ')}`,
        query,
      ),
    )
    .sort((left, right) => right.link.payload.updatedAt.localeCompare(left.link.payload.updatedAt))
    .slice(0, limit)
    .map(({ link, hostname }) => {
      const collection = link.payload.collection?.trim() ?? '';
      const tags = tagText(link.payload.tags);
      const subtitle = [hostname, collection, tags].filter((part) => part.length > 0).join(' · ');
      return {
        key: `link:${link.id}`,
        group: 'Links',
        title: link.payload.title || hostname || 'Saved link',
        subtitle: subtitle || 'Saved link',
        path: itemPath('/links', link.id),
      };
    });
}

function taskResults(
  tasks: readonly VaultItem<'task'>[],
  query: string,
  limit: number,
): UniversalSearchResult[] {
  return tasks
    .filter((task) =>
      matchesTokens(
        `${task.payload.title} ${task.payload.project} ${task.payload.tags.join(' ')}`,
        query,
      ),
    )
    .sort((left, right) => right.payload.updatedAt.localeCompare(left.payload.updatedAt))
    .slice(0, limit)
    .map((task) => {
      const project = task.payload.project.trim();
      const tags = tagText(task.payload.tags);
      return {
        key: `task:${task.id}`,
        group: 'Tasks',
        title: task.payload.title || 'Untitled task',
        subtitle: [project, tags].filter((part) => part.length > 0).join(' · ') || 'Task',
        path: itemPath('/tasks', task.id),
      };
    });
}

function secretMetadata(secret: VaultSecret): {
  readonly username: string;
  readonly provider: string;
} {
  const payload = secret.payload;
  if ('username' in payload) {
    return { username: payload.username.trim(), provider: '' };
  }
  if ('provider' in payload) {
    return { username: '', provider: payload.provider.trim() };
  }
  return { username: '', provider: '' };
}

function vaultResults(
  secrets: readonly VaultSecret[],
  query: string,
  limit: number,
): UniversalSearchResult[] {
  return secrets
    .map((secret) => {
      const metadata = secretMetadata(secret);
      const kindLabel = secretKindLabel(secret.payload.kind);
      // Only title, kind, username/provider and tags are searchable/displayable.
      // Passwords, API keys, private keys, recovery codes, notes and custom fields never enter.
      const haystack = [
        secret.payload.title,
        kindLabel,
        secret.payload.kind.replace(/_/gu, ' '),
        metadata.username,
        metadata.provider,
        secret.payload.tags.join(' '),
      ].join(' ');
      return { secret, metadata, kindLabel, haystack };
    })
    .filter(({ haystack }) => matchesTokens(haystack, query))
    .sort((left, right) => right.secret.updatedAt.localeCompare(left.secret.updatedAt))
    .slice(0, limit)
    .map(({ secret, metadata, kindLabel }) => {
      const identity = metadata.username || metadata.provider;
      const tags = tagText(secret.payload.tags);
      const subtitle = [kindLabel, identity, tags].filter((part) => part.length > 0).join(' · ');
      return {
        key: `vault:${secret.id}`,
        group: 'Vault',
        title: secret.payload.title || 'Untitled secret',
        subtitle,
        path: itemPath('/vault', secret.id),
      };
    });
}

function autofillResults(
  profiles: UniversalSearchSources['profiles'],
  query: string,
  limit: number,
): UniversalSearchResult[] {
  return profiles
    .map((profile) => ({
      profile,
      category: autofillCategoryLabel(profile.category),
      label: profile.label.trim() || 'Untitled profile',
    }))
    .filter(({ category, label, profile }) =>
      matchesTokens(`${label} ${category} ${profile.category}`, query),
    )
    .sort((left, right) => right.profile.updatedAt.localeCompare(left.profile.updatedAt))
    .slice(0, limit)
    .map(({ profile, category, label }) => ({
      key: `autofill:${profile.id}`,
      group: 'Autofill',
      title: label,
      subtitle: category,
      path: itemPath('/autofill', profile.id),
    }));
}

export function searchWorkspace(
  query: string,
  sources: UniversalSearchSources,
  limitPerGroup: number = UNIVERSAL_SEARCH_LIMIT_PER_GROUP,
): UniversalSearchResult[] {
  const needle = normalize(query);
  const limit = Number.isFinite(limitPerGroup)
    ? Math.max(1, Math.min(20, Math.floor(limitPerGroup)))
    : UNIVERSAL_SEARCH_LIMIT_PER_GROUP;
  const pages = pageResults(needle, limit);
  if (!sources.canSearchContent || needle.length === 0) return pages;
  return [
    ...pages,
    ...noteResults(sources.notes, needle, limit),
    ...linkResults(sources.links, needle, limit),
    ...taskResults(sources.tasks, needle, limit),
    ...vaultResults(sources.secrets, needle, limit),
    ...autofillResults(sources.profiles, needle, limit),
  ];
}

export function groupSearchResults(
  results: readonly UniversalSearchResult[],
): UniversalSearchGroupResults[] {
  return UNIVERSAL_SEARCH_GROUPS.map((group) => ({
    group,
    items: results.filter((result) => result.group === group),
  })).filter((entry) => entry.items.length > 0);
}

@Injectable({ providedIn: 'root' })
export class UniversalSearchService {
  private readonly auth = inject(AuthService, { optional: true });
  private readonly vaultSession = inject(VaultSessionService, { optional: true });
  private readonly items = inject(VaultItemsService, { optional: true });
  private readonly secrets = inject(VaultSecretsService, { optional: true });
  private readonly profiles = inject(AutofillProfilesService, { optional: true });
  private refreshPromise: Promise<void> | null = null;

  readonly canSearchContent = computed(
    () =>
      this.auth?.status() === 'authenticated' &&
      this.auth?.user() !== null &&
      this.vaultSession?.unlocked() === true,
  );

  readonly sources = computed<UniversalSearchSources>(() => {
    if (!this.canSearchContent()) return emptyUniversalSearchSources();
    return {
      canSearchContent: true,
      notes: this.items?.notes() ?? [],
      links: this.items?.links() ?? [],
      tasks: this.items?.tasks() ?? [],
      secrets: this.secrets?.secrets() ?? [],
      profiles: this.profiles?.profiles() ?? [],
    };
  });

  search(query: string): UniversalSearchResult[] {
    return searchWorkspace(query, this.sources());
  }

  refresh(): Promise<void> {
    if (this.refreshPromise !== null) return this.refreshPromise;
    this.refreshPromise = this.performRefresh().finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  private async performRefresh(): Promise<void> {
    const auth = this.auth;
    if (auth === null) return;
    if (auth.status() === 'loading') {
      try {
        await auth.initialize();
      } catch {
        return;
      }
    }
    if (!this.canSearchContent()) return;
    const tasks: Promise<unknown>[] = [];
    if (this.items !== null) tasks.push(this.items.refresh());
    if (this.secrets !== null) tasks.push(this.secrets.refresh());
    if (this.profiles !== null) tasks.push(this.profiles.refresh());
    await Promise.allSettled(tasks);
  }
}
