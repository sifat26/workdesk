import { describe, expect, it } from 'vitest';
import {
  countReusedPasswords,
  estimatePasswordStrength,
  findReusedPasswordIds,
  generatePassphrase,
  generatePassword,
  PASSPHRASE_WORDS,
  type PasswordCandidate,
} from './password-utils';

const AMBIGUOUS = /[0O1lI]/u;

describe('password-utils', () => {
  it('generates passwords with clamped length and requested character sets', () => {
    const short = generatePassword({
      length: 2,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      avoidAmbiguous: false,
    });
    expect(short).toHaveLength(8);

    const long = generatePassword({
      length: 200,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      avoidAmbiguous: false,
    });
    expect(long).toHaveLength(64);

    const digitsOnly = generatePassword({
      length: 16,
      uppercase: false,
      lowercase: false,
      digits: true,
      symbols: false,
      avoidAmbiguous: false,
    });
    expect(digitsOnly).toMatch(/^[0-9]{16}$/u);

    const lowerOnly = generatePassword({
      length: 20,
      uppercase: false,
      lowercase: true,
      digits: false,
      symbols: false,
      avoidAmbiguous: false,
    });
    expect(lowerOnly).toMatch(/^[a-z]{20}$/u);
  });

  it('excludes ambiguous characters when requested and includes each selected set', () => {
    for (let iteration = 0; iteration < 25; iteration += 1) {
      const password = generatePassword({
        length: 24,
        uppercase: true,
        lowercase: true,
        digits: true,
        symbols: true,
        avoidAmbiguous: true,
      });
      expect(password).toHaveLength(24);
      expect(password).not.toMatch(AMBIGUOUS);
      expect(password).toMatch(/[A-Z]/u);
      expect(password).toMatch(/[a-z]/u);
      expect(password).toMatch(/[0-9]/u);
      expect(password).toMatch(/[^a-zA-Z0-9]/u);
    }
  });

  it('rejects an empty character set selection and generates memorable passphrases', () => {
    expect(() =>
      generatePassword({
        length: 16,
        uppercase: false,
        lowercase: false,
        digits: false,
        symbols: false,
        avoidAmbiguous: false,
      }),
    ).toThrow(/at least one character set/u);

    const shortPhrase = generatePassphrase(2);
    expect(shortPhrase.split('-')).toHaveLength(4);
    const longPhrase = generatePassphrase(99);
    const words = longPhrase.split('-');
    expect(words).toHaveLength(8);
    for (const word of words) {
      expect(PASSPHRASE_WORDS).toContain(word);
    }
  });

  it('estimates strength levels and entropy bits', () => {
    expect(estimatePasswordStrength('')).toEqual({ level: 'weak', entropyBits: 0 });
    expect(estimatePasswordStrength('abc').level).toBe('weak');
    expect(estimatePasswordStrength('password').level).toBe('weak');
    const fair = estimatePasswordStrength('password123');
    expect(fair.level).toBe('fair');
    expect(fair.entropyBits).toBeGreaterThan(45);
    const strong = estimatePasswordStrength('Tr0ub4dor&3');
    expect(strong.level).toBe('strong');
    expect(strong.entropyBits).toBeGreaterThan(fair.entropyBits);
    const veryStrong = estimatePasswordStrength('correct-horse-battery-staple-42!');
    expect(veryStrong.level).toBe('very strong');
    expect(veryStrong.entropyBits).toBeGreaterThan(strong.entropyBits);
  });

  it('detects reused passwords across login, database and wifi without exposing plaintext', () => {
    const candidates: PasswordCandidate[] = [
      { id: 'login-a', kind: 'login', password: 'shared-secret' },
      { id: 'database-b', kind: 'database', password: 'shared-secret' },
      { id: 'wifi-c', kind: 'wifi', password: 'shared-secret' },
      { id: 'login-d', kind: 'login', password: 'unique-secret' },
      { id: 'ssh-e', kind: 'ssh_key', password: 'shared-secret' },
      { id: 'login-f', kind: 'login', password: null },
    ];

    const reused = findReusedPasswordIds(candidates);

    expect([...reused].sort()).toEqual(['database-b', 'login-a', 'wifi-c']);
    expect(countReusedPasswords(candidates)).toBe(3);
    expect([...reused].join(',')).not.toContain('shared-secret');
    expect(JSON.stringify([...reused])).not.toContain('secret');
  });

  it('reports no reuse for unique or empty passwords', () => {
    const candidates: PasswordCandidate[] = [
      { id: 'a', kind: 'login', password: 'one-secret' },
      { id: 'b', kind: 'database', password: 'two-secret' },
      { id: 'c', kind: 'wifi', password: '' },
      { id: 'd', kind: 'wifi', password: '' },
    ];

    expect(findReusedPasswordIds(candidates).size).toBe(0);
    expect(countReusedPasswords(candidates)).toBe(0);
  });
});
