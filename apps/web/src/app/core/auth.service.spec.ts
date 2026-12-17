import { TestBed } from '@angular/core/testing';
import {
  ApiError,
  type AuthResponse,
  type MeResponse,
  type WorkDeskApiClient,
} from '@workdesk/api-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from './api-client';
import { AuthService } from './auth.service';

const AUTH_RESPONSE: AuthResponse = {
  accessToken: 'token-1',
  expiresAt: '2026-12-17T05:00:00Z',
  userId: '11111111-1111-1111-1111-111111111111',
  email: 'user@example.com',
  deviceId: '22222222-2222-2222-2222-222222222222',
  deviceName: 'Laptop',
  refreshTokenExpiresAt: '2026-12-31T05:00:00Z',
};

const ME_RESPONSE: MeResponse = {
  userId: AUTH_RESPONSE.userId,
  email: AUTH_RESPONSE.email,
  deviceId: AUTH_RESPONSE.deviceId,
  hasVaultBootstrap: false,
};

function createApi() {
  return {
    register: vi.fn(),
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
    me: vi.fn(),
  };
}

function setup() {
  const api = createApi();
  TestBed.configureTestingModule({
    providers: [{ provide: API_CLIENT, useValue: api as unknown as WorkDeskApiClient }],
  });
  const auth = TestBed.inject(AuthService);
  return { api, auth };
}

describe('AuthService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('authenticates with register and keeps the access token in memory only', async () => {
    const { api, auth } = setup();
    api.register.mockResolvedValue(AUTH_RESPONSE);
    api.me.mockResolvedValue(ME_RESPONSE);

    await auth.register({ email: 'user@example.com', password: 'password', deviceName: 'Laptop' });

    expect(api.register).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password',
      deviceName: 'Laptop',
    });
    expect(api.me).toHaveBeenCalledWith('token-1');
    expect(auth.status()).toBe('authenticated');
    expect(auth.accessToken()).toBe('token-1');
    expect(auth.user()).toEqual({
      id: AUTH_RESPONSE.userId,
      email: AUTH_RESPONSE.email,
      deviceId: AUTH_RESPONSE.deviceId,
      hasVaultBootstrap: false,
    });
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(JSON.stringify(localStorage)).not.toContain('token-1');
  });

  it('authenticates with login and restores a session through refresh on reload', async () => {
    const { api, auth } = setup();
    api.login.mockResolvedValue(AUTH_RESPONSE);
    api.me.mockResolvedValue(ME_RESPONSE);

    await auth.login({ email: 'user@example.com', password: 'password', deviceName: 'Laptop' });

    expect(api.login).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'password',
      deviceName: 'Laptop',
    });
    expect(auth.status()).toBe('authenticated');
    expect(auth.accessToken()).toBe('token-1');

    TestBed.resetTestingModule();
    const restored = setup();
    restored.api.refresh.mockResolvedValue(AUTH_RESPONSE);
    restored.api.me.mockResolvedValue(ME_RESPONSE);
    expect(restored.auth.status()).toBe('loading');
    await restored.auth.initialize();
    expect(restored.api.refresh).toHaveBeenCalledTimes(1);
    expect(restored.auth.status()).toBe('authenticated');
    expect(restored.auth.accessToken()).toBe('token-1');
  });

  it('marks the session unauthenticated when reload refresh fails', async () => {
    const { api, auth } = setup();
    api.refresh.mockRejectedValue(new ApiError(401, 'unauthorized'));

    await auth.initialize();

    expect(auth.status()).toBe('unauthenticated');
    expect(auth.user()).toBeNull();
    expect(auth.accessToken()).toBeNull();
  });

  it('refreshes once for concurrent 401 responses and retries each operation once', async () => {
    const { api, auth } = setup();
    api.refresh.mockResolvedValueOnce(AUTH_RESPONSE);
    api.me.mockResolvedValueOnce(ME_RESPONSE);
    await auth.initialize();

    const refreshedResponse: AuthResponse = { ...AUTH_RESPONSE, accessToken: 'token-2' };
    api.refresh.mockResolvedValue(refreshedResponse);
    api.me.mockResolvedValue(ME_RESPONSE);
    api.refresh.mockClear();
    api.me.mockClear();

    const operation = vi.fn(async (token: string) => {
      if (token === 'token-1') throw new ApiError(401, 'unauthorized');
      return token;
    });

    const [first, second] = await Promise.all([auth.withAuth(operation), auth.withAuth(operation)]);

    expect(first).toBe('token-2');
    expect(second).toBe('token-2');
    expect(api.refresh).toHaveBeenCalledTimes(1);
    expect(operation).toHaveBeenCalledTimes(4);
    expect(auth.accessToken()).toBe('token-2');
  });

  it('logs out, revokes the refresh token and notifies session listeners', async () => {
    const { api, auth } = setup();
    api.refresh.mockResolvedValue(AUTH_RESPONSE);
    api.me.mockResolvedValue(ME_RESPONSE);
    await auth.initialize();
    api.logout.mockResolvedValue(true);
    const cleared = vi.fn();
    auth.onSessionCleared(cleared);

    await auth.logout();

    expect(api.logout).toHaveBeenCalledWith('token-1');
    expect(auth.status()).toBe('unauthenticated');
    expect(auth.accessToken()).toBeNull();
    expect(auth.user()).toBeNull();
    expect(cleared).toHaveBeenCalledTimes(1);
  });

  it('updates vault bootstrap state on the current user', async () => {
    const { api, auth } = setup();
    api.refresh.mockResolvedValue(AUTH_RESPONSE);
    api.me.mockResolvedValue(ME_RESPONSE);
    await auth.initialize();

    auth.setVaultBootstrapped(true);

    expect(auth.user()?.hasVaultBootstrap).toBe(true);
  });
});
