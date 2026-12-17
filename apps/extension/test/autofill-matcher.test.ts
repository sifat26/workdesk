import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateFakeFormValues,
  matchFormFields,
  matchLoginForUrl,
  type FieldDescriptor,
  type SemanticField,
} from '../src/autofill-matcher.js';

function field(overrides: Partial<FieldDescriptor> = {}): FieldDescriptor {
  return {
    index: 0,
    tag: 'input',
    type: 'text',
    name: '',
    id: '',
    autocomplete: '',
    placeholder: '',
    label: '',
    ...overrides,
  };
}

test('login URLs match exact host and only descendants of the saved host', () => {
  const cases: [string, string, boolean][] = [
    ['https://example.com/login', 'https://example.com/account', true],
    ['https://example.com', 'https://login.example.com', true],
    ['https://example.com', 'https://a.b.example.com', true],
    ['https://login.example.com', 'https://example.com', false],
    ['https://login.example.com', 'https://other.example.com', false],
    ['https://example.com', 'https://notexample.com', false],
    ['https://example.com', 'https://example.com.attacker.test', false],
    ['https://example.com', 'https://examp1e.com', false],
    ['https://example.com', 'https://ex\u0430mple.com', false],
    ['https://EXAMPLE.com', 'https://example.COM:8443', true],
    ['https://example.com.', 'https://login.example.com', true],
    ['https://127.0.0.1', 'https://127.0.0.1:8443', true],
    ['https://127.0.0.1', 'https://127.0.0.2', false],
    ['https://127.0.0.1', 'https://a.127.0.0.1', false],
    ['https://[::1]', 'https://[::1]:8443', true],
    ['https://[::1]', 'https://[::2]', false],
    ['http://localhost:4200', 'http://localhost:3000', true],
    ['https://localhost', 'https://evil.localhost', false],
    ['https://com', 'https://example.com', false],
  ];
  for (const [saved, active, matches] of cases) {
    assert.deepEqual(matchLoginForUrl(saved, active), { matches, downgradeWarning: false }, active);
  }
});

test('login URLs reject unsupported schemes, malformed URLs and any credential authority', () => {
  const invalid = [
    '',
    'example.com',
    '//example.com',
    'https:example.com',
    'https:///example.com',
    'http://',
    'javascript:alert(1)',
    'file:///example.com',
    'chrome://settings',
    'data:text/plain,https://example.com',
    'ftp://example.com',
    'https://user:secret@example.com',
    'https://user@example.com',
    'https://@example.com',
    'https://example.com@attacker.test',
    'https://example.com\\@attacker.test',
    'https://exam\nple.com',
    'https://example.com/a b',
  ];
  for (const url of invalid) {
    assert.deepEqual(
      matchLoginForUrl(url, 'https://example.com'),
      {
        matches: false,
        downgradeWarning: false,
      },
      url,
    );
    assert.deepEqual(
      matchLoginForUrl('https://example.com', url),
      {
        matches: false,
        downgradeWarning: false,
      },
      url,
    );
  }
});

test('downgrade warning applies only to a matching HTTPS saved login on an HTTP page', () => {
  assert.deepEqual(matchLoginForUrl('https://example.com', 'http://login.example.com'), {
    matches: true,
    downgradeWarning: true,
  });
  assert.deepEqual(matchLoginForUrl('https://example.com', 'http://attacker.test'), {
    matches: false,
    downgradeWarning: false,
  });
  assert.deepEqual(matchLoginForUrl('http://example.com', 'https://example.com'), {
    matches: true,
    downgradeWarning: false,
  });
});

test('semantic matcher recognizes labels, camelCase, snake case and common synonyms', () => {
  const cases: [Partial<FieldDescriptor>, SemanticField][] = [
    [{ label: 'Applicant Name' }, 'fullName'],
    [{ label: 'Your name' }, 'fullName'],
    [{ label: 'Mobile' }, 'phone'],
    [{ label: 'Contact number' }, 'phone'],
    [{ id: 'applicantName' }, 'fullName'],
    [{ name: 'firstName' }, 'firstName'],
    [{ name: 'given_name' }, 'firstName'],
    [{ name: 'lastName' }, 'lastName'],
    [{ label: 'Surname' }, 'lastName'],
    [{ name: 'userName' }, 'username'],
    [{ label: 'Login ID' }, 'username'],
    [{ name: 'user_email' }, 'email'],
    [{ placeholder: 'E-mail address' }, 'email'],
    [{ name: 'phoneNumber' }, 'phone'],
    [{ id: 'postalCode' }, 'postalCode'],
    [{ label: 'ZIP code' }, 'postalCode'],
    [{ label: 'Street Address' }, 'addressLine'],
    [{ name: 'addressLine1' }, 'addressLine'],
    [{ label: 'Town' }, 'city'],
    [{ id: 'countryName' }, 'country'],
    [{ id: 'companyName' }, 'company'],
    [{ label: 'Employer' }, 'company'],
    [{ id: 'jobTitle' }, 'jobTitle'],
    [{ label: 'Website URL' }, 'website'],
    [{ label: 'Portfolio' }, 'website'],
    [{ type: 'email' }, 'email'],
    [{ type: 'tel' }, 'phone'],
    [{ type: 'url' }, 'website'],
    [{ type: 'password' }, 'password'],
    [{ tag: 'select', type: '', label: 'Country' }, 'country'],
    [{ tag: 'textarea', type: '', label: 'Address' }, 'addressLine'],
  ];
  for (const [attributes, key] of cases) {
    const descriptor = field(attributes);
    assert.deepEqual(
      matchFormFields([descriptor]),
      [{ field: descriptor, key }],
      JSON.stringify(attributes),
    );
  }
});

test('standard autocomplete tokens take precedence and support purpose prefixes', () => {
  const cases: [string, SemanticField][] = [
    ['section-checkout shipping given-name', 'firstName'],
    ['billing family-name', 'lastName'],
    ['name', 'fullName'],
    ['username', 'username'],
    ['email', 'email'],
    ['home tel', 'phone'],
    ['tel-national', 'phone'],
    ['street-address', 'addressLine'],
    ['address-line1', 'addressLine'],
    ['address-level2', 'city'],
    ['postal-code', 'postalCode'],
    ['country-name', 'country'],
    ['country', 'country'],
    ['organization', 'company'],
    ['organization-title', 'jobTitle'],
    ['url', 'website'],
  ];
  for (const [autocomplete, key] of cases) {
    const descriptor = field({ autocomplete, label: 'Applicant Name' });
    assert.equal(matchFormFields([descriptor])[0]?.key, key, autocomplete);
  }
  assert.equal(
    matchFormFields([field({ type: 'password', autocomplete: 'current-password' })])[0]?.key,
    'password',
  );
  assert.deepEqual(matchFormFields([field({ autocomplete: 'current-password' })]), []);
  for (const autocomplete of ['constructor', 'toString', '__proto__']) {
    assert.deepEqual(matchFormFields([field({ autocomplete })]), []);
  }
});

test('matcher excludes hidden, disabled, readonly, unsupported, OTP and signup password fields', () => {
  const cases: Partial<FieldDescriptor>[] = [
    { hidden: true },
    { disabled: true },
    { readOnly: true },
    { tag: 'button' },
    ...[
      'hidden',
      'file',
      'checkbox',
      'radio',
      'button',
      'submit',
      'reset',
      'number',
      'date',
      'range',
      'color',
    ].map((type) => ({ type })),
    { autocomplete: 'new-password', type: 'password' },
    { autocomplete: 'section-login one-time-code', type: 'password' },
    { autocomplete: 'cc-name' },
    { autocomplete: 'address-line2' },
    { autocomplete: 'additional-name' },
    { autocomplete: 'tel-extension' },
    { name: 'confirmPassword', type: 'password' },
    { id: 'newPassword', type: 'password' },
    { placeholder: 'Repeat password', type: 'password' },
    { label: 'Password confirmation', type: 'password' },
    { label: 'Verification code' },
    { label: 'Security code' },
    { name: 'OTP', type: 'password' },
    { name: 'oneTimePassword', type: 'password' },
    { label: 'Middle name' },
    { label: 'Address line 2' },
  ];
  for (const attributes of cases) {
    assert.deepEqual(
      matchFormFields([field({ label: 'Applicant Name', ...attributes })]),
      [],
      JSON.stringify(attributes),
    );
  }
  assert.deepEqual(matchFormFields([field({ name: 'message', label: 'Comments' })]), []);
});

test('matcher preserves descriptor identities/order and does not mutate inputs', () => {
  const descriptors = Object.freeze([
    Object.freeze(field({ index: 4, name: 'firstName' })),
    Object.freeze(field({ index: 5, name: 'lastName' })),
    Object.freeze(field({ index: 7, name: 'email' })),
  ]);
  assert.deepEqual(
    matchFormFields(descriptors).map(({ field: entry, key }) => [entry.index, key]),
    [
      [4, 'firstName'],
      [5, 'lastName'],
      [7, 'email'],
    ],
  );
  assert.equal(matchFormFields(descriptors)[0]?.field, descriptors[0]);
});

test('fake values are coherent synthetic data with reserved addresses and no password', () => {
  for (let iteration = 0; iteration < 100; iteration += 1) {
    const values = generateFakeFormValues();
    assert.equal(Object.hasOwn(values, 'password'), false);
    assert.equal(values.fullName, `${values.firstName} ${values.lastName}`);
    assert.match(values.email ?? '', /^[a-z]+\.[a-z]+\d{2}@example\.test$/u);
    assert.equal(values.email, `${values.username}@example.test`);
    assert.match(values.phone ?? '', /^\+1-555-01\d{2}$/u);
    assert.equal(new URL(values.website ?? '').hostname, 'example.test');
    assert.equal(Object.keys(values).length, 13);
  }
});
