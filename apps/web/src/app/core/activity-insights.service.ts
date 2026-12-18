import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { AuthService } from './auth.service';
import { SyncEngineService } from './sync-engine.service';
import { VaultSessionService } from './vault-session.service';

export const ACTIVITY_CATEGORIES = [
  'Development',
  'Research',
  'Communication',
  'Entertainment',
  'Other',
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];
export type ActivityRange = 'Daily' | 'Weekly' | 'Monthly';
export interface ActivityDaily {
  readonly kind: 'activity_daily';
  readonly version: 1;
  readonly date: string;
  readonly sourceId: string;
  readonly domains: readonly {
    readonly domain: string;
    readonly milliseconds: number;
    readonly category: ActivityCategory;
  }[];
}
export interface ActivitySummary {
  readonly start: string;
  readonly end: string;
  readonly totalMilliseconds: number;
  readonly uniqueDomains: number;
  readonly topCategory: ActivityCategory | null;
  readonly domains: readonly {
    domain: string;
    milliseconds: number;
    category: ActivityCategory;
    percent: number;
  }[];
  readonly categories: readonly {
    category: ActivityCategory;
    milliseconds: number;
    percent: number;
  }[];
}

export const ACTIVITY_MAX_BYTES = 5 * 1024 * 1024;
const MAX_DAYS = 3660;
const MAX_ROWS = 50000;
const MAX_DOMAINS = 1000;
const DAY_MS = 86400000;
const CATEGORY_KEY = 'workdesk.activityCategories';
const LIMIT_KEY = 'workdesk.activityLimits';
const GOAL_KEY = 'workdesk.activityGoalMinutes';
const CSV_HEADER = 'date,sourceId,domain,milliseconds,category';
const INVALID_IMPORT =
  'Invalid activity data. Check the schema, dates, hostnames and daily time bounds.';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function category(value: unknown): value is ActivityCategory {
  return typeof value === 'string' && (ACTIVITY_CATEGORIES as readonly string[]).includes(value);
}

export function activityHostname(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 253)
    throw new Error(INVALID_IMPORT);
  const host = value.toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) {
    try {
      const parsed = new URL(`https://${host}`);
      if (parsed.hostname === host && parsed.port === '' && parsed.pathname === '/') return host;
    } catch {
      /* Reject invalid IPv6 literals. */
    }
    throw new Error(INVALID_IMPORT);
  }
  if (!host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label)))
    throw new Error(INVALID_IMPORT);
  if (
    /^[\d.]+$/u.test(host) &&
    (host.split('.').length !== 4 || host.split('.').some((part) => Number(part) > 255))
  )
    throw new Error(INVALID_IMPORT);
  return host;
}

export function validActivityDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
    !value.startsWith('0000') &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
  );
}

export function defaultActivityCategory(hostname: string): ActivityCategory {
  const host = activityHostname(hostname);
  const matches = (names: readonly string[]) =>
    names.some((name) => host === name || host.endsWith(`.${name}`));
  if (
    matches([
      'github.com',
      'gitlab.com',
      'bitbucket.org',
      'stackoverflow.com',
      'npmjs.com',
      'localhost',
      'developer.mozilla.org',
    ])
  )
    return 'Development';
  if (
    matches([
      'wikipedia.org',
      'arxiv.org',
      'scholar.google.com',
      'docs.python.org',
      'angular.dev',
      'learn.microsoft.com',
    ])
  )
    return 'Research';
  if (
    matches([
      'slack.com',
      'discord.com',
      'mail.google.com',
      'outlook.com',
      'teams.microsoft.com',
      'zoom.us',
    ])
  )
    return 'Communication';
  if (matches(['youtube.com', 'netflix.com', 'twitch.tv', 'spotify.com', 'reddit.com']))
    return 'Entertainment';
  return 'Other';
}

function snapshotKey(day: ActivityDaily): string {
  return `${day.sourceId}/${day.date}`;
}

function validateDay(raw: unknown): ActivityDaily {
  if (
    !record(raw) ||
    raw['kind'] !== 'activity_daily' ||
    raw['version'] !== 1 ||
    !validActivityDate(raw['date']) ||
    typeof raw['sourceId'] !== 'string' ||
    !/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/iu.test(
      raw['sourceId'],
    ) ||
    !Array.isArray(raw['domains']) ||
    raw['domains'].length > MAX_DOMAINS
  )
    throw new Error(INVALID_IMPORT);
  let total = 0;
  const seen = new Set<string>();
  const domains = raw['domains'].map((entry: unknown) => {
    if (
      !record(entry) ||
      !category(entry['category']) ||
      typeof entry['milliseconds'] !== 'number' ||
      !Number.isFinite(entry['milliseconds']) ||
      entry['milliseconds'] < 0 ||
      entry['milliseconds'] > DAY_MS
    )
      throw new Error(INVALID_IMPORT);
    const domain = activityHostname(entry['domain']);
    total += entry['milliseconds'];
    if (seen.has(domain) || total > DAY_MS) throw new Error(INVALID_IMPORT);
    seen.add(domain);
    return { domain, milliseconds: entry['milliseconds'], category: entry['category'] };
  });
  return {
    kind: 'activity_daily',
    version: 1,
    date: raw['date'],
    sourceId: raw['sourceId'].toLowerCase(),
    domains,
  };
}

function boundedDays(days: readonly ActivityDaily[]): ActivityDaily[] {
  if (days.length > MAX_DAYS || days.reduce((sum, day) => sum + day.domains.length, 0) > MAX_ROWS)
    throw new Error('Activity data exceeds the 3,660 snapshot / 50,000 domain-row limit.');
  return [...days].sort(
    (a, b) => a.date.localeCompare(b.date) || a.sourceId.localeCompare(b.sourceId),
  );
}

export function parseActivityImport(text: string, format: 'json' | 'csv'): ActivityDaily[] {
  if (
    text.length > ACTIVITY_MAX_BYTES ||
    new TextEncoder().encode(text).length > ACTIVITY_MAX_BYTES
  )
    throw new Error('Activity files must be 5 MiB or smaller.');
  const input = text.replace(/^\uFEFF/u, '');
  try {
    let rawDays: unknown;
    if (format === 'json') {
      const parsed: unknown = JSON.parse(input);
      if (!record(parsed) || parsed['version'] !== 1 || parsed['kind'] !== 'activity_export')
        throw new Error(INVALID_IMPORT);
      rawDays = parsed['days'];
    } else {
      // A bounded CSV reader accepts quoted fields/CRLF, but never guesses malformed quoting.
      const rows: string[][] = [];
      let row: string[] = [];
      let field = '';
      let quoted = false;
      let closed = false;
      for (let i = 0; i < input.length; i += 1) {
        const char = input[i];
        if (quoted) {
          if (char === '"' && input[i + 1] === '"') {
            field += '"';
            i += 1;
          } else if (char === '"') {
            quoted = false;
            closed = true;
          } else field += char;
        } else if (char === '"' && field.length === 0 && !closed) quoted = true;
        else if (char === ',' || char === '\n' || char === '\r') {
          row.push(field);
          field = '';
          closed = false;
          if (row.length > 5) throw new Error(INVALID_IMPORT);
          if (char !== ',') {
            if (char === '\r' && input[i + 1] === '\n') i += 1;
            rows.push(row);
            row = [];
            if (rows.length > MAX_ROWS + 1) throw new Error(INVALID_IMPORT);
          }
        } else {
          if (closed || char === '"') throw new Error(INVALID_IMPORT);
          field += char;
        }
      }
      if (quoted) throw new Error(INVALID_IMPORT);
      if (field.length > 0 || row.length > 0 || closed) {
        row.push(field);
        rows.push(row);
      }
      if (rows.shift()?.join(',') !== CSV_HEADER) throw new Error(INVALID_IMPORT);
      const days = new Map<
        string,
        { kind: 'activity_daily'; version: 1; date: string; sourceId: string; domains: unknown[] }
      >();
      for (const values of rows) {
        const [date, sourceId, domain, milliseconds, label] = values;
        if (
          values.length !== 5 ||
          date === undefined ||
          sourceId === undefined ||
          milliseconds === undefined ||
          !/^\d+(?:\.\d+)?$/u.test(milliseconds)
        )
          throw new Error(INVALID_IMPORT);
        const key = `${sourceId.toLowerCase()}/${date}`;
        let day = days.get(key);
        if (day === undefined) {
          day = { kind: 'activity_daily', version: 1, date, sourceId, domains: [] };
          days.set(key, day);
        }
        day.domains.push({ domain, milliseconds: Number(milliseconds), category: label });
      }
      rawDays = [...days.values()];
    }
    if (!Array.isArray(rawDays) || rawDays.length > MAX_DAYS) throw new Error(INVALID_IMPORT);
    const days = rawDays.map(validateDay);
    if (new Set(days.map(snapshotKey)).size !== days.length) throw new Error(INVALID_IMPORT);
    return boundedDays(days);
  } catch {
    throw new Error(INVALID_IMPORT);
  }
}

function effectiveCategory(
  domain: ActivityDaily['domains'][number],
  overrides: Readonly<Record<string, ActivityCategory>>,
): ActivityCategory {
  return Object.hasOwn(overrides, domain.domain)
    ? (overrides[domain.domain] ?? domain.category)
    : domain.category === 'Other'
      ? defaultActivityCategory(domain.domain)
      : domain.category;
}

export function aggregateActivity(
  days: readonly ActivityDaily[],
  range: ActivityRange,
  anchor: string,
  overrides: Readonly<Record<string, ActivityCategory>> = {},
): ActivitySummary {
  if (!validActivityDate(anchor)) throw new Error('Choose a valid date.');
  const start = new Date(`${anchor}T00:00:00Z`);
  const end = new Date(start);
  if (range === 'Weekly') {
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    end.setTime(start.getTime() + 6 * DAY_MS);
  } else if (range === 'Monthly') {
    start.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
  }
  const from = start.toISOString().slice(0, 10);
  const to = end.toISOString().slice(0, 10);
  const totals = new Map<
    string,
    { milliseconds: number; categories: Map<ActivityCategory, number> }
  >();
  const categoryTotals = new Map<ActivityCategory, number>();
  // The caller supplies one snapshot per source/date. Different devices intentionally add together.
  for (const day of days) {
    if (day.date < from || day.date > to) continue;
    for (const entry of day.domains) {
      if (entry.milliseconds === 0) continue;
      const label = effectiveCategory(entry, overrides);
      const total = totals.get(entry.domain) ?? {
        milliseconds: 0,
        categories: new Map<ActivityCategory, number>(),
      };
      total.milliseconds += entry.milliseconds;
      total.categories.set(label, (total.categories.get(label) ?? 0) + entry.milliseconds);
      totals.set(entry.domain, total);
      categoryTotals.set(label, (categoryTotals.get(label) ?? 0) + entry.milliseconds);
    }
  }
  const totalMilliseconds = [...categoryTotals.values()].reduce((a, b) => a + b, 0);
  const sortedCategories = [...categoryTotals].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
  return {
    start: from,
    end: to,
    totalMilliseconds,
    uniqueDomains: totals.size,
    topCategory: sortedCategories[0]?.[0] ?? null,
    categories: sortedCategories.map(([category, milliseconds]) => ({
      category,
      milliseconds,
      percent: (milliseconds / totalMilliseconds) * 100,
    })),
    domains: [...totals]
      .map(([domain, total]) => ({
        domain,
        milliseconds: total.milliseconds,
        category:
          [...total.categories].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ??
          'Other',
        percent: (total.milliseconds / totalMilliseconds) * 100,
      }))
      .sort((a, b) => b.milliseconds - a.milliseconds || a.domain.localeCompare(b.domain)),
  };
}

export function activityGoal(summary: ActivitySummary, minutes: number) {
  const milliseconds = summary.categories
    .filter((row) => row.category === 'Development' || row.category === 'Research')
    .reduce((sum, row) => sum + row.milliseconds, 0);
  return {
    milliseconds,
    percent: minutes > 0 ? Math.min(100, (milliseconds / (minutes * 60000)) * 100) : 0,
    reached: minutes > 0 && milliseconds >= minutes * 60000,
  };
}

export function activityWarnings(
  summary: ActivitySummary,
  limits: Readonly<Record<string, number>>,
) {
  return summary.domains.filter(
    (row) =>
      Object.hasOwn(limits, row.domain) &&
      (limits[row.domain] ?? 0) > 0 &&
      row.milliseconds >= (limits[row.domain] ?? 0) * 60000,
  );
}

export function exportActivity(
  days: readonly ActivityDaily[],
  format: 'json' | 'csv',
  overrides: Readonly<Record<string, ActivityCategory>> = {},
): string {
  const normalized = boundedDays(
    days.map((day) => ({
      ...day,
      domains: day.domains.map((entry) => ({
        ...entry,
        category: effectiveCategory(entry, overrides),
      })),
    })),
  );
  if (format === 'json')
    return JSON.stringify({ version: 1, kind: 'activity_export', days: normalized }, null, 2);
  const cell = (value: string | number) => {
    const text = String(value);
    const safe = /^[\s]*[=+\-@\t\r]/u.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/gu, '""')}"`;
  };
  return [
    CSV_HEADER,
    ...normalized.flatMap((day) =>
      day.domains.map((entry) =>
        [day.date, day.sourceId, entry.domain, entry.milliseconds, entry.category]
          .map(cell)
          .join(','),
      ),
    ),
  ].join('\r\n');
}

function readPreference(key: string): unknown {
  try {
    const text = globalThis.localStorage.getItem(key);
    return text !== null && text.length <= 300000 ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}

function readDomainPreferences<T>(
  key: string,
  valid: (value: unknown) => value is T,
): Record<string, T> {
  const raw = readPreference(key);
  const result: Record<string, T> = Object.create(null) as Record<string, T>;
  if (!record(raw) || Object.keys(raw).length > MAX_DOMAINS) return result;
  for (const [key, value] of Object.entries(raw)) {
    try {
      if (valid(value)) result[activityHostname(key)] = value;
    } catch {
      /* Ignore invalid preferences. */
    }
  }
  return result;
}

function validMinutes(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1440;
}

@Injectable({ providedIn: 'root' })
export class ActivityInsightsService {
  private readonly auth = inject(AuthService);
  private readonly vault = inject(VaultSessionService);
  private readonly sync = inject(SyncEngineService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly imported = signal<readonly ActivityDaily[]>([]);
  private readonly synced = signal<readonly ActivityDaily[]>([]);
  private readonly owner = signal(this.identity());
  private generation = 0;
  private refreshVersion = 0;
  private importVersion = 0;
  readonly loading = signal(false);
  readonly importing = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly preferenceError = signal<string | null>(null);
  private readonly overridesState = signal(readDomainPreferences(CATEGORY_KEY, category));
  private readonly limitsState = signal(readDomainPreferences(LIMIT_KEY, validMinutes));
  private readonly goalState = signal<number>(120);
  readonly overrides = this.overridesState.asReadonly();
  readonly limits = this.limitsState.asReadonly();
  readonly goalMinutes = this.goalState.asReadonly();
  readonly canRead = computed(
    () =>
      this.auth.status() === 'authenticated' && this.auth.user() !== null && this.vault.unlocked(),
  );
  readonly days = computed(() => {
    if (this.owner() !== this.identity()) return [];
    const merged = new Map(this.imported().map((day) => [snapshotKey(day), day]));
    // Exports have no timestamps: encrypted snapshots are authoritative for overlapping keys.
    for (const day of this.synced()) merged.set(snapshotKey(day), day);
    return boundedDays([...merged.values()]);
  });

  constructor() {
    const goal = readPreference(GOAL_KEY);
    if (validMinutes(goal)) this.goalState.set(goal);
    const removeLock = this.vault.onLock(() => this.clear());
    const removeSession = this.auth.onSessionCleared(() => this.clear());
    effect(() => {
      const identity = this.identity();
      untracked(() => this.ensureIdentity(identity));
    });
    this.destroyRef.onDestroy(() => {
      removeLock();
      removeSession();
      this.clear();
    });
  }

  private identity(): string {
    return `${this.auth.status()}:${this.auth.user()?.id ?? ''}:${this.auth.user()?.deviceId ?? ''}`;
  }

  private ensureIdentity(identity = this.identity()): void {
    if (identity !== this.owner()) this.clear();
  }

  clear(): void {
    this.generation += 1;
    this.refreshVersion += 1;
    this.importVersion += 1;
    this.owner.set(this.identity());
    this.imported.set([]);
    this.synced.set([]);
    this.loading.set(false);
    this.importing.set(false);
    this.error.set(null);
    this.notice.set(null);
  }

  setCategory(hostname: string, value: string): void {
    const host = activityHostname(hostname);
    if (value !== '' && !category(value)) throw new Error('Choose a valid category.');
    const next = Object.fromEntries(
      Object.entries(this.overridesState()).filter(([domain]) => domain !== host),
    );
    if (category(value)) next[host] = value;
    if (Object.keys(next).length > MAX_DOMAINS)
      throw new Error('At most 1,000 domain preferences are supported.');
    this.overridesState.set(next);
    this.persist(CATEGORY_KEY, next);
  }

  setLimit(hostname: string, minutes: number): void {
    const host = activityHostname(hostname);
    if (!validMinutes(minutes)) throw new Error('Limits must be whole minutes from 0 to 1440.');
    const next = Object.fromEntries(
      Object.entries(this.limitsState()).filter(([domain]) => domain !== host),
    );
    if (minutes > 0) next[host] = minutes;
    if (Object.keys(next).length > MAX_DOMAINS)
      throw new Error('At most 1,000 domain preferences are supported.');
    this.limitsState.set(next);
    this.persist(LIMIT_KEY, next);
  }

  setGoal(minutes: number): void {
    if (!validMinutes(minutes)) throw new Error('Goals must be whole minutes from 0 to 1440.');
    this.goalState.set(minutes);
    this.persist(GOAL_KEY, minutes);
  }

  private persist(key: string, value: unknown): void {
    this.preferenceError.set(null);
    try {
      globalThis.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      this.preferenceError.set(
        'Preferences apply for this session; browser storage is unavailable.',
      );
    }
  }

  importText(text: string, format: 'json' | 'csv'): number {
    this.ensureIdentity();
    const days = parseActivityImport(text, format);
    const merged = new Map(this.imported().map((day) => [snapshotKey(day), day]));
    for (const day of days) merged.set(snapshotKey(day), day);
    const next = boundedDays([...merged.values()]);
    const all = new Map(next.map((day) => [snapshotKey(day), day]));
    for (const day of this.synced()) all.set(snapshotKey(day), day);
    boundedDays([...all.values()]);
    this.imported.set(next);
    this.error.set(null);
    this.notice.set(
      `Imported ${days.length} daily snapshot(s) into memory. Synced snapshots take precedence for the same source/date.`,
    );
    return days.length;
  }

  async importFile(file: Pick<File, 'size' | 'text'>, format: 'json' | 'csv'): Promise<void> {
    this.ensureIdentity();
    const generation = this.generation;
    const identity = this.identity();
    const version = ++this.importVersion;
    const current = () =>
      generation === this.generation &&
      identity === this.identity() &&
      version === this.importVersion;
    this.importing.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      if (file.size > ACTIVITY_MAX_BYTES)
        throw new Error('Activity files must be 5 MiB or smaller.');
      const text = await file.text();
      if (current()) this.importText(text, format);
    } catch (error) {
      if (current())
        this.error.set(
          error instanceof Error && error.message.startsWith('Activity files')
            ? error.message
            : INVALID_IMPORT,
        );
    } finally {
      if (current()) this.importing.set(false);
    }
  }

  async refresh(syncFirst = false): Promise<void> {
    this.ensureIdentity();
    if (!this.canRead()) {
      this.synced.set([]);
      return;
    }
    const generation = this.generation;
    const identity = this.identity();
    const version = ++this.refreshVersion;
    const current = () =>
      generation === this.generation &&
      identity === this.identity() &&
      version === this.refreshVersion &&
      this.canRead();
    this.loading.set(true);
    this.error.set(null);
    try {
      let syncFailed = false;
      if (syncFirst) {
        await this.sync.syncNow();
        if (!current()) return;
        syncFailed = this.sync.error() !== null;
      }
      await this.sync.loadLocalState();
      if (!current()) return;
      const rows = this.sync
        .items()
        .filter((row) => row.itemType === 'secret' && row.deletedAt === null)
        .sort(
          (a, b) =>
            Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
            b.revision - a.revision ||
            b.syncSeq - a.syncSeq ||
            b.id.localeCompare(a.id),
        );
      if (rows.length > MAX_ROWS) throw new Error(INVALID_IMPORT);
      const snapshots = new Map<string, ActivityDaily>();
      let unreadable = 0;
      for (const row of rows) {
        if (!current()) return;
        let plaintext: Uint8Array | null = null;
        try {
          plaintext = await this.vault.decryptRecord(row.envelopeJson, row.id);
          if (!current()) return;
          if (plaintext.length > ACTIVITY_MAX_BYTES) throw new Error(INVALID_IMPORT);
          const raw: unknown = JSON.parse(new TextDecoder().decode(plaintext));
          if (!record(raw) || raw['kind'] !== 'activity_daily') continue;
          const day = validateDay(raw);
          if (!snapshots.has(snapshotKey(day))) snapshots.set(snapshotKey(day), day);
        } catch {
          unreadable += 1;
        } finally {
          plaintext?.fill(0);
        }
      }
      if (!current()) return;
      const days = boundedDays([...snapshots.values()]);
      const combined = new Map(this.imported().map((day) => [snapshotKey(day), day]));
      for (const day of days) combined.set(snapshotKey(day), day);
      boundedDays([...combined.values()]);
      this.synced.set(days);
      if (unreadable > 0)
        this.error.set(
          `${unreadable} encrypted record(s) could not be read or validated; summaries may be incomplete.`,
        );
      else if (syncFailed)
        this.error.set(
          'Sync was unavailable. Showing local snapshots; try Sync & Refresh again when connected.',
        );
    } catch {
      if (current())
        this.error.set(
          'Unable to read local encrypted activity. Your previous view is retained; try refreshing again.',
        );
    } finally {
      if (current()) this.loading.set(false);
    }
  }
}
