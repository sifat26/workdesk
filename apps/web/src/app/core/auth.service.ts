import { computed, inject, Injectable, signal } from '@angular/core';
import { ApiError, type RegisterInput } from '@workdesk/api-client';
import { API_CLIENT } from './api-client';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly deviceId: string;
  readonly hasVaultBootstrap: boolean;
}

export interface LoginCredentials {
  readonly email: string;
  readonly password: string;
  readonly deviceId?: string;
  readonly deviceName?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(API_CLIENT);
  private readonly accessTokenState = signal<string | null>(null);
  private readonly userState = signal<AuthUser | null>(null);
  private readonly statusState = signal<AuthStatus>('loading');

  private initializePromise: Promise<void> | null = null;
  private refreshPromise: Promise<boolean> | null = null;
  private readonly sessionClearedListeners = new Set<() => void>();

  readonly accessToken = this.accessTokenState.asReadonly();
  readonly user = this.userState.asReadonly();
  readonly status = this.statusState.asReadonly();
  readonly isAuthenticated = computed(() => this.statusState() === 'authenticated');

  onSessionCleared(listener: () => void): () => void {
    this.sessionClearedListeners.add(listener);
    return () => {
      this.sessionClearedListeners.delete(listener);
    };
  }

  initialize(): Promise<void> {
    if (this.initializePromise === null) {
      this.initializePromise = (async () => {
        const restored = await this.refresh();
        if (!restored) this.clearSession();
      })();
    }
    return this.initializePromise;
  }

  async register(input: RegisterInput): Promise<void> {
    const response = await this.api.register(input);
    await this.applyAuthResponse(response.accessToken);
  }

  async login(input: LoginCredentials): Promise<void> {
    const response = await this.api.login(input);
    await this.applyAuthResponse(response.accessToken);
  }

  refresh(): Promise<boolean> {
    if (this.refreshPromise === null) {
      this.refreshPromise = this.performRefresh().finally(() => {
        this.refreshPromise = null;
      });
    }
    return this.refreshPromise;
  }

  async logout(): Promise<void> {
    const token = this.accessTokenState();
    if (token !== null) {
      try {
        await this.api.logout(token);
      } catch {
        // The local session is cleared regardless of server availability.
      }
    }
    this.clearSession();
  }

  async withAuth<T>(operation: (token: string) => Promise<T>): Promise<T> {
    const token = this.accessTokenState();
    if (token === null) {
      throw new ApiError(401, 'unauthorized', 'Authentication is required.');
    }
    try {
      return await operation(token);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        const refreshed = await this.refresh();
        if (refreshed) {
          const refreshedToken = this.accessTokenState();
          if (refreshedToken !== null) return operation(refreshedToken);
        }
      }
      throw error;
    }
  }

  setVaultBootstrapped(hasVaultBootstrap: boolean): void {
    this.userState.update((current) =>
      current === null ? null : { ...current, hasVaultBootstrap },
    );
  }

  private async performRefresh(): Promise<boolean> {
    try {
      const response = await this.api.refresh();
      await this.applyAuthResponse(response.accessToken);
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  private async applyAuthResponse(accessToken: string): Promise<void> {
    try {
      const me = await this.api.me(accessToken);
      this.accessTokenState.set(accessToken);
      this.userState.set({
        id: me.userId,
        email: me.email,
        deviceId: me.deviceId,
        hasVaultBootstrap: me.hasVaultBootstrap,
      });
      this.statusState.set('authenticated');
    } catch (error) {
      this.clearSession();
      throw error;
    }
  }

  private clearSession(): void {
    this.accessTokenState.set(null);
    this.userState.set(null);
    this.statusState.set('unauthenticated');
    for (const listener of this.sessionClearedListeners) listener();
  }
}
