import type { WorkDeskApiClient } from '@workdesk/api-client';
import {
  ACTIVITY_CATEGORIES,
  activityDailySummaries,
  exportActivityCsv,
  exportActivityJson,
  type ActivityState,
} from './activity-tracker.js';
import { encryptActivitySummary } from './core/activity-sync.js';

interface ActivitySession {
  readonly api: WorkDeskApiClient;
  readonly token: string | null;
  readonly userId: string | null;
  readonly masterKey: Uint8Array | null;
}

function control<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing activity control: ${id}`);
  return found as T;
}

function duration(milliseconds: number): string {
  const minutes = Math.floor(milliseconds / 60000);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes} min`;
}

function download(text: string, extension: 'json' | 'csv'): void {
  const url = URL.createObjectURL(
    new Blob([text], {
      type: extension === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
    }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `workdesk-activity-${new Date().toISOString().slice(0, 10)}.${extension}`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class PopupActivity {
  private state: ActivityState | null = null;
  private busy = false;
  private closed = false;
  private version = 0;

  constructor(
    private readonly session: () => ActivitySession,
    private readonly status: (message: string, tone: 'info' | 'error' | 'success') => void,
  ) {}

  bind(): void {
    control('activity-enabled').addEventListener('change', () => void this.toggle());
    control('activity-pause').addEventListener('click', () => {
      void this.command(this.state?.paused ? 'resume' : 'pause');
    });
    control('activity-refresh').addEventListener('click', () => void this.refresh());
    control('activity-retention').addEventListener('change', () => {
      void this.command(
        'retention',
        Number(control<HTMLSelectElement>('activity-retention').value),
      );
    });
    control('activity-clear').addEventListener('click', () => {
      if (window.confirm('Clear all local activity history? Synced summaries and exports remain.'))
        void this.command('clear');
    });
    control('activity-unignore').addEventListener('click', () => {
      const domain = control<HTMLSelectElement>('activity-excluded').value;
      if (domain) void this.command('exclude', false, domain);
    });
    for (const extension of ['json', 'csv'] as const) {
      control(`activity-${extension}`).addEventListener('click', () => void this.export(extension));
    }
    control('activity-sync').addEventListener('click', () => void this.sync());
    document.querySelector('[data-panel="activity"]')?.addEventListener('click', () => {
      void this.refresh();
    });
    window.addEventListener(
      'pagehide',
      () => {
        this.closed = true;
        this.clearSensitive();
        this.state = null;
        control('activity-domains').replaceChildren();
      },
      { once: true },
    );
    void this.refresh();
  }

  clearSensitive(): void {
    this.version += 1;
    this.updateSession();
  }

  updateSession(): void {
    const { token, masterKey, userId } = this.session();
    control<HTMLButtonElement>('activity-sync').disabled =
      this.busy || token === null || masterKey === null || userId === null;
  }

  private async request(action: string, value?: unknown, domain?: string): Promise<ActivityState> {
    const response: unknown = await chrome.runtime.sendMessage({
      type: 'activity',
      action,
      value,
      domain,
    });
    if (typeof response !== 'object' || response === null || !('state' in response))
      throw new Error('Activity operation failed. Reload the extension and try again.');
    if (!response.state || typeof response.state !== 'object')
      throw new Error('Activity state is unavailable.');
    return response.state as ActivityState;
  }

  private apply(state: ActivityState): void {
    if (this.closed) return;
    this.state = state;
    this.render();
  }

  private async refresh(): Promise<void> {
    if (this.busy || this.closed) return;
    try {
      this.apply(await this.request('get'));
    } catch {
      if (!this.closed) this.status('Unable to load local activity state.', 'error');
    }
  }

  private async command(action: string, value?: unknown, domain?: string): Promise<void> {
    if (this.busy || this.closed) return;
    this.busy = true;
    this.render();
    try {
      this.apply(await this.request(action, value, domain));
    } catch {
      if (!this.closed) this.status('Activity change failed. Please try again.', 'error');
    } finally {
      this.busy = false;
      if (!this.closed) this.render();
    }
  }

  private async toggle(): Promise<void> {
    const enabled = control<HTMLInputElement>('activity-enabled').checked;
    if (!enabled) {
      await this.command('disable');
      return;
    }
    if (this.busy) {
      this.render();
      return;
    }
    // Start the permission prompt directly inside the explicit enable gesture.
    const permission = chrome.permissions.request({ permissions: ['tabs', 'idle', 'alarms'] });
    this.busy = true;
    this.render();
    try {
      if (await permission) {
        if (!this.closed) this.apply(await this.request('enable'));
      } else if (!this.closed) {
        this.status('Permissions declined. Activity tracking remains off.', 'info');
      }
    } catch {
      if (!this.closed) this.status('Could not enable activity tracking.', 'error');
    } finally {
      this.busy = false;
      if (!this.closed) this.render();
    }
  }

  private render(): void {
    const state = this.state;
    if (state === null) {
      this.updateSession();
      return;
    }
    control<HTMLInputElement>('activity-enabled').checked = state.enabled;
    control<HTMLInputElement>('activity-enabled').disabled = this.busy;
    control('activity-status').textContent = !state.enabled
      ? 'Tracking is off. No browsing activity is being collected.'
      : state.paused
        ? 'Paused by you.'
        : 'Enabled. Counts only focused browser time while active.';
    const pause = control<HTMLButtonElement>('activity-pause');
    pause.disabled = this.busy || !state.enabled;
    pause.textContent = state.paused ? 'Resume' : 'Pause';
    control<HTMLSelectElement>('activity-retention').value = String(state.retentionDays);
    for (const id of [
      'activity-retention',
      'activity-clear',
      'activity-json',
      'activity-csv',
      'activity-unignore',
    ])
      control<HTMLButtonElement>(id).disabled = this.busy;
    const ignored = control<HTMLSelectElement>('activity-excluded');
    ignored.replaceChildren(
      new Option('Select ignored domain', ''),
      ...state.excludedDomains.map((domain) => new Option(domain, domain)),
    );
    const today = activityDailySummaries(state).find(
      (day) => day.date === new Date().toISOString().slice(0, 10),
    );
    const domains = [...(today?.domains ?? [])].sort((a, b) => b.milliseconds - a.milliseconds);
    control('activity-total').textContent =
      `${duration(domains.reduce((sum, row) => sum + row.milliseconds, 0))} active`;
    const list = control('activity-domains');
    list.replaceChildren();
    if (!domains.length) list.textContent = 'No activity recorded today.';
    for (const row of domains.slice(0, 10)) {
      const item = document.createElement('div');
      item.className = 'stack boxed';
      const text = document.createElement('span');
      text.textContent = `${row.domain} - ${duration(row.milliseconds)}`;
      const category = document.createElement('select');
      category.setAttribute('aria-label', `Category for ${row.domain}`);
      category.replaceChildren(...ACTIVITY_CATEGORIES.map((value) => new Option(value, value)));
      category.value = row.category;
      category.disabled = this.busy;
      category.addEventListener(
        'change',
        () => void this.command('category', category.value, row.domain),
      );
      const ignore = document.createElement('button');
      ignore.className = 'secondary';
      ignore.textContent = 'Ignore domain';
      ignore.disabled = this.busy;
      ignore.addEventListener('click', () => void this.command('exclude', true, row.domain));
      item.append(text, category, ignore);
      list.append(item);
    }
    this.updateSession();
  }

  private async export(extension: 'json' | 'csv'): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.render();
    try {
      const state = await this.request('get');
      if (this.closed) return;
      this.apply(state);
      download(
        extension === 'json' ? exportActivityJson(state) : exportActivityCsv(state),
        extension,
      );
    } catch {
      if (!this.closed) this.status('Activity export failed.', 'error');
    } finally {
      this.busy = false;
      if (!this.closed) this.render();
    }
  }

  private async sync(): Promise<void> {
    if (this.busy) return;
    const session = this.session();
    if (!session.token || !session.userId || !session.masterKey) return;
    const version = this.version;
    const valid = () =>
      !this.closed &&
      version === this.version &&
      this.session().masterKey === session.masterKey &&
      this.session().token === session.token &&
      this.session().userId === session.userId;
    this.busy = true;
    this.render();
    try {
      const state = await this.request('get');
      if (!valid()) return;
      this.apply(state);
      const today = activityDailySummaries(state).find(
        (day) => day.date === new Date().toISOString().slice(0, 10),
      );
      if (!today || !today.domains.length) {
        this.status('No activity recorded today to sync.', 'info');
        return;
      }
      const mutation = await encryptActivitySummary(today, session.masterKey, session.userId);
      if (!valid()) return;
      const response = await session.api.pushSync(session.token, [mutation]);
      if (!valid()) return;
      if (response.conflicts.length || !response.applied.some((row) => row.id === mutation.id))
        throw new Error('Summary was not applied.');
      this.status(
        "Today's summary encrypted and synced. Refresh Activity Insights in the web app.",
        'success',
      );
    } catch {
      if (valid())
        this.status(
          'Summary sync failed. Local history remains on this device; try again when online.',
          'error',
        );
    } finally {
      this.busy = false;
      if (!this.closed) this.render();
    }
  }
}
