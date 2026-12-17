import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app.routes';
import { CommandPalette } from './command-palette';

describe('CommandPalette', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommandPalette],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function createPalette() {
    const fixture = TestBed.createComponent(CommandPalette);
    fixture.detectChanges();
    return fixture;
  }

  it('filters sections and navigates to the selected item with Enter', () => {
    const fixture = createPalette();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);

    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'vault';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const options = fixture.nativeElement.querySelectorAll(
      '[role="option"]',
    ) as NodeListOf<HTMLElement>;
    expect(options.length).toBe(1);
    expect(options[0]?.textContent).toContain('Vault');

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );

    expect(navigateSpy).toHaveBeenCalledWith('/vault');
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });

  it('moves the selection with arrow keys and wraps around', () => {
    const fixture = createPalette();
    const options = () =>
      fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLElement>;

    expect(options()[0]?.getAttribute('aria-selected')).toBe('true');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(options()[1]?.getAttribute('aria-selected')).toBe('true');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    fixture.detectChanges();
    expect(options()[0]?.getAttribute('aria-selected')).toBe('true');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    fixture.detectChanges();
    expect(options()[options().length - 1]?.getAttribute('aria-selected')).toBe('true');
  });

  it('shows an empty state for unmatched queries and closes on Escape', () => {
    const fixture = createPalette();
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    input.value = 'zzzz-no-match';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[role="option"]').length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('No matching workspace section.');

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(closedSpy).toHaveBeenCalledTimes(1);
  });
});
