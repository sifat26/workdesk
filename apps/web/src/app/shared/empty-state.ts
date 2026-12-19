import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { NavIconName } from '../core/navigation';
import { AppNavIcon } from './nav-icon';

@Component({
  selector: 'app-empty-state',
  imports: [AppNavIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-2xl border border-dashed border-border bg-surface/60 px-8 py-16 text-center"
    >
      <app-nav-icon [name]="icon()" [size]="24" />
      <h1 class="text-2xl font-semibold tracking-tight">{{ title() }}</h1>
      <p class="max-w-md text-sm leading-6 text-muted-foreground">{{ description() }}</p>
      <p class="pill">{{ phase() }}</p>
    </section>
  `,
})
export class EmptyStateComponent {
  readonly icon = input.required<NavIconName>();
  readonly title = input.required<string>();
  readonly description = input.required<string>();
  readonly phase = input.required<string>();
}
