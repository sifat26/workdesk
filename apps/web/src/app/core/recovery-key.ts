export class InvalidRecoveryKeyError extends Error {
  constructor() {
    super('Invalid recovery key. Enter WDK1 followed by exactly 64 hexadecimal characters.');
    this.name = 'InvalidRecoveryKeyError';
  }
}

export function generateRecoveryKey(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  try {
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
    return `WDK1-${hex.match(/.{4}/gu)?.join('-') ?? ''}`;
  } finally {
    bytes.fill(0);
  }
}

export function parseRecoveryKey(input: string): Uint8Array {
  const normalized = input.trim().replace(/[-\s]/gu, '').toUpperCase();
  if (!/^WDK1[0-9A-F]{64}$/u.test(normalized)) throw new InvalidRecoveryKeyError();
  const bytes = new Uint8Array(32);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(normalized.slice(4 + index * 2, 6 + index * 2), 16);
  }
  return bytes;
}

export function formatRecoveryKitText(
  email: string,
  recoveryKey: string,
  createdAt: string,
): string {
  return [
    'WorkDesk Vault Recovery Kit',
    '==========================',
    `Account: ${email.replace(/[\r\n]/gu, ' ')}`,
    `Created: ${createdAt.replace(/[\r\n]/gu, ' ')}`,
    '',
    'Recovery key:',
    recoveryKey,
    '',
    'Keep this kit offline in a safe place. Treat it like your vault passphrase.',
    'Anyone with this key and access to your signed-in account can unlock your vault.',
    'WorkDesk cannot retrieve this key. It is never uploaded to the server.',
    '',
    'To recover: sign in to WorkDesk, open Vault > Synced, choose',
    'Forgot passphrase? Recover with Recovery Key, then enter this key and a new vault passphrase.',
    'This resets only the vault passphrase, not your account sign-in password.',
    'Generating another recovery key invalidates this kit for the current server metadata.',
    '',
  ].join('\n');
}
