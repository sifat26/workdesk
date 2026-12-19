import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ApiError, type WorkDeskApiClient } from '@workdesk/api-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from './app';
import { routes } from './app.routes';
import { API_CLIENT } from './core/api-client';
import { NAV_ITEMS } from './core/navigation';
import { ThemeService } from './core/theme.service';

describe('App shell', () => {
  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.add('dark');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {
          provide: API_CLIENT,
          useValue: {
            refresh: async () => {
              throw new ApiError(401, 'unauthorized');
            },
            logout: async () => true,
          } as unknown as WorkDeskApiClient,
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders every primary navigation item with a router link', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();

    const links = Array.from(
      fixture.nativeElement.querySelectorAll('a[data-nav-item]') as NodeListOf<HTMLAnchorElement>,
    );
    expect(links.length).toBe(NAV_ITEMS.length);
    expect(links.map((link) => link.textContent?.trim())).toEqual(
      NAV_ITEMS.map((item) => item.label),
    );
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      NAV_ITEMS.map((item) => item.path),
    );
  });

  it('navigates to a module route from the sidebar', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/vault');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(router.url).toBe('/vault');
    expect(fixture.nativeElement.textContent).toContain('Local-only sandbox');
    expect(fixture.nativeElement.querySelector('[data-testid="vault-create"]')).not.toBeNull();
  });

  it('toggles the sidebar collapsed state', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const aside = fixture.nativeElement.querySelector('aside') as HTMLElement;
    const toggle = fixture.nativeElement.querySelector(
      '[data-testid="sidebar-toggle"]',
    ) as HTMLButtonElement;

    expect(aside.getAttribute('data-collapsed')).toBe('false');

    toggle.click();
    fixture.detectChanges();
    expect(aside.getAttribute('data-collapsed')).toBe('true');

    toggle.click();
    fixture.detectChanges();
    expect(aside.getAttribute('data-collapsed')).toBe('false');
  });

  it('toggles the theme and persists it to localStorage', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const themeService = TestBed.inject(ThemeService);
    const toggle = fixture.nativeElement.querySelector(
      '[data-testid="theme-toggle"]',
    ) as HTMLButtonElement;

    expect(themeService.theme()).toBe('dark');

    toggle.click();
    fixture.detectChanges();

    expect(themeService.theme()).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('workdesk.theme')).toBe('light');
  });

  it('switches the accent from the topbar swatches and shows a frosted toast', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const swatch = fixture.nativeElement.querySelector(
      '[data-testid="accent-swatch-sage"]',
    ) as HTMLButtonElement;

    swatch.click();
    fixture.detectChanges();

    expect(document.documentElement.getAttribute('data-accent')).toBe('sage');
    expect(localStorage.getItem('workdesk.accent')).toBe('sage');
    const toast = fixture.nativeElement.querySelector(
      '[data-testid="toast-stack"] [data-tone="info"]',
    ) as HTMLElement | null;
    expect(toast).not.toBeNull();
    expect(toast?.textContent).toContain('Muted Sage Teal accent');
  });

  it('opens the command palette with Ctrl+K and closes it with Escape', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-label')).toBe('Command palette');

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });
});
