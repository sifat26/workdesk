import { Injectable, signal } from '@angular/core';

export type ToastTone = 'success' | 'info' | 'warning' | 'danger';

export interface ToastMessage {
  readonly id: number;
  readonly title: string;
  readonly subtitle: string;
  readonly tone: ToastTone;
}

export const TOAST_DURATION_MS = 3600;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 0;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly messages = signal<readonly ToastMessage[]>([]);

  readonly toasts = this.messages.asReadonly();

  show(
    title: string,
    subtitle = '',
    tone: ToastTone = 'success',
    durationMs: number = TOAST_DURATION_MS,
  ): number {
    const id = this.nextId;
    this.nextId += 1;
    this.messages.update((current) => [...current, { id, title, subtitle, tone }]);
    if (durationMs > 0) {
      this.timers.set(
        id,
        globalThis.setTimeout(() => this.dismiss(id), durationMs),
      );
    }
    return id;
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      globalThis.clearTimeout(timer);
      this.timers.delete(id);
    }
    this.messages.update((current) => current.filter((toast) => toast.id !== id));
  }

  clear(): void {
    for (const timer of this.timers.values()) globalThis.clearTimeout(timer);
    this.timers.clear();
    this.messages.set([]);
  }
}
