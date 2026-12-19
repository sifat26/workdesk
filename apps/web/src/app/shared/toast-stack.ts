import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  LucideAlertTriangle,
  LucideCheckCircle2,
  LucideShieldAlert,
  LucideSparkles,
  LucideX,
} from '@lucide/angular';
import { ToastService, type ToastTone } from '../core/toast.service';

@Component({
  selector: 'app-toast-stack',
  imports: [LucideAlertTriangle, LucideCheckCircle2, LucideShieldAlert, LucideSparkles, LucideX],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      id="toast-stack"
      class="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2.5"
      aria-live="polite"
      aria-atomic="false"
      data-testid="toast-stack"
    >
      @for (toast of toasts(); track toast.id) {
        <div
          [class]="
            'wd-toast pointer-events-auto relative overflow-hidden rounded-2xl toast-' + toast.tone
          "
          [attr.data-tone]="toast.tone"
          role="status"
        >
          <div class="flex items-start gap-3 p-3.5 pr-9">
            <span [class]="'app-ico !h-8 !w-8 shrink-0 !rounded-xl ' + iconClass(toast.tone)">
              @switch (toast.tone) {
                @case ('success') {
                  <svg lucideCheckCircle2 [size]="16"></svg>
                }
                @case ('warning') {
                  <svg lucideAlertTriangle [size]="16"></svg>
                }
                @case ('danger') {
                  <svg lucideShieldAlert [size]="16"></svg>
                }
                @default {
                  <svg lucideSparkles [size]="16"></svg>
                }
              }
            </span>
            <div class="min-w-0 flex-1 text-left">
              <p class="text-[13px] font-semibold leading-snug text-foreground">
                {{ toast.title }}
              </p>
              @if (toast.subtitle.length > 0) {
                <p class="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
                  {{ toast.subtitle }}
                </p>
              }
            </div>
            <button
              type="button"
              class="absolute right-2 top-2 rounded-lg p-1 text-muted-foreground transition hover:bg-black/10 hover:text-foreground dark:hover:bg-white/10"
              aria-label="Dismiss notification"
              data-testid="toast-dismiss"
              (click)="toastsService.dismiss(toast.id)"
            >
              <svg lucideX [size]="14"></svg>
            </button>
          </div>
          <div class="h-[3px] w-full bg-black/10 dark:bg-white/10">
            <div class="wd-toast-bar h-full" [style.background]="barColor(toast.tone)"></div>
          </div>
        </div>
      }
    </div>
  `,
})
export class ToastStack {
  protected readonly toastsService = inject(ToastService);
  protected readonly toasts = this.toastsService.toasts;

  protected iconClass(tone: ToastTone): string {
    switch (tone) {
      case 'success':
        return 'ico-teal';
      case 'warning':
        return 'ico-amber';
      case 'danger':
        return 'ico-rose';
      default:
        return 'ico-brand';
    }
  }

  protected barColor(tone: ToastTone): string {
    switch (tone) {
      case 'success':
        return '#10b981';
      case 'warning':
        return '#f59e0b';
      case 'danger':
        return '#f43f5e';
      default:
        return 'var(--accent)';
    }
  }
}
