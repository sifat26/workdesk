import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from './toast.service';

describe('ToastService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    TestBed.inject(ToastService).clear();
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  it('adds toasts with tone details and auto-dismisses them', () => {
    const service = TestBed.inject(ToastService);

    service.show('Saved', 'Encrypted locally.', 'success');
    service.show('Warning', 'Check this.', 'warning');

    expect(service.toasts()).toHaveLength(2);
    expect(service.toasts()[0]).toMatchObject({
      title: 'Saved',
      subtitle: 'Encrypted locally.',
      tone: 'success',
    });

    vi.advanceTimersByTime(3600);
    expect(service.toasts()).toHaveLength(0);
  });

  it('dismisses individual toasts and clears the stack', () => {
    const service = TestBed.inject(ToastService);
    const first = service.show('First', '', 'info');
    service.show('Second', '', 'danger');

    service.dismiss(first);
    expect(service.toasts().map((toast) => toast.title)).toEqual(['Second']);

    service.clear();
    expect(service.toasts()).toHaveLength(0);
  });

  it('keeps toasts when durationMs is zero', () => {
    const service = TestBed.inject(ToastService);
    service.show('Pinned', '', 'info', 0);

    vi.advanceTimersByTime(60000);
    expect(service.toasts()).toHaveLength(1);
  });
});
