import { describe, expect, it, vi } from 'vitest';
import {
  formatRecoveryKitText,
  generateRecoveryKey,
  InvalidRecoveryKeyError,
  parseRecoveryKey,
} from './recovery-key';

describe('recovery key', () => {
  it('uses CSPRNG for 32 bytes, formats grouped uppercase hex, and clears the source buffer', () => {
    const rng = vi.spyOn(globalThis.crypto, 'getRandomValues');
    try {
      const first = generateRecoveryKey();
      const second = generateRecoveryKey();
      expect(first).toMatch(/^WDK1(?:-[0-9A-F]{4}){16}$/u);
      expect(second).not.toBe(first);
      expect(rng).toHaveBeenCalledTimes(2);
      expect(rng.mock.calls[0]?.[0]).toEqual(new Uint8Array(32));
    } finally {
      rng.mockRestore();
    }
  });

  it('round-trips with case-insensitive prefix, dashes and whitespace', () => {
    const key = generateRecoveryKey();
    expect(parseRecoveryKey(`  ${key.toLowerCase().replaceAll('-', ' \n- ')}  `)).toEqual(
      parseRecoveryKey(key),
    );
    expect(parseRecoveryKey(key.replaceAll('-', ''))).toHaveLength(32);
  });

  it('rejects invalid prefixes, lengths and characters with a fixed error', () => {
    for (const input of [
      '',
      'WDK2-' + 'A'.repeat(64),
      'WDK1-' + 'A'.repeat(63),
      'WDK1-' + 'A'.repeat(65),
      'WDK1-' + 'G'.repeat(64),
      'WDK1-' + 'A'.repeat(63) + '!',
    ]) {
      expect(() => parseRecoveryKey(input)).toThrow(InvalidRecoveryKeyError);
    }
  });

  it('formats a printable offline kit with recovery instructions and no account password reset claim', () => {
    const key = generateRecoveryKey();
    const kit = formatRecoveryKitText('test@example.test', key, '2026-12-18T00:00:00Z');
    expect(kit).toContain(key);
    expect(kit).toContain('test@example.test');
    expect(kit).toContain('2026-12-18T00:00:00Z');
    expect(kit).toContain('Keep this kit offline');
    expect(kit).toContain('not your account sign-in password');
    expect(kit).toContain('invalidates this kit');
  });
});
