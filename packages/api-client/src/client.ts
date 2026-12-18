import type {
  ApiErrorBody,
  AuthResponse,
  CreateShareInput,
  DeviceResponse,
  EnrollDeviceInput,
  LoginInput,
  MailStatusResponse,
  MeResponse,
  PublicShare,
  RegisterInput,
  SendMailInput,
  SendMailResponse,
  ShareMetadata,
  SyncChangesParams,
  SyncMutationInput,
  SyncPullResponse,
  SyncPushResponse,
  UpdateShareInput,
  VaultBootstrapInput,
  VaultBootstrapResponse,
} from './types.js';

export class ApiError extends Error {
  readonly status: number;

  readonly code: string;

  constructor(status: number, code: string, message?: string | null) {
    super(message ?? code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiClientOptions {
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
}

interface RequestOptions {
  readonly token?: string | null;
  readonly body?: unknown;
  readonly query?: Readonly<Record<string, string | number | undefined>>;
  readonly signal?: AbortSignal;
}

interface EnvelopeLike {
  readonly success: boolean;
  readonly data?: unknown;
  readonly error?: ApiErrorBody | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEnvelopeLike(value: unknown): value is EnvelopeLike {
  if (!isRecord(value)) return false;
  return typeof value['success'] === 'boolean';
}

export class WorkDeskApiClient {
  private readonly baseUrl: string;

  private readonly fetchImpl: typeof fetch;

  constructor(options: ApiClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    this.fetchImpl = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  }

  register(input: RegisterInput): Promise<AuthResponse> {
    return this.request<AuthResponse>('POST', '/api/v1/auth/register', {
      body: {
        email: input.email,
        password: input.password,
        deviceName: input.deviceName,
      },
    });
  }

  login(input: LoginInput): Promise<AuthResponse> {
    return this.request<AuthResponse>('POST', '/api/v1/auth/login', {
      body: {
        email: input.email,
        password: input.password,
        deviceId: input.deviceId ?? null,
        deviceName: input.deviceName ?? null,
      },
    });
  }

  refresh(): Promise<AuthResponse> {
    return this.request<AuthResponse>('POST', '/api/v1/auth/refresh');
  }

  logout(token: string): Promise<boolean> {
    return this.request<boolean>('POST', '/api/v1/auth/logout', { token });
  }

  me(token: string): Promise<MeResponse> {
    return this.request<MeResponse>('GET', '/api/v1/auth/me', { token });
  }

  listDevices(token: string): Promise<DeviceResponse[]> {
    return this.request<DeviceResponse[]>('GET', '/api/v1/devices', { token });
  }

  enrollDevice(token: string, input: EnrollDeviceInput): Promise<DeviceResponse> {
    return this.request<DeviceResponse>('POST', '/api/v1/devices/enroll', {
      token,
      body: { name: input.name },
    });
  }

  revokeDevice(token: string, deviceId: string): Promise<boolean> {
    return this.request<boolean>('DELETE', `/api/v1/devices/${encodeURIComponent(deviceId)}`, {
      token,
    });
  }

  getVaultBootstrap(token: string): Promise<VaultBootstrapResponse> {
    return this.request<VaultBootstrapResponse>('GET', '/api/v1/vault/bootstrap', { token });
  }

  putVaultBootstrap(token: string, input: VaultBootstrapInput): Promise<VaultBootstrapResponse> {
    return this.request<VaultBootstrapResponse>('PUT', '/api/v1/vault/bootstrap', {
      token,
      body: {
        vaultKdfSalt: input.vaultKdfSalt,
        vaultKdfParamsJson: input.vaultKdfParamsJson,
        encryptedVaultKeyJson: input.encryptedVaultKeyJson,
      },
    });
  }

  getSyncChanges(token: string, params: SyncChangesParams = {}): Promise<SyncPullResponse> {
    return this.request<SyncPullResponse>('GET', '/api/v1/sync/changes', {
      token,
      query: {
        since: params.since,
        limit: params.limit,
      },
    });
  }

  pushSync(token: string, mutations: readonly SyncMutationInput[]): Promise<SyncPushResponse> {
    return this.request<SyncPushResponse>('POST', '/api/v1/sync/push', {
      token,
      body: {
        mutations: mutations.map((mutation) => ({
          id: mutation.id,
          itemType: mutation.itemType,
          expectedRevision: mutation.expectedRevision,
          envelopeJson: mutation.envelopeJson,
          deleted: mutation.deleted,
        })),
      },
    });
  }

  getMailStatus(token: string): Promise<MailStatusResponse> {
    return this.request<MailStatusResponse>('GET', '/api/v1/mail/status', { token });
  }

  sendMail(token: string, input: SendMailInput): Promise<SendMailResponse> {
    return this.request<SendMailResponse>('POST', '/api/v1/mail/send', {
      token,
      body: input,
    });
  }

  createShare(token: string, input: CreateShareInput): Promise<ShareMetadata> {
    return this.request<ShareMetadata>('POST', '/api/v1/shares', {
      token,
      body: input,
    });
  }

  listShares(token: string): Promise<ShareMetadata[]> {
    return this.request<ShareMetadata[]>('GET', '/api/v1/shares', { token });
  }

  updateShare(token: string, slug: string, input: UpdateShareInput): Promise<ShareMetadata> {
    return this.request<ShareMetadata>('PUT', `/api/v1/shares/${encodeURIComponent(slug)}`, {
      token,
      body: input,
    });
  }

  deleteShare(token: string, slug: string): Promise<boolean> {
    return this.request<boolean>('DELETE', `/api/v1/shares/${encodeURIComponent(slug)}`, {
      token,
    });
  }

  getPublicShare(slug: string): Promise<PublicShare> {
    return this.request<PublicShare>('GET', `/api/v1/shares/${encodeURIComponent(slug)}`);
  }

  private async request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    const url = this.buildUrl(path, options.query);
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.token) headers['Authorization'] = `Bearer ${options.token}`;

    const init: RequestInit = {
      method,
      headers,
      credentials: 'include',
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    };
    const response = await this.fetchImpl(url, init);
    const text = await response.text();
    const payload = this.parseJson(text);
    if (!response.ok) {
      const envelopeError = isEnvelopeLike(payload) ? payload.error : undefined;
      const code =
        envelopeError !== null && envelopeError !== undefined
          ? envelopeError.code
          : response.status === 401
            ? 'unauthorized'
            : response.status === 403
              ? 'forbidden'
              : 'request_failed';
      const message =
        envelopeError !== null && envelopeError !== undefined ? envelopeError.message : null;
      throw new ApiError(response.status, code, message);
    }
    if (payload === undefined) return undefined as T;
    if (isEnvelopeLike(payload)) {
      if (!payload.success) {
        const error = payload.error;
        throw new ApiError(
          response.status,
          error?.code ?? 'request_failed',
          error?.message ?? null,
        );
      }
      return payload.data as T;
    }
    return payload as T;
  }

  private buildUrl(
    path: string,
    query?: Readonly<Record<string, string | number | undefined>>,
  ): string {
    const params = new URLSearchParams();
    if (query !== undefined) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) params.append(key, String(value));
      }
    }
    const queryString = params.toString();
    const suffix = queryString === '' ? '' : `?${queryString}`;
    return `${this.baseUrl}${path}${suffix}`;
  }

  private parseJson(text: string): unknown {
    if (text.trim() === '') return undefined;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }
}
