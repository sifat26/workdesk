import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { SyncEngineService } from '../../core/sync-engine.service';
import { VaultSecretsService } from '../../core/vault-secrets.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { VaultBackupPanel } from '../../shared/vault-backup-panel';
import { SyncedVault } from './synced-vault';

@Component({ selector: 'app-vault-backup-panel', template: '' })
class BackupStub {}

async function setup() {
  const listeners = new Set<() => void>();
  const vault = {
    unlocked: signal(false),
    busy: signal(false),
    error: signal<string | null>(null),
    bootstrapRequired: signal(false),
    hasRecoveryKey: signal(true),
    lockReason: signal(null),
    clipboardCountdown: signal(null),
    clipboardLabel: signal(null),
    recoverWithKey: vi.fn<(key: string, passphrase: string) => Promise<boolean>>(async () => false),
    onLock: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const secrets = {
    secrets: signal([]),
    unreadable: signal([]),
    loading: signal(false),
    error: signal(null),
    securityHealth: signal({ total: 0, weak: 0, reused: 0 }),
    reusedIds: signal(new Set<string>()),
    refresh: vi.fn(async () => undefined),
  };
  await TestBed.configureTestingModule({
    imports: [SyncedVault],
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: {
          status: signal('authenticated'),
          user: signal({ id: 'test-user', email: 'test@example.test' }),
        },
      },
      { provide: VaultSessionService, useValue: vault },
      { provide: VaultSecretsService, useValue: secrets },
      {
        provide: SyncEngineService,
        useValue: {
          syncing: signal(false),
          pendingCount: signal(0),
          lastSyncedAt: signal(null),
          conflicts: signal([]),
          error: signal(null),
        },
      },
    ],
  })
    .overrideComponent(SyncedVault, {
      remove: { imports: [VaultBackupPanel] },
      add: { imports: [BackupStub] },
    })
    .compileComponents();
  const fixture = TestBed.createComponent(SyncedVault);
  fixture.detectChanges();
  const click = (testId: string) => {
    (fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
  };
  const input = (testId: string, value: string) => {
    const element = fixture.nativeElement.querySelector(
      `[data-testid="${testId}"]`,
    ) as HTMLInputElement;
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  };
  const fill = (confirm = 'new test passphrase') => {
    input('recovery-key-input', 'synthetic recovery key');
    input('recovery-passphrase-input', 'new test passphrase');
    input('recovery-confirm-input', confirm);
  };
  const expectCleared = () => {
    for (const testId of [
      'recovery-key-input',
      'recovery-passphrase-input',
      'recovery-confirm-input',
    ]) {
      expect(
        (fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) as HTMLInputElement)
          .value,
      ).toBe('');
    }
  };
  return { fixture, vault, secrets, listeners, click, fill, expectCleared };
}

afterEach(() => TestBed.resetTestingModule());

describe('SyncedVault recovery', () => {
  it('rejects mismatched passphrases locally and clears all entered secrets', async () => {
    const { fixture, vault, click, fill, expectCleared } = await setup();
    click('recovery-toggle');
    fill('does not match');
    click('recovery-submit');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(vault.recoverWithKey).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('do not match');
    expectCleared();
  });

  it('clears failed recovery attempts and shows the service error', async () => {
    const { fixture, vault, click, fill, expectCleared } = await setup();
    vault.recoverWithKey.mockImplementation(async () => {
      vault.error.set('Incorrect recovery key.');
      return false;
    });
    click('recovery-toggle');
    fill();
    click('recovery-submit');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(vault.recoverWithKey).toHaveBeenCalledWith(
      'synthetic recovery key',
      'new test passphrase',
    );
    expect(fixture.nativeElement.textContent).toContain('Incorrect recovery key.');
    expectCleared();
  });

  it('refreshes secrets through the unlock flow after successful recovery', async () => {
    const { fixture, vault, secrets, click, fill } = await setup();
    vault.recoverWithKey.mockImplementation(async () => {
      vault.unlocked.set(true);
      return true;
    });
    click('recovery-toggle');
    fill();
    click('recovery-submit');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(secrets.refresh).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.querySelector('[data-testid="recovery-key-input"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Vault recovered.');
  });

  it('clears recovery fields when collapsed or locked', async () => {
    const { fixture, listeners, click, fill, expectCleared } = await setup();
    click('recovery-toggle');
    fill();
    click('recovery-toggle');
    click('recovery-toggle');
    expectCleared();
    fill();
    for (const listener of listeners) listener();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="recovery-key-input"]')).toBeNull();
    click('recovery-toggle');
    expectCleared();
  });

  it('clears entered secrets on navigation and ignores an outstanding recovery completion', async () => {
    const { fixture, vault, secrets, listeners, click, fill } = await setup();
    let resolve!: (recovered: boolean) => void;
    vault.recoverWithKey.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    click('recovery-toggle');
    fill();
    click('recovery-submit');
    const state = fixture.componentInstance as unknown as {
      recoveryKey: () => string;
      recoveryPassphrase: () => string;
      recoveryConfirm: () => string;
    };
    fixture.destroy();
    expect(listeners.size).toBe(0);
    expect([state.recoveryKey(), state.recoveryPassphrase(), state.recoveryConfirm()]).toEqual([
      '',
      '',
      '',
    ]);
    vault.unlocked.set(true);
    resolve(true);
    await Promise.resolve();
    expect(secrets.refresh).not.toHaveBeenCalled();
  });
});
