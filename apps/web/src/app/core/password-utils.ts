export interface PasswordOptions {
  readonly length: number;
  readonly uppercase: boolean;
  readonly lowercase: boolean;
  readonly digits: boolean;
  readonly symbols: boolean;
  readonly avoidAmbiguous: boolean;
}

export type PasswordStrengthLevel = 'weak' | 'fair' | 'strong' | 'very strong';

export interface PasswordStrength {
  readonly level: PasswordStrengthLevel;
  readonly entropyBits: number;
}

export interface PasswordCandidate {
  readonly id: string;
  readonly kind: string;
  readonly password: string | null;
}

export const PASSWORD_LENGTH_MIN = 8;
export const PASSWORD_LENGTH_MAX = 64;
export const PASSPHRASE_WORD_COUNT_MIN = 4;
export const PASSPHRASE_WORD_COUNT_MAX = 8;

const LOWERCASE_CHARS = 'abcdefghijklmnopqrstuvwxyz';
const UPPERCASE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DIGIT_CHARS = '0123456789';
const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{};:,.?';
const AMBIGUOUS_CHARS = new Set(['0', 'O', '1', 'l', 'I']);
const REUSABLE_PASSWORD_KINDS = new Set(['login', 'database', 'wifi']);

export const PASSPHRASE_WORDS = [
  'amber',
  'anchor',
  'apple',
  'arrow',
  'atlas',
  'bacon',
  'badge',
  'baker',
  'beach',
  'beacon',
  'berry',
  'bison',
  'blade',
  'blanket',
  'blossom',
  'blue',
  'board',
  'brave',
  'bread',
  'bridge',
  'bright',
  'bronze',
  'brook',
  'button',
  'cabin',
  'cactus',
  'camera',
  'candle',
  'canyon',
  'cargo',
  'castle',
  'cedar',
  'chalk',
  'cherry',
  'cinder',
  'circle',
  'clover',
  'cobalt',
  'comet',
  'copper',
  'coral',
  'cotton',
  'crane',
  'crater',
  'crown',
  'crystal',
  'daisy',
  'dawn',
  'delta',
  'desert',
  'diamond',
  'dolphin',
  'dragon',
  'dream',
  'drift',
  'eagle',
  'earth',
  'ember',
  'emerald',
  'falcon',
  'feather',
  'field',
  'flame',
  'flint',
  'flower',
  'forest',
  'fossil',
  'frost',
  'galaxy',
  'garden',
  'ginger',
  'glacier',
  'glade',
  'glass',
  'gold',
  'granite',
  'grape',
  'harbor',
  'hazel',
  'honey',
  'horizon',
  'island',
  'ivory',
  'jade',
  'jasper',
  'jungle',
  'kettle',
  'koala',
  'lagoon',
  'lantern',
  'lemon',
  'lilac',
  'lily',
  'linen',
  'lunar',
  'maple',
  'marble',
  'meadow',
  'melon',
  'meteor',
  'mint',
  'mirror',
  'monsoon',
  'moss',
  'mountain',
  'nectar',
  'north',
  'oasis',
  'ocean',
  'olive',
  'onyx',
  'opal',
  'orange',
  'orbit',
  'orchid',
  'otter',
  'pebble',
  'pepper',
  'pine',
  'planet',
  'plume',
  'pond',
  'prism',
  'quartz',
  'quill',
  'rabbit',
  'rain',
  'raven',
  'reef',
  'river',
  'robin',
  'rocket',
  'saffron',
  'sage',
  'sail',
  'sand',
  'sapphire',
  'scarlet',
  'shadow',
  'shell',
  'silver',
  'sky',
  'slate',
  'snow',
  'solar',
  'sparrow',
  'spruce',
  'star',
  'stone',
  'storm',
  'summit',
  'sunset',
  'swan',
  'tangerine',
  'thistle',
  'tiger',
  'timber',
  'topaz',
  'tower',
  'trail',
  'tulip',
  'tundra',
  'umber',
  'valley',
  'velvet',
  'violet',
  'walnut',
  'water',
  'willow',
  'winter',
  'wolf',
  'zephyr',
] as const;

function filterChars(chars: string, avoidAmbiguous: boolean): string {
  if (!avoidAmbiguous) return chars;
  return [...chars].filter((character) => !AMBIGUOUS_CHARS.has(character)).join('');
}

function randomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new Error('Random range must be a positive integer.');
  }
  if (maxExclusive === 1) return 0;
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buffer);
    const value = buffer[0];
    if (value !== undefined && value < limit) return value % maxExclusive;
  }
}

function pickChar(chars: string): string {
  if (chars.length === 0) throw new Error('Character set cannot be empty.');
  const index = randomInt(chars.length);
  return chars.charAt(index);
}

export function generatePassword(options: PasswordOptions): string {
  const length = Math.min(
    PASSWORD_LENGTH_MAX,
    Math.max(PASSWORD_LENGTH_MIN, Math.floor(options.length)),
  );
  const sets: string[] = [];
  if (options.lowercase) sets.push(filterChars(LOWERCASE_CHARS, options.avoidAmbiguous));
  if (options.uppercase) sets.push(filterChars(UPPERCASE_CHARS, options.avoidAmbiguous));
  if (options.digits) sets.push(filterChars(DIGIT_CHARS, options.avoidAmbiguous));
  if (options.symbols) sets.push(filterChars(SYMBOL_CHARS, options.avoidAmbiguous));
  if (sets.length === 0) throw new Error('Select at least one character set.');

  const pool = sets.join('');
  const characters: string[] = [];
  for (const set of sets) characters.push(pickChar(set));
  while (characters.length < length) characters.push(pickChar(pool));

  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    const current = characters[index];
    const swapped = characters[swapIndex];
    if (current !== undefined && swapped !== undefined) {
      characters[index] = swapped;
      characters[swapIndex] = current;
    }
  }
  return characters.join('');
}

export function generatePassphrase(wordCount: number, separator = '-'): string {
  const count = Math.min(
    PASSPHRASE_WORD_COUNT_MAX,
    Math.max(PASSPHRASE_WORD_COUNT_MIN, Math.floor(wordCount)),
  );
  const words: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const word = PASSPHRASE_WORDS[randomInt(PASSPHRASE_WORDS.length)];
    if (word !== undefined) words.push(word);
  }
  return words.join(separator);
}

export function estimatePasswordStrength(password: string): PasswordStrength {
  if (password.length === 0) return { level: 'weak', entropyBits: 0 };
  let poolSize = 0;
  if (/[a-z]/u.test(password)) poolSize += 26;
  if (/[A-Z]/u.test(password)) poolSize += 26;
  if (/[0-9]/u.test(password)) poolSize += 10;
  if (/[^a-zA-Z0-9]/u.test(password)) poolSize += 33;
  const entropyBits = Math.round(password.length * Math.log2(Math.max(poolSize, 1)) * 10) / 10;
  if (entropyBits < 45) return { level: 'weak', entropyBits };
  if (entropyBits < 65) return { level: 'fair', entropyBits };
  if (entropyBits < 85) return { level: 'strong', entropyBits };
  return { level: 'very strong', entropyBits };
}

export function findReusedPasswordIds(
  candidates: readonly PasswordCandidate[],
): ReadonlySet<string> {
  const byPassword = new Map<string, string[]>();
  for (const candidate of candidates) {
    if (!REUSABLE_PASSWORD_KINDS.has(candidate.kind)) continue;
    if (candidate.password === null || candidate.password.length === 0) continue;
    const ids = byPassword.get(candidate.password);
    if (ids === undefined) byPassword.set(candidate.password, [candidate.id]);
    else ids.push(candidate.id);
  }
  const reused = new Set<string>();
  for (const ids of byPassword.values()) {
    if (ids.length > 1) {
      for (const id of ids) reused.add(id);
    }
  }
  return reused;
}

export function countReusedPasswords(candidates: readonly PasswordCandidate[]): number {
  return findReusedPasswordIds(candidates).size;
}
