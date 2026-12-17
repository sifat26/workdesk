import { describe, expect, it } from 'vitest';
import { sanitizeFilename } from './download';

describe('sanitizeFilename', () => {
  it('replaces unsafe filename characters and preserves readable words', () => {
    expect(sanitizeFilename('My: Note / Draft?')).toBe('My-Note-Draft');
    expect(sanitizeFilename('<script>alert(1)</script>')).toBe('script-alert(1)-script');
  });

  it('prevents path traversal and falls back for empty titles', () => {
    const sanitized = sanitizeFilename('../evil<>:"/\\|?*');
    expect(sanitized).toBe('evil');
    expect(sanitized).not.toContain('/');
    expect(sanitized).not.toContain('\\');
    expect(sanitized).not.toContain('..');
    expect(sanitizeFilename('   ')).toBe('note');
    expect(sanitizeFilename('', 'untitled')).toBe('untitled');
  });

  it('caps very long titles', () => {
    expect(sanitizeFilename('a'.repeat(200)).length).toBe(80);
  });
});
