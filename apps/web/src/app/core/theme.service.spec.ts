import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACCENT_PRESETS, DEFAULT_ACCENT, ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.add('dark');
    document.documentElement.removeAttribute('data-accent');
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-accent');
  });

  it('defaults to the dark theme and applies the dark class', () => {
    const service = TestBed.inject(ThemeService);

    expect(service.theme()).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('toggles to light, updates the document class and persists the choice', () => {
    const service = TestBed.inject(ThemeService);

    service.toggle();

    expect(service.theme()).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('workdesk.theme')).toBe('light');
  });

  it('restores a persisted light theme on startup', () => {
    localStorage.setItem('workdesk.theme', 'light');

    const service = TestBed.inject(ThemeService);

    expect(service.theme()).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('defaults to Ocean Blue accent and exposes all curated presets', () => {
    const service = TestBed.inject(ThemeService);

    expect(service.accent()).toBe(DEFAULT_ACCENT);
    expect(service.accent()).toBe('ocean');
    expect(document.documentElement.getAttribute('data-accent')).toBe('ocean');
    expect(ACCENT_PRESETS.map((preset) => preset.id)).toEqual(['ocean', 'indigo', 'sage', 'amber']);
  });

  it('switches accent presets, updates the document attribute and persists the choice', () => {
    const service = TestBed.inject(ThemeService);

    service.setAccent('indigo');

    expect(service.accent()).toBe('indigo');
    expect(document.documentElement.getAttribute('data-accent')).toBe('indigo');
    expect(localStorage.getItem('workdesk.accent')).toBe('indigo');

    service.setAccent('amber');
    expect(document.documentElement.getAttribute('data-accent')).toBe('amber');
  });

  it('restores a persisted accent and falls back to Ocean Blue for unknown values', () => {
    localStorage.setItem('workdesk.accent', 'sage');
    const restored = TestBed.inject(ThemeService);
    expect(restored.accent()).toBe('sage');
    expect(document.documentElement.getAttribute('data-accent')).toBe('sage');

    TestBed.resetTestingModule();
    localStorage.setItem('workdesk.accent', 'neon-pink');
    const fallback = TestBed.inject(ThemeService);
    expect(fallback.accent()).toBe('ocean');
    expect(document.documentElement.getAttribute('data-accent')).toBe('ocean');
  });
});
