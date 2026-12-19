import { Injectable, signal } from '@angular/core';

export type Theme = 'dark' | 'light';
export type AccentName = 'ocean' | 'indigo' | 'sage' | 'amber';

export interface AccentPreset {
  readonly id: AccentName;
  readonly label: string;
  readonly swatch: string;
  readonly light: string;
  readonly dark: string;
}

export const DEFAULT_ACCENT: AccentName = 'ocean';

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  {
    id: 'ocean',
    label: 'Ocean Blue',
    swatch: '#0ea5e9',
    light: '#0284c7',
    dark: '#38bdf8',
  },
  {
    id: 'indigo',
    label: 'Slate Indigo',
    swatch: '#6366f1',
    light: '#4f46e5',
    dark: '#6366f1',
  },
  {
    id: 'sage',
    label: 'Muted Sage Teal',
    swatch: '#14b8a6',
    light: '#0f766e',
    dark: '#2dd4bf',
  },
  {
    id: 'amber',
    label: 'Warm Amber',
    swatch: '#d97706',
    light: '#b45309',
    dark: '#d97706',
  },
];

const STORAGE_KEY = 'workdesk.theme';
const ACCENT_STORAGE_KEY = 'workdesk.accent';

function isAccentName(value: string | null): value is AccentName {
  return ACCENT_PRESETS.some((preset) => preset.id === value);
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly themeState = signal<Theme>(this.readInitialTheme());
  private readonly accentState = signal<AccentName>(this.readInitialAccent());

  readonly theme = this.themeState.asReadonly();
  readonly accent = this.accentState.asReadonly();

  constructor() {
    this.applyTheme(this.themeState());
    this.applyAccent(this.accentState());
  }

  toggle(): void {
    this.setTheme(this.themeState() === 'dark' ? 'light' : 'dark');
  }

  setTheme(theme: Theme): void {
    this.themeState.set(theme);
    this.applyTheme(theme);
    this.persistTheme(theme);
  }

  setAccent(accent: AccentName): void {
    this.accentState.set(accent);
    this.applyAccent(accent);
    this.persistAccent(accent);
  }

  private readInitialTheme(): Theme {
    try {
      return globalThis.localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  private readInitialAccent(): AccentName {
    try {
      const stored = globalThis.localStorage.getItem(ACCENT_STORAGE_KEY);
      return isAccentName(stored) ? stored : DEFAULT_ACCENT;
    } catch {
      return DEFAULT_ACCENT;
    }
  }

  private applyTheme(theme: Theme): void {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }

  private applyAccent(accent: AccentName): void {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-accent', accent);
  }

  private persistTheme(theme: Theme): void {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Storage may be unavailable (private mode); the in-memory theme still applies.
    }
  }

  private persistAccent(accent: AccentName): void {
    try {
      globalThis.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
    } catch {
      // Storage may be unavailable; the in-memory accent still applies.
    }
  }
}
