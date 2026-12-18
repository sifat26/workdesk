export const ACTIVITY_STORAGE_KEY = 'workdesk_activity';
export const MAX_ACTIVITY_DELTA_MS = 5 * 60 * 1000;
export const ACTIVITY_CATEGORIES = [
  'Development',
  'Research',
  'Communication',
  'Entertainment',
  'Other',
] as const;

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];
export type ActivityRetention = 7 | 30 | 90;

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

export interface ActivityState {
  readonly version: 1;
  readonly sourceId: string;
  readonly enabled: boolean;
  readonly paused: boolean;
  readonly retentionDays: ActivityRetention;
  readonly excludedDomains: readonly string[];
  readonly categoryOverrides: Readonly<Record<string, ActivityCategory>>;
  readonly days: readonly ActivityDaily[];
  readonly active: { readonly domain: string; readonly since: number } | null;
}

export function createActivityState(sourceId: string = crypto.randomUUID()): ActivityState {
  return {
    version: 1,
    sourceId,
    enabled: false,
    paused: false,
    retentionDays: 30,
    excludedDomains: [],
    categoryOverrides: {},
    days: [],
    active: null,
  };
}

/** Accept hostnames only for settings; never allow paths, ports or credentials. */
export function normalizeActivityDomain(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 253) return null;
  if (/^\[[0-9a-f:.]+\]$/iu.test(value)) {
    try {
      return new URL(`https://${value}`).hostname;
    } catch {
      return null;
    }
  }
  if (/[\s/@?#:%\\]/u.test(value)) return null;
  const domain = value.toLowerCase().replace(/\.$/u, '');
  if (!domain.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(label))) {
    return null;
  }
  return domain;
}

export function activityDomain(value: unknown): string | null {
  if (typeof value !== 'string' || !/^https?:\/\/[^/]/iu.test(value) || /[\s\\]/u.test(value)) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    return normalizeActivityDomain(url.hostname);
  } catch {
    return null;
  }
}

export function isActivityCategory(value: unknown): value is ActivityCategory {
  return ACTIVITY_CATEGORIES.some((category) => category === value);
}

export function activityCategory(state: ActivityState, domain: string): ActivityCategory {
  const override = Object.hasOwn(state.categoryOverrides, domain)
    ? state.categoryOverrides[domain]
    : undefined;
  if (override !== undefined) return override;
  const groups: readonly (readonly [ActivityCategory, readonly string[]])[] = [
    ['Development', ['github.com', 'gitlab.com', 'stackoverflow.com', 'developer.mozilla.org']],
    ['Research', ['wikipedia.org', 'scholar.google.com', 'arxiv.org']],
    [
      'Communication',
      ['mail.google.com', 'outlook.com', 'slack.com', 'discord.com', 'teams.microsoft.com'],
    ],
    ['Entertainment', ['youtube.com', 'netflix.com', 'twitch.tv', 'spotify.com']],
  ];
  return (
    groups.find(([, hosts]) =>
      hosts.some((host) => domain === host || domain.endsWith(`.${host}`)),
    )?.[0] ?? 'Other'
  );
}

export function isActivityExcluded(state: ActivityState, domain: string): boolean {
  return state.excludedDomains.some((host) => domain === host || domain.endsWith(`.${host}`));
}

function dateKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && dateKey(date.getTime()) === value;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 8.64e15;
}

/** Reconstruct an allowlisted shape, discarding any URL/title or unrecognized stored fields. */
export function readActivityState(raw: unknown, now = Date.now()): ActivityState {
  if (!record(raw) || raw['version'] !== 1) return createActivityState();
  const sourceId = raw['sourceId'];
  if (typeof sourceId !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/u.test(sourceId)) {
    return createActivityState();
  }
  const defaults = createActivityState(sourceId);
  const excludedDomains = Array.isArray(raw['excludedDomains'])
    ? [...new Set(raw['excludedDomains'].map(normalizeActivityDomain).filter((d) => d !== null))]
    : [];
  const categoryOverrides: Record<string, ActivityCategory> = {};
  if (record(raw['categoryOverrides'])) {
    for (const [key, value] of Object.entries(raw['categoryOverrides'])) {
      const domain = normalizeActivityDomain(key);
      if (domain !== null && isActivityCategory(value)) categoryOverrides[domain] = value;
    }
  }
  const days = new Map<string, ActivityDaily>();
  if (Array.isArray(raw['days'])) {
    for (const day of raw['days']) {
      if (
        !record(day) ||
        day['kind'] !== 'activity_daily' ||
        day['version'] !== 1 ||
        !validDate(day['date']) ||
        day['sourceId'] !== sourceId ||
        !Array.isArray(day['domains'])
      )
        continue;
      const domains = new Map<string, ActivityDaily['domains'][number]>();
      for (const row of day['domains']) {
        if (!record(row)) continue;
        const domain = normalizeActivityDomain(row['domain']);
        if (
          domain === null ||
          !validTime(row['milliseconds']) ||
          row['milliseconds'] > 86_400_000 ||
          !isActivityCategory(row['category'])
        )
          continue;
        if (excludedDomains.some((host) => domain === host || domain.endsWith(`.${host}`)))
          continue;
        domains.set(domain, {
          domain,
          milliseconds: row['milliseconds'],
          category: row['category'],
        });
      }
      let remaining = 86_400_000;
      const boundedDomains = [...domains.values()]
        .map((row) => {
          const milliseconds = Math.min(row.milliseconds, remaining);
          remaining -= milliseconds;
          return { ...row, milliseconds };
        })
        .filter((row) => row.milliseconds > 0);
      // Persisted duplicate source/date snapshots replace each other, never add together.
      days.set(day['date'], {
        kind: 'activity_daily',
        version: 1,
        date: day['date'],
        sourceId,
        domains: boundedDomains,
      });
    }
  }
  const enabled = raw['enabled'] === true;
  const paused = raw['paused'] === true;
  const candidate = raw['active'];
  const activeDomain = record(candidate) ? normalizeActivityDomain(candidate['domain']) : null;
  const active =
    enabled &&
    !paused &&
    record(candidate) &&
    activeDomain !== null &&
    validTime(candidate['since']) &&
    candidate['since'] <= now
      ? { domain: activeDomain, since: candidate['since'] }
      : null;
  return pruneActivity(
    {
      ...defaults,
      enabled,
      paused,
      excludedDomains,
      categoryOverrides,
      retentionDays:
        raw['retentionDays'] === 7 || raw['retentionDays'] === 90 ? raw['retentionDays'] : 30,
      days: [...days.values()],
      active,
    },
    now,
  );
}

export function pruneActivity(state: ActivityState, now = Date.now()): ActivityState {
  const cutoff = new Date(now);
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - state.retentionDays + 1);
  const first = dateKey(cutoff.getTime());
  const last = dateKey(now);
  return { ...state, days: state.days.filter((day) => day.date >= first && day.date <= last) };
}

/** Flush exactly one prior domain, bounded per observation, and start the new observation. */
export function advanceActivity(
  state: ActivityState,
  domain: string | null,
  now: number,
): ActivityState {
  if (!validTime(now)) return { ...state, active: null };
  if (state.active !== null && now < state.active.since) return { ...state, active: null };
  const nextDomain = normalizeActivityDomain(domain);
  const next =
    state.enabled && !state.paused && nextDomain !== null && !isActivityExcluded(state, nextDomain)
      ? { domain: nextDomain, since: now }
      : null;
  let days = [...state.days];
  const previous = state.active;
  if (
    state.enabled &&
    !state.paused &&
    previous !== null &&
    !isActivityExcluded(state, previous.domain)
  ) {
    let cursor = previous.since;
    const end = Math.min(now, cursor + MAX_ACTIVITY_DELTA_MS);
    while (cursor < end) {
      const midnight = new Date(cursor);
      midnight.setUTCHours(24, 0, 0, 0);
      const until = Math.min(end, midnight.getTime());
      const date = dateKey(cursor);
      const existing = days.find((day) => day.date === date && day.sourceId === state.sourceId);
      const rows = new Map(existing?.domains.map((row) => [row.domain, row]));
      const row = rows.get(previous.domain);
      const accounted = [...rows.values()].reduce((sum, entry) => sum + entry.milliseconds, 0);
      rows.set(previous.domain, {
        domain: previous.domain,
        milliseconds:
          (row?.milliseconds ?? 0) + Math.max(0, Math.min(until - cursor, 86_400_000 - accounted)),
        category: activityCategory(state, previous.domain),
      });
      days = days.filter((day) => day.date !== date || day.sourceId !== state.sourceId);
      days.push({
        kind: 'activity_daily',
        version: 1,
        date,
        sourceId: state.sourceId,
        domains: [...rows.values()],
      });
      cursor = until;
    }
  }
  return pruneActivity({ ...state, days, active: next }, now);
}

export function activityDailySummaries(state: ActivityState): ActivityDaily[] {
  const snapshots = new Map<string, ActivityDaily>();
  for (const day of state.days) {
    snapshots.set(`${day.sourceId}:${day.date}`, {
      kind: 'activity_daily',
      version: 1,
      date: day.date,
      sourceId: day.sourceId,
      domains: day.domains
        .filter((row) => !isActivityExcluded(state, row.domain))
        .map((row) => ({
          domain: row.domain,
          milliseconds: row.milliseconds,
          category: activityCategory(state, row.domain),
        }))
        .sort((a, b) => a.domain.localeCompare(b.domain)),
    });
  }
  return [...snapshots.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.sourceId.localeCompare(b.sourceId),
  );
}

export function exportActivityJson(state: ActivityState): string {
  return JSON.stringify(
    { version: 1, kind: 'activity_export', days: activityDailySummaries(state) },
    null,
    2,
  );
}

export function exportActivityCsv(state: ActivityState): string {
  const escape = (value: string | number): string => `"${String(value).replace(/"/gu, '""')}"`;
  return [
    'date,sourceId,domain,milliseconds,category',
    ...activityDailySummaries(state).flatMap((day) =>
      day.domains.map((row) =>
        [day.date, day.sourceId, row.domain, row.milliseconds, row.category].map(escape).join(','),
      ),
    ),
  ].join('\r\n');
}
