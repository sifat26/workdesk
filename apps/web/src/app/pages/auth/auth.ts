import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiError } from '@workdesk/api-client';
import {
  LucideArrowRight,
  LucideLoaderCircle,
  LucideLock,
  LucideLogOut,
  LucideShieldCheck,
  LucideUser,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';

type AuthMode = 'login' | 'register';

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target.value;
  }
  return '';
}

@Component({
  selector: 'app-auth-page',
  imports: [
    RouterLink,
    LucideArrowRight,
    LucideLoaderCircle,
    LucideLock,
    LucideLogOut,
    LucideShieldCheck,
    LucideUser,
  ],
  templateUrl: './auth.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly mode = signal<AuthMode>('login');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly deviceName = signal('This browser');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly status = this.auth.status;
  protected readonly user = this.auth.user;

  protected setMode(mode: AuthMode): void {
    if (this.busy()) return;
    this.mode.set(mode);
    this.error.set(null);
  }

  protected onEmailInput(event: Event): void {
    this.email.set(fieldValue(event));
  }

  protected onPasswordInput(event: Event): void {
    this.password.set(fieldValue(event));
  }

  protected onDeviceNameInput(event: Event): void {
    this.deviceName.set(fieldValue(event));
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const email = this.email().trim();
    const password = this.password();
    const deviceName = this.deviceName().trim();
    if (email.length === 0 || password.length === 0) {
      this.error.set('Enter your email and password.');
      return;
    }
    if (deviceName.length === 0) {
      this.error.set('Enter a device name.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      if (this.mode() === 'register') {
        await this.auth.register({ email, password, deviceName });
      } else {
        await this.auth.login({ email, password, deviceName });
      }
      this.password.set('');
      await this.router.navigateByUrl('/vault');
    } catch (error) {
      this.error.set(this.describeError(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async signOut(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.logout();
    } finally {
      this.busy.set(false);
    }
  }

  private describeError(error: unknown): string {
    if (error instanceof ApiError) {
      switch (error.code) {
        case 'conflict':
          return 'An account with this email already exists.';
        case 'unauthorized':
          return 'Invalid email or password.';
        case 'invalid_request':
          return 'Check your email, password and device name.';
        default:
          return 'Authentication failed. Please try again.';
      }
    }
    return 'Unable to reach the authentication service.';
  }
}
