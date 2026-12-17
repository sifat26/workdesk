import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../core/auth.service';
import { VaultSessionService } from '../core/vault-session.service';
import { VaultRecoveryPanel } from './vault-recovery-panel';

const TEST_KEY = 'WDK1-SYNTHETIC-UI-TEST-KEY';

async function setup() {
  const listeners = new Set<() => void>();
  const vault = {
    unlocked: signal(true),
    hasRecoveryKey: signal(false),
    busy: signal(false),
    error: signal<string | null>(null),
    generateRecoveryKey: vi.fn(async (): Promise<string | null> => {
      vault.hasRecoveryKey.set(true);
      return TEST_KEY;
    }),
    copySecret: vi.fn(async () => true),
    onLock: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  await TestBed.configureTestingModule({
    imports: [VaultRecoveryPanel],
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: { user: signal({ id: 'test-user', email: 'test@example.test' }) },
      },
      { provide: VaultSessionService, useValue: vault },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(VaultRecoveryPanel);
  fixture.detectChanges();
  const click = (testId: string) => {
    (fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
  };
  const lock = () => {
    vault.unlocked.set(false);
    for (const listener of listeners) listener();
    fixture.detectChanges();
  };
  return { fixture, vault, click, lock, listeners };
}

afterEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

describe('VaultRecoveryPanel', () => {
  it('shows a generated key once, copies through the vault service and downloads a plaintext kit', async () => {
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:recovery-test');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    let filename = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      filename = this.download;
    });
    const { fixture, vault, click } = await setup();
    expect(fixture.nativeElement.textContent).toContain('Not configured');
    click('recovery-generate');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Configured');
    expect(
      fixture.nativeElement.querySelector('[data-testid="generated-recovery-key"]').textContent,
    ).toBe(TEST_KEY);

    click('recovery-copy');
    await fixture.whenStable();
    expect(vault.copySecret).toHaveBeenCalledWith(TEST_KEY, 'recovery key');
    click('recovery-download');
    expect(filename).toMatch(/^workdesk-recovery-kit-\d{4}-\d{2}-\d{2}\.txt$/u);
    const blob = createUrl.mock.calls[0]?.[0] as Blob;
    const text = await blob.text();
    expect(text).toContain('Account: test@example.test');
    expect(text).toContain(TEST_KEY);
    expect(revokeUrl).toHaveBeenCalledWith('blob:recovery-test');

    click('recovery-hide');
    expect(fixture.nativeElement.textContent).not.toContain(TEST_KEY);
    expect(fixture.nativeElement.querySelector('[data-testid="recovery-copy"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="recovery-download"]')).toBeNull();
  });

  it('requires a warning confirmation before rotating an existing key', async () => {
    const { fixture, vault, click } = await setup();
    vault.hasRecoveryKey.set(true);
    fixture.detectChanges();
    click('recovery-generate');
    expect(vault.generateRecoveryKey).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('invalidates your old key');
    click('recovery-rotate-cancel');
    expect(vault.generateRecoveryKey).not.toHaveBeenCalled();
    click('recovery-generate');
    click('recovery-rotate-confirm');
    await fixture.whenStable();
    expect(vault.generateRecoveryKey).toHaveBeenCalledOnce();
  });

  it('clears the key on lock and never reveals it again after unlocking', async () => {
    const { fixture, vault, click, lock } = await setup();
    click('recovery-generate');
    await fixture.whenStable();
    fixture.detectChanges();
    lock();
    expect(fixture.nativeElement.textContent).not.toContain(TEST_KEY);
    expect(
      fixture.nativeElement.querySelector('[data-testid="recovery-unlock-link"]'),
    ).not.toBeNull();
    vault.unlocked.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain(TEST_KEY);
  });

  it('discards a generation response that finishes after a lock and unlock', async () => {
    const { fixture, vault, click, lock } = await setup();
    let resolve!: (key: string) => void;
    vault.generateRecoveryKey.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    click('recovery-generate');
    lock();
    vault.unlocked.set(true);
    resolve(TEST_KEY);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain(TEST_KEY);
  });

  it('discards generation after destruction and unsubscribes its lock listener', async () => {
    const { fixture, vault, click, listeners } = await setup();
    let resolve!: (key: string) => void;
    vault.generateRecoveryKey.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    click('recovery-generate');
    const generated = (fixture.componentInstance as unknown as { generated: () => unknown })
      .generated;
    fixture.destroy();
    expect(listeners.size).toBe(0);
    resolve(TEST_KEY);
    await Promise.resolve();
    expect(generated()).toBeNull();
  });
});
