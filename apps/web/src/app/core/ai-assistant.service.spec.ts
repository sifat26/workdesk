import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiAssistantError,
  AiAssistantService,
  buildAiRequest,
  buildAssistantPrompt,
  parseGeminiResponse,
  parseOpenAiCompatibleResponse,
  validateAiBaseUrl,
} from './ai-assistant.service';
import { VaultSessionService } from './vault-session.service';

interface CapturedRequest {
  readonly url: string;
  readonly init: RequestInit;
}

function fakeResponse(options: {
  readonly ok?: boolean;
  readonly status?: number;
  readonly payload?: unknown;
}): Response {
  const ok = options.ok ?? true;
  return {
    ok,
    status: options.status ?? (ok ? 200 : 500),
    json: async () => {
      if (options.payload instanceof Error) throw options.payload;
      return options.payload;
    },
  } as unknown as Response;
}

function headersOf(init: RequestInit): Record<string, string> {
  return (init.headers ?? {}) as unknown as Record<string, string>;
}

let lockListener: (() => void) | undefined;

function setup() {
  lockListener = undefined;
  const vaultStub = {
    onLock: vi.fn((listener: () => void) => {
      lockListener = listener;
      return () => undefined;
    }),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: VaultSessionService, useValue: vaultStub }],
  });
  const service = TestBed.inject(AiAssistantService);
  return { service };
}

describe('AI assistant service', () => {
  beforeEach(() => {
    lockListener = undefined;
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('validates base URLs strictly for https or loopback http only', () => {
    expect(validateAiBaseUrl('https://api.example.com/v1/', 'openai-compatible')).toBe(
      'https://api.example.com/v1',
    );
    expect(validateAiBaseUrl('http://127.0.0.1:11434/v1', 'openai-compatible')).toBe(
      'http://127.0.0.1:11434/v1',
    );
    expect(validateAiBaseUrl('http://localhost:1234/v1', 'openai-compatible')).toBe(
      'http://localhost:1234/v1',
    );
    expect(validateAiBaseUrl('', 'gemini')).toBe('https://generativelanguage.googleapis.com');
    expect(validateAiBaseUrl('', 'openai-compatible')).toBe('https://api.openai.com/v1');

    for (const invalid of [
      'http://example.com/v1',
      'javascript:alert(1)',
      'data:text/plain,hi',
      'ftp://example.com/v1',
      'https://user:pass@example.com/v1',
      'https://example.com/v1?key=1',
      'not a url',
    ]) {
      expect(() => validateAiBaseUrl(invalid, 'openai-compatible')).toThrow(AiAssistantError);
    }
    expect(() => validateAiBaseUrl('http://localhost:1234/v1', 'gemini')).toThrow(AiAssistantError);
  });

  it('sends Gemini generateContent requests and parses candidate text', async () => {
    const { service } = setup();
    service.setProvider('gemini');
    service.setApiKey('gemini-secret-key');
    service.setModel('gemini-test-model');
    service.setBaseUrl('https://generativelanguage.example');
    const calls: CapturedRequest[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      return fakeResponse({
        payload: {
          candidates: [{ content: { parts: [{ text: 'Hello ' }, { text: 'world' }] } }],
        },
      });
    };

    const result = await service.sendPrompt('Hi there', { fetchImpl });

    expect(result).toBe('Hello world');
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call).toBeDefined();
    if (call === undefined) return;
    expect(call.url).toBe(
      'https://generativelanguage.example/v1beta/models/gemini-test-model:generateContent',
    );
    expect(call.url).not.toContain('gemini-secret-key');
    expect(call.init.method).toBe('POST');
    expect(headersOf(call.init)['x-goog-api-key']).toBe('gemini-secret-key');
    expect(JSON.parse(String(call.init.body))).toEqual({
      contents: [{ role: 'user', parts: [{ text: 'Hi there' }] }],
    });
  });

  it('sends OpenAI-compatible chat completions requests and parses message content', async () => {
    const { service } = setup();
    service.setProvider('openai-compatible');
    service.setApiKey('sk-test-secret-key');
    service.setModel('llama-test');
    service.setBaseUrl('http://127.0.0.1:11434/v1');
    const calls: CapturedRequest[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), init: init ?? {} });
      return fakeResponse({
        payload: { choices: [{ message: { content: 'OpenAI compatible answer' } }] },
      });
    };

    const result = await service.sendPrompt('Hello local model', { fetchImpl });

    expect(result).toBe('OpenAI compatible answer');
    const call = calls[0];
    expect(call).toBeDefined();
    if (call === undefined) return;
    expect(call.url).toBe('http://127.0.0.1:11434/v1/chat/completions');
    expect(headersOf(call.init)['Authorization']).toBe('Bearer sk-test-secret-key');
    expect(JSON.parse(String(call.init.body))).toEqual({
      model: 'llama-test',
      messages: [{ role: 'user', content: 'Hello local model' }],
      stream: false,
    });
  });

  it('sanitizes HTTP and network errors without leaking the API key', async () => {
    const { service } = setup();
    const secretKey = 'sk-super-secret-api-key-value';
    service.setProvider('openai-compatible');
    service.setApiKey(secretKey);
    service.setModel('test-model');

    const unauthorizedFetch: typeof fetch = async () =>
      fakeResponse({
        ok: false,
        status: 401,
        payload: { error: { message: `bad key ${secretKey}` } },
      });
    await expect(
      service.sendPrompt('hello', { fetchImpl: unauthorizedFetch }),
    ).rejects.toMatchObject({
      code: 'invalid_api_key',
      message: 'The AI provider rejected the API key or permissions.',
    });
    try {
      await service.sendPrompt('hello', { fetchImpl: unauthorizedFetch });
    } catch (error) {
      expect(error).toBeInstanceOf(AiAssistantError);
      expect((error as Error).message).not.toContain(secretKey);
    }

    const networkFetch: typeof fetch = async () => {
      throw new Error(`socket error for ${secretKey}`);
    };
    try {
      await service.sendPrompt('hello', { fetchImpl: networkFetch });
      throw new Error('expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(AiAssistantError);
      expect((error as Error).message).toBe(
        'Unable to reach the AI provider. Check your connection and base URL.',
      );
      expect((error as Error).message).not.toContain(secretKey);
    }

    const malformedFetch: typeof fetch = async () =>
      fakeResponse({ payload: { unexpected: true } });
    await expect(service.sendPrompt('hello', { fetchImpl: malformedFetch })).rejects.toMatchObject({
      code: 'invalid_response',
    });

    const rateLimited: typeof fetch = async () => fakeResponse({ ok: false, status: 429 });
    await expect(service.sendPrompt('hello', { fetchImpl: rateLimited })).rejects.toMatchObject({
      code: 'rate_limited',
    });
  });

  it('clears the in-memory API key when the vault locks', () => {
    const { service } = setup();
    service.setProvider('gemini');
    service.setModel('gemini-test');
    service.setApiKey('memory-only-key');
    expect(service.apiKey()).toBe('memory-only-key');
    expect(service.configured()).toBe(true);

    lockListener?.();

    expect(service.apiKey()).toBeNull();
    expect(service.configured()).toBe(false);
  });

  it('parses provider responses and builds prompt templates defensively', () => {
    expect(
      parseGeminiResponse({
        candidates: [{ content: { parts: [{ text: 'Gemini text' }] } }],
      }),
    ).toBe('Gemini text');
    expect(() => parseGeminiResponse({ candidates: [] })).toThrow(AiAssistantError);
    expect(() => parseGeminiResponse(null)).toThrow(AiAssistantError);

    expect(
      parseOpenAiCompatibleResponse({
        choices: [
          { message: { content: [{ type: 'text', text: 'Part A ' }, { text: 'Part B' }] } },
        ],
      }),
    ).toBe('Part A Part B');
    expect(() => parseOpenAiCompatibleResponse({ choices: [] })).toThrow(AiAssistantError);

    expect(buildAssistantPrompt('summarize', 'Some text')).toContain('Summarize');
    expect(buildAssistantPrompt('translate', 'Hello world')).toContain('into Bengali');
    expect(buildAssistantPrompt('translate', 'নমস্কার')).toContain('into English');
    expect(buildAssistantPrompt('custom', 'Body', 'Be brief')).toBe('Be brief\n\nBody');
    expect(() =>
      buildAiRequest({ provider: 'openai-compatible', apiKey: '', model: 'm' }, 'prompt'),
    ).toThrow(AiAssistantError);
  });
});
