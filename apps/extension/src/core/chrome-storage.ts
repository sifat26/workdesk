import type { StorageAreaLike } from './queue.js';
import { isFreshTranslateSelection, TRANSLATE_SELECTION_KEY } from '../tabs-and-translate.js';

export const SETTINGS_KEY = 'workdesk_settings';
export const SESSION_TOKEN_KEY = 'workdesk_access_token';
export const DEFAULT_API_BASE_URL = 'http://127.0.0.1:3001';

export interface ExtensionSettings {
  readonly apiBaseUrl: string;
}

export function normalizeApiBaseUrl(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString().replace(/\/+$/u, '');
  } catch {
    return null;
  }
}

export function chromeLocalArea(): StorageAreaLike {
  return {
    async get(key: string): Promise<Record<string, unknown>> {
      const result = await chrome.storage.local.get(key);
      return result as Record<string, unknown>;
    },
    async set(items: Record<string, unknown>): Promise<void> {
      await chrome.storage.local.set(items);
    },
  };
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  const raw = result[SETTINGS_KEY];
  if (typeof raw === 'object' && raw !== null) {
    const record = raw as Record<string, unknown>;
    if (typeof record['apiBaseUrl'] === 'string') {
      const normalized = normalizeApiBaseUrl(record['apiBaseUrl']);
      if (normalized !== null) return { apiBaseUrl: normalized };
    }
  }
  return { apiBaseUrl: DEFAULT_API_BASE_URL };
}

export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

export async function getSessionToken(): Promise<string | null> {
  const result = await chrome.storage.session.get(SESSION_TOKEN_KEY);
  const value = result[SESSION_TOKEN_KEY];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export async function setSessionToken(token: string): Promise<void> {
  await chrome.storage.session.set({ [SESSION_TOKEN_KEY]: token });
}

export async function clearSessionToken(): Promise<void> {
  await chrome.storage.session.remove(SESSION_TOKEN_KEY);
}

export async function updateActionBadge(count: number): Promise<void> {
  const session = await chrome.storage.session.get(TRANSLATE_SELECTION_KEY);
  const selection = session[TRANSLATE_SELECTION_KEY] as unknown;
  const text = isFreshTranslateSelection(selection) ? 'T' : count > 0 ? String(count) : '';
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color: '#4f46e5' });
}
