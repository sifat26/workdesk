import { computed, inject, Injectable, signal } from '@angular/core';
import { VaultSessionService } from './vault-session.service';

export type AiProvider = 'gemini' | 'openai-compatible';

export type AssistantAction =
  'summarize' | 'explain-code' | 'translate' | 'fix-grammar' | 'action-items' | 'custom';

export interface AiPromptConfig {
  readonly provider: AiProvider;
  readonly apiKey: string;
  readonly baseUrl?: string | null;
  readonly model: string;
}

export interface AiRequestDescriptor {
  readonly url: string;
  readonly init: RequestInit;
}

const DEFAULT_BASE_URLS: Record<AiProvider, string> = {
  gemini: 'https://generativelanguage.googleapis.com',
  'openai-compatible': 'https://api.openai.com/v1',
};

export class AiAssistantError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'AiAssistantError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function defaultAiBaseUrl(provider: AiProvider): string {
  return DEFAULT_BASE_URLS[provider];
}

export function validateAiBaseUrl(
  raw: string | null | undefined,
  provider: AiProvider = 'openai-compatible',
): string {
  const trimmed = (raw ?? '').trim();
  if (trimmed.length === 0) return DEFAULT_BASE_URLS[provider];
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AiAssistantError(
      'invalid_base_url',
      'Enter a valid https:// AI base URL (or loopback http://127.0.0.1/localhost).',
    );
  }
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    throw new AiAssistantError('invalid_base_url', 'AI base URL must not include credentials.');
  }
  if (parsed.search.length > 0 || parsed.hash.length > 0) {
    throw new AiAssistantError('invalid_base_url', 'AI base URL must not include query or hash.');
  }
  const hostname = parsed.hostname.toLowerCase();
  const isHttps = parsed.protocol === 'https:';
  const isLoopbackHttp =
    parsed.protocol === 'http:' && (hostname === '127.0.0.1' || hostname === 'localhost');
  if (!isHttps && !isLoopbackHttp) {
    throw new AiAssistantError(
      'invalid_base_url',
      'AI base URL must use https:// or loopback http://127.0.0.1/localhost.',
    );
  }
  if (provider === 'gemini' && !isHttps) {
    throw new AiAssistantError('invalid_base_url', 'Gemini base URL must use https://.');
  }
  return parsed.toString().replace(/\/+$/u, '');
}

export function buildAiRequest(config: AiPromptConfig, prompt: string): AiRequestDescriptor {
  const apiKey = config.apiKey.trim();
  if (apiKey.length === 0) {
    throw new AiAssistantError('missing_api_key', 'Enter your own AI API key first.');
  }
  const model = config.model.trim();
  if (model.length === 0) {
    throw new AiAssistantError('missing_model', 'Enter a model name first.');
  }
  const baseUrl = validateAiBaseUrl(config.baseUrl ?? '', config.provider);
  if (config.provider === 'gemini') {
    const encodedModel = encodeURIComponent(model);
    const endpoint = `${baseUrl}/v1beta/models/${encodedModel}:generateContent`;
    return {
      url: endpoint,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        }),
      },
    };
  }
  return {
    url: `${baseUrl}/chat/completions`,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
      }),
    },
  };
}

function invalidResponseError(): AiAssistantError {
  return new AiAssistantError(
    'invalid_response',
    'The AI provider returned an unexpected response.',
  );
}

export function parseGeminiResponse(payload: unknown): string {
  if (!isRecord(payload)) throw invalidResponseError();
  const candidates = payload['candidates'];
  if (!Array.isArray(candidates)) throw invalidResponseError();
  const texts: string[] = [];
  for (const candidate of candidates) {
    if (!isRecord(candidate)) continue;
    const content = candidate['content'];
    if (!isRecord(content)) continue;
    const parts = content['parts'];
    if (!Array.isArray(parts)) continue;
    for (const part of parts) {
      if (isRecord(part) && typeof part['text'] === 'string') texts.push(part['text']);
    }
  }
  const output = texts.join('').trim();
  if (output.length === 0) {
    throw new AiAssistantError(
      'empty_response',
      'The AI provider returned no text. The prompt may have been blocked or the model returned an empty response.',
    );
  }
  return output;
}

export function parseOpenAiCompatibleResponse(payload: unknown): string {
  if (!isRecord(payload)) throw invalidResponseError();
  const choices = payload['choices'];
  if (!Array.isArray(choices) || choices.length === 0) throw invalidResponseError();
  const first = choices[0];
  if (!isRecord(first)) throw invalidResponseError();
  const message = first['message'];
  if (!isRecord(message)) throw invalidResponseError();
  const content = message['content'];
  let output = '';
  if (typeof content === 'string') {
    output = content.trim();
  } else if (Array.isArray(content)) {
    const pieces: string[] = [];
    for (const part of content) {
      if (isRecord(part) && typeof part['text'] === 'string') pieces.push(part['text']);
    }
    output = pieces.join('').trim();
  }
  if (output.length === 0) {
    throw new AiAssistantError(
      'empty_response',
      'The AI provider returned no text. The model may have returned an empty response.',
    );
  }
  return output;
}

function sanitizedHttpError(status: number): AiAssistantError {
  if (status === 400) {
    return new AiAssistantError(
      'provider_rejected_request',
      'The AI provider rejected the request. Check the model name and prompt.',
    );
  }
  if (status === 401 || status === 403) {
    return new AiAssistantError(
      'invalid_api_key',
      'The AI provider rejected the API key or permissions.',
    );
  }
  if (status === 404) {
    return new AiAssistantError(
      'endpoint_not_found',
      'The AI provider endpoint or model was not found.',
    );
  }
  if (status === 429) {
    return new AiAssistantError(
      'rate_limited',
      'The AI provider rate limit was reached. Try again later.',
    );
  }
  if (status >= 500) {
    return new AiAssistantError(
      'provider_unavailable',
      'The AI provider is temporarily unavailable. Try again later.',
    );
  }
  return new AiAssistantError('provider_error', 'The AI provider request failed.');
}

export function buildAssistantPrompt(
  action: AssistantAction,
  text: string,
  customInstruction = '',
): string {
  switch (action) {
    case 'summarize':
      return `Summarize the following text concisely:\n\n${text}`;
    case 'explain-code':
      return `Explain the following code clearly, including its purpose and key steps:\n\n${text}`;
    case 'translate': {
      const hasBengali = /[\u0980-\u09ff]/u.test(text);
      return hasBengali
        ? `Translate the following Bengali text into English:\n\n${text}`
        : `Translate the following English text into Bengali:\n\n${text}`;
    }
    case 'fix-grammar':
      return `Fix grammar and spelling while preserving the original meaning:\n\n${text}`;
    case 'action-items':
      return `Extract clear action items from the following text, including owners or dates when present:\n\n${text}`;
    case 'custom': {
      const instruction = customInstruction.trim();
      return instruction.length > 0
        ? `${instruction}\n\n${text}`
        : `Help with the following text:\n\n${text}`;
    }
  }
}

@Injectable({ providedIn: 'root' })
export class AiAssistantService {
  private readonly vaultSession = inject(VaultSessionService);

  readonly provider = signal<AiProvider | null>(null);
  readonly apiKey = signal<string | null>(null);
  readonly baseUrl = signal('');
  readonly model = signal('');
  readonly configured = computed(
    () =>
      this.provider() !== null &&
      (this.apiKey()?.length ?? 0) > 0 &&
      this.model().trim().length > 0,
  );

  constructor() {
    this.vaultSession.onLock(() => {
      this.clearApiKey();
    });
  }

  setProvider(provider: AiProvider | null): void {
    this.provider.set(provider);
  }

  setApiKey(apiKey: string): void {
    this.apiKey.set(apiKey.length > 0 ? apiKey : null);
  }

  clearApiKey(): void {
    this.apiKey.set(null);
  }

  setBaseUrl(baseUrl: string): void {
    this.baseUrl.set(baseUrl);
  }

  setModel(model: string): void {
    this.model.set(model);
  }

  async sendPrompt(
    prompt: string,
    options: { readonly fetchImpl?: typeof fetch; readonly signal?: AbortSignal } = {},
  ): Promise<string> {
    const provider = this.provider();
    if (provider === null) {
      throw new AiAssistantError('missing_provider', 'Select an AI provider first.');
    }
    const apiKey = this.apiKey() ?? '';
    const request = buildAiRequest(
      {
        provider,
        apiKey,
        baseUrl: this.baseUrl(),
        model: this.model(),
      },
      prompt,
    );
    const fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    let response: Response;
    try {
      const init: RequestInit = {
        ...request.init,
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      };
      response = await fetchImpl(request.url, init);
    } catch {
      throw new AiAssistantError(
        'network_error',
        'Unable to reach the AI provider. Check your connection and base URL.',
      );
    }
    if (!response.ok) throw sanitizedHttpError(response.status);
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw invalidResponseError();
    }
    return provider === 'gemini'
      ? parseGeminiResponse(payload)
      : parseOpenAiCompatibleResponse(payload);
  }
}
