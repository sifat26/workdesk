import { describe, expect, it } from 'vitest';
import { FAKE_TEST_DATA_LABEL, generateFakeTestData, type FakeTestData } from './fake-data';

function expectSynthetic(data: FakeTestData): void {
  expect(data.fullName.length).toBeGreaterThan(0);
  expect(data.email).toMatch(/^[a-z0-9.]+@example\.test$/u);
  expect(data.phone).toMatch(/^\+1-555-01\d{2}$/u);
  expect(data.addressLine.length).toBeGreaterThan(0);
  expect(data.city.length).toBeGreaterThan(0);
  expect(data.postalCode).toMatch(/^TST-\d{5}$/u);
  expect(data.country.length).toBeGreaterThan(0);
  expect(data.company.length).toBeGreaterThan(0);
  expect(data.jobTitle.length).toBeGreaterThan(0);
  expect(data.website).toContain('.example.test');
  expect(data.uuid).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
  );
}

describe('fake test-data generator', () => {
  it('is clearly labeled and produces synthetic placeholder values', () => {
    expect(FAKE_TEST_DATA_LABEL).toBe('FAKE TEST DATA');
    const data = generateFakeTestData();
    expectSynthetic(data);
  });

  it('is deterministic with an injected picker and varies with different picker output', () => {
    const first = generateFakeTestData(() => 0);
    const second = generateFakeTestData(() => 0);
    expect(second).toEqual(first);
    expectSynthetic(first);
    expect(first.fullName.length).toBeGreaterThan(0);
    expect(first.phone.endsWith('00')).toBe(true);

    const last = generateFakeTestData((max) => max - 1);
    expectSynthetic(last);
    expect(last).not.toEqual(first);
    expect(last.phone.endsWith('99')).toBe(true);
    expect(last.email).not.toBe(first.email);
  });

  it('produces randomized distinct values by default', () => {
    const samples = Array.from({ length: 8 }, () => generateFakeTestData());
    for (const sample of samples) expectSynthetic(sample);
    expect(new Set(samples.map((sample) => sample.uuid)).size).toBe(8);
    expect(new Set(samples.map((sample) => sample.email)).size).toBeGreaterThan(1);
  });
});
