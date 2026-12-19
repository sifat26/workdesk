import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideChartNoAxesColumn,
  LucideDownload,
  LucideRefreshCw,
  LucideShieldCheck,
  LucideUpload,
} from '@lucide/angular';
import {
  ACTIVITY_CATEGORIES,
  ActivityInsightsService,
  activityGoal,
  activityWarnings,
  aggregateActivity,
  exportActivity,
  validActivityDate,
  type ActivityCategory,
  type ActivityRange,
} from '../../core/activity-insights.service';
import { AuthService } from '../../core/auth.service';
import { downloadTextFile } from '../../core/download';

@Component({
  selector: 'app-activity-page',
  imports: [
    RouterLink,
    LucideChartNoAxesColumn,
    LucideDownload,
    LucideRefreshCw,
    LucideShieldCheck,
    LucideUpload,
  ],
  templateUrl: './activity.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityPage {
  protected readonly insights = inject(ActivityInsightsService);
  protected readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly categories = ACTIVITY_CATEGORIES;
  protected readonly ranges: readonly ActivityRange[] = ['Daily', 'Weekly', 'Monthly'];
  protected readonly range = signal<ActivityRange>('Daily');
  protected readonly date = signal(this.today());
  protected readonly localError = signal<string | null>(null);
  protected readonly summary = computed(() =>
    aggregateActivity(this.insights.days(), this.range(), this.date(), this.insights.overrides()),
  );
  protected readonly daily = computed(() =>
    aggregateActivity(this.insights.days(), 'Daily', this.date(), this.insights.overrides()),
  );
  protected readonly goal = computed(() => activityGoal(this.daily(), this.insights.goalMinutes()));
  protected readonly warnings = computed(() =>
    activityWarnings(this.daily(), this.insights.limits()),
  );
  protected readonly warningDomains = computed(
    () => new Set(this.warnings().map((row) => row.domain)),
  );
  protected readonly preferenceDomains = computed(() =>
    [
      ...new Set([
        ...Object.keys(this.insights.overrides()),
        ...Object.keys(this.insights.limits()),
      ]),
    ].sort(),
  );
  protected readonly rangeDays = computed(() =>
    this.insights
      .days()
      .filter((day) => day.date >= this.summary().start && day.date <= this.summary().end),
  );

  constructor() {
    void this.auth.initialize().then(() => {
      if (!this.destroyRef.destroyed) void this.insights.refresh();
    });
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  protected value(event: Event): string {
    const target = event.target;
    return target instanceof HTMLInputElement || target instanceof HTMLSelectElement
      ? target.value
      : '';
  }

  protected changeDate(event: Event): void {
    const value = this.value(event);
    if (!validActivityDate(value)) {
      this.localError.set('Choose a valid date.');
      return;
    }
    this.date.set(value);
    this.localError.set(null);
  }

  protected preference(action: () => void): void {
    this.localError.set(null);
    try {
      action();
    } catch (error) {
      this.localError.set(error instanceof Error ? error.message : 'Unable to update preference.');
    }
  }

  protected changeCategory(domain: string, event: Event): void {
    this.preference(() => this.insights.setCategory(domain, this.value(event)));
  }

  protected changeLimit(domain: string, event: Event): void {
    this.preference(() => this.insights.setLimit(domain, Number(this.value(event))));
  }

  protected changeGoal(event: Event): void {
    this.preference(() => this.insights.setGoal(Number(this.value(event))));
  }

  protected async importFile(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const file = target.files?.[0];
    target.value = '';
    this.localError.set(null);
    if (file === undefined) return;
    const name = file.name.toLowerCase();
    if (!name.endsWith('.json') && !name.endsWith('.csv')) {
      this.localError.set('Select a JSON or CSV activity export.');
      return;
    }
    await this.insights.importFile(file, name.endsWith('.csv') ? 'csv' : 'json');
  }

  protected exportFile(format: 'json' | 'csv'): void {
    this.localError.set(null);
    try {
      downloadTextFile(
        `workdesk-activity-${this.summary().start}-${this.summary().end}.${format}`,
        exportActivity(this.rangeDays(), format, this.insights.overrides()),
        format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
      );
    } catch {
      this.localError.set('Unable to download activity.');
    }
  }

  protected duration(milliseconds: number): string {
    if (milliseconds < 60000) return `${Math.floor(milliseconds / 1000)}s`;
    const minutes = Math.floor(milliseconds / 60000);
    return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  }

  protected barColor(category: ActivityCategory): string {
    switch (category) {
      case 'Development':
        return 'bg-primary';
      case 'Research':
        return 'bg-sky-500';
      case 'Communication':
        return 'bg-emerald-500';
      case 'Entertainment':
        return 'bg-amber-500';
      case 'Other':
        return 'bg-slate-400';
    }
  }
}
