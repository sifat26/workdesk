export const FAKE_TEST_DATA_LABEL = 'FAKE TEST DATA';

export type FakePicker = (maxExclusive: number) => number;

export interface FakeTestData {
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly addressLine: string;
  readonly city: string;
  readonly postalCode: string;
  readonly country: string;
  readonly company: string;
  readonly jobTitle: string;
  readonly website: string;
  readonly dateOfBirth: string;
  readonly uuid: string;
}

const FAKE_FIRST_NAMES = [
  'Avery',
  'Blake',
  'Casey',
  'Dakota',
  'Emerson',
  'Finley',
  'Harper',
  'Indigo',
  'Jordan',
  'Kai',
  'Logan',
  'Marlow',
  'Nova',
  'Oakley',
  'Parker',
  'Quinn',
  'Riley',
  'Sage',
  'Taylor',
  'Wren',
] as const;

const FAKE_LAST_NAMES = [
  'Sample',
  'Placeholder',
  'Example',
  'Synthetic',
  'Testerson',
  'Tester',
  'Mockley',
  'Faux',
  'Demo',
  'Dummy',
  'Fixture',
  'Stubbs',
  'Sampleton',
  'Testwood',
] as const;

const FAKE_COMPANIES = [
  'Synthetic Labs',
  'Example Systems',
  'Placeholder Corp',
  'Testbed Works',
  'Demo Dynamics',
  'Sample Solutions',
] as const;

const FAKE_JOB_TITLES = [
  'QA Analyst',
  'Sample Engineer',
  'Test Operations Lead',
  'Prototype Designer',
  'Placeholder Manager',
  'Fixture Coordinator',
] as const;

const FAKE_STREETS = [
  'Example Avenue',
  'Placeholder Street',
  'Sample Road',
  'Testbed Boulevard',
  'Fixture Lane',
  'Demo Drive',
] as const;

const FAKE_CITIES = ['Testville', 'Sampleton', 'Placeholder City', 'Exampleburg'] as const;
const FAKE_COUNTRIES = ['Testland', 'Sampleland', 'Exampleland'] as const;

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buffer);
    const value = buffer[0];
    if (value !== undefined && value < limit) return value % maxExclusive;
  }
}

function pickValue<T>(values: readonly T[], pick: FakePicker): T {
  const index = Math.min(values.length - 1, Math.max(0, Math.floor(pick(values.length))));
  const value = values[index];
  if (value === undefined) throw new Error('Fake data pool cannot be empty.');
  return value;
}

function fakeUuid(pick: FakePicker): string {
  const bytes = Array.from({ length: 16 }, () => Math.min(255, Math.max(0, Math.floor(pick(256)))));
  const versionByte = bytes[6] ?? 0;
  const variantByte = bytes[8] ?? 0;
  bytes[6] = (versionByte & 0x0f) | 0x40;
  bytes[8] = (variantByte & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0'));
  return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
}

export function generateFakeTestData(pick: FakePicker = secureRandomInt): FakeTestData {
  const firstName = pickValue(FAKE_FIRST_NAMES, pick);
  const lastName = pickValue(FAKE_LAST_NAMES, pick);
  const fullName = `${firstName} ${lastName}`;
  const slug = `${firstName}.${lastName}`.toLowerCase().replace(/[^a-z0-9.]+/gu, '');
  const suffix = 10 + Math.min(89, Math.max(0, Math.floor(pick(90))));
  const phoneSuffix = String(Math.min(99, Math.max(0, Math.floor(pick(100))))).padStart(2, '0');
  const streetNumber = 100 + Math.min(899, Math.max(0, Math.floor(pick(900))));
  const postalDigits = String(10000 + Math.min(89999, Math.max(0, Math.floor(pick(90000)))));
  return {
    fullName,
    email: `${slug}.${suffix}@example.test`,
    phone: `+1-555-01${phoneSuffix}`,
    addressLine: `${streetNumber} ${pickValue(FAKE_STREETS, pick)}`,
    city: pickValue(FAKE_CITIES, pick),
    postalCode: `TST-${postalDigits}`,
    country: pickValue(FAKE_COUNTRIES, pick),
    company: pickValue(FAKE_COMPANIES, pick),
    jobTitle: pickValue(FAKE_JOB_TITLES, pick),
    website: `https://${slug}.example.test`,
    dateOfBirth: '1990-01-01',
    uuid: fakeUuid(pick),
  };
}
