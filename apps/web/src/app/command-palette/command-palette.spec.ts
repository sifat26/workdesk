import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app.routes';
import { AutofillProfilesService } from '../core/autofill-profiles.service';
import { AuthService, type AuthStatus, type AuthUser } from '../core/auth.service';
import { VaultItemsService, type VaultItem } from '../core/vault-items.service';
import { VaultSecretsService } from '../core/vault-secrets.service';
import { VaultSessionService } from '../core/vault-session.service';
import { CommandPalette } from './command-palette';

const USER: AuthUser = {
  id: 'user-1',
  email: 'palette@example.test',
  deviceId: 'device-1',
  hasVaultBootstrap: true,
};

describe('CommandPalette', () => {
  const authStatus = signal<AuthStatus>('unauthenticated');
  const unlocked = signal(false);
  const notes = signal<readonly VaultItem<'note'>[]>([]);

  beforeEach(async () => {
    authStatus.set('unauthenticated');
    unlocked.set(false);
    notes.set([]);
    await TestBed.configureTestingModule({
      imports: [CommandPalette],
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: {
            status: authStatus.asReadonly(),
            user: signal<AuthUser | null>(USER).asReadonly(),
            initialize: async () => undefined,
          },
        },
        { provide: VaultSessionService, useValue: { unlocked: unlocked.asReadonly() } },
        {
          provide: VaultItemsService,
          useValue: {
            notes: notes.asReadonly(),
            links: signal([]).asReadonly(),
            tasks: signal([]).asReadonly(),
            refresh: async () => undefined,
          },
        },
        {
          provide: VaultSecretsService,
          useValue: { secrets: signal([]).asReadonly(), refresh: async () => undefined },
        },
        {
          provide: AutofillProfilesService,
          useValue: { profiles: signal([]).asReadonly(), refresh: async () => undefined },
        },
      ],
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

  it('shows content groups while unlocked and navigates with the item query parameter', () => {
    authStatus.set('authenticated');
    unlocked.set(true);
    notes.set([
      {
        id: 'note-1',
        itemType: 'note',
        revision: 1,
        updatedAt: '2026-12-17T00:00:00Z',
        envelopeJson: '{}',
        payload: {
          title: 'Architecture note',
          markdown: 'Alpha processed content',
          tags: ['design'],
          pinned: false,
          attachments: [],
          updatedAt: '2026-12-17T00:00:00Z',
        },
      },
    ]);
    const fixture = createPalette();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'alpha';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Notes');
    expect(text).toContain('Architecture note');
    expect(text).toContain('Alpha processed content');
    const option = fixture.nativeElement.querySelector('[role="option"]') as HTMLElement;
    expect(option.textContent).toContain('Architecture note');
    option.click();
    expect(navigateSpy).toHaveBeenCalledWith('/knowledge?item=note-1');
  });

  it('includes matching quick actions in the default All results', () => {
    const fixture = createPalette();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    input.value = 'theme';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const options = fixture.nativeElement.querySelectorAll(
      '[role="option"]',
    ) as NodeListOf<HTMLElement>;
    expect(options.length).toBe(1);
    expect(options[0]?.textContent).toContain('Toggle light / dark theme');
  });

  it('does not hijack Enter when focus is on a palette button', () => {
    const fixture = createPalette();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const closedSpy = vi.fn();
    fixture.componentInstance.closed.subscribe(closedSpy);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    input.value = 'vault';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const categoryButton = fixture.nativeElement.querySelector(
      '[data-testid="palette-category-links"]',
    ) as HTMLButtonElement;
    categoryButton.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();

    expect(navigateSpy).not.toHaveBeenCalled();
    expect(closedSpy).not.toHaveBeenCalled();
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
