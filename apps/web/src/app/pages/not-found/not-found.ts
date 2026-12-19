import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowRight, LucideCompass } from '@lucide/angular';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, LucideArrowRight, LucideCompass],
  template: `
    <section
      class="mx-auto flex max-w-xl flex-col items-center gap-5 rounded-2xl border border-border bg-surface px-8 py-16 text-center"
    >
      <span
        class="flex size-12 items-center justify-center rounded-xl bg-surface-muted text-muted-foreground"
      >
        <svg lucideCompass [size]="24"></svg>
      </span>
      <p class="text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">404</p>
      <h1 class="text-2xl font-semibold tracking-tight">Page not found</h1>
      <p class="max-w-md text-sm leading-6 text-muted-foreground">
        That route does not exist in the WorkDesk workspace shell. Use the sidebar, the command
        palette, or return to the overview.
      </p>
      <div class="flex flex-wrap items-center justify-center gap-2">
        <a
          routerLink="/"
          class="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          Back to overview
          <svg lucideArrowRight [size]="15"></svg>
        </a>
        <a
          routerLink="/vault"
          class="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium transition-colors hover:bg-surface-muted"
        >
          Open vault sandbox
        </a>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundPage {}
