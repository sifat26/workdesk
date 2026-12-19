import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, type DeviceResponse } from '@workdesk/api-client';
import {
  LucideCheck,
  LucideInfo,
  LucideLaptop,
  LucideLoaderCircle,
  LucideLogOut,
  LucideMoon,
  LucidePalette,
  LucidePlus,
  LucideShieldCheck,
  LucideSun,
  LucideTrash,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { DevicesService } from '../../core/devices.service';
import {
  ACCENT_PRESETS,
  ThemeService,
  type AccentName,
  type Theme,
} from '../../core/theme.service';
import { ToastService } from '../../core/toast.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { VaultBackupPanel } from '../../shared/vault-backup-panel';
import { VaultRecoveryPanel } from '../../shared/vault-recovery-panel';

function fieldValue(event: Event): string {
  const target = event.target;
  return target instanceof HTMLInputElement ? target.value : '';
}

@Component({
  selector: 'app-settings-page',
  imports: [
    RouterLink,
    LucideCheck,
    LucideInfo,
    LucideLaptop,
    LucideLoaderCircle,
    LucideLogOut,
    LucideMoon,
    LucidePalette,
    LucidePlus,
    LucideShieldCheck,
    LucideSun,
    LucideTrash,
    VaultBackupPanel,
    VaultRecoveryPanel,
  ],
  templateUrl: './settings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  protected readonly themeService = inject(ThemeService);
  private readonly auth = inject(AuthService);
  private readonly devicesService = inject(DevicesService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly toasts = inject(ToastService);

  protected readonly accentPresets = ACCENT_PRESETS;
  protected readonly status = this.auth.status;
  protected readonly user = this.auth.user;
  protected readonly autolockMinutes = this.vaultSession.autolockMinutes;
  protected readonly autolockOptions = [
    { value: 0, label: 'Off' },
    { value: 5, label: '5 minutes' },
    { value: 15, label: '15 minutes' },
    { value: 30, label: '30 minutes' },
  ] as const;
  protected readonly devices = signal<readonly DeviceResponse[]>([]);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly deviceName = signal('');
  protected readonly confirmRevokeId = signal<string | null>(null);

  constructor() {
    void this.auth.initialize().then(() => {
      if (this.auth.user() !== null) void this.loadDevices();
    });
  }

  protected setTheme(theme: Theme): void {
    this.themeService.setTheme(theme);
    this.toasts.show(
      theme === 'dark' ? 'Soft Charcoal Dark Mode' : 'Warm Paper Light Mode',
      'Theme preference saved on this device.',
      'info',
    );
  }

  protected setAccent(accent: AccentName): void {
    this.themeService.setAccent(accent);
    const preset = ACCENT_PRESETS.find((entry) => entry.id === accent);
    if (preset !== undefined) {
      this.toasts.show(`${preset.label} accent`, 'Applied across every WorkDesk module.', 'info');
    }
  }

  protected onDeviceNameInput(event: Event): void {
    this.deviceName.set(fieldValue(event));
  }

  protected onAutolockChange(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const parsed = Number.parseInt(target.value, 10);
    if (!Number.isInteger(parsed)) return;
    try {
      this.vaultSession.setAutolockMinutes(parsed);
    } catch {
      // Invalid values are ignored; the select only offers supported options.
    }
  }

  protected async enrollDevice(): Promise<void> {
    if (this.busy()) return;
    const name = this.deviceName().trim();
    if (name.length === 0) {
      this.error.set('Enter a device name to enroll.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.devicesService.enroll(name);
      this.deviceName.set('');
      await this.loadDevices();
      this.toasts.show(
        'Device enrolled',
        'A new refresh token was issued for this device.',
        'success',
      );
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected askRevoke(deviceId: string): void {
    this.confirmRevokeId.set(deviceId);
  }

  protected cancelRevoke(): void {
    this.confirmRevokeId.set(null);
  }

  protected async revokeDevice(deviceId: string): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.devicesService.revoke(deviceId);
      this.confirmRevokeId.set(null);
      await this.loadDevices();
      this.toasts.show(
        'Device revoked',
        'Its active refresh tokens are no longer valid.',
        'warning',
      );
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    await this.auth.logout();
  }

  private async loadDevices(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.devices.set(await this.devicesService.list());
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      this.loading.set(false);
    }
  }

  private describeError(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 401) return 'Your session expired. Sign in again.';
      if (error.status === 404) return 'That device was not found.';
      if (error.status === 400) return 'Check the device details and try again.';
      return 'The device request failed. Please try again.';
    }
    return 'Unable to reach the device service.';
  }
}
