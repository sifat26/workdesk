import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { fillPageFields, scanPageFields } from '../src/page-autofill.js';
import type { FieldDescriptor } from '../src/autofill-matcher.js';

class Label {
  textContent: string;
  constructor(
    private readonly text: string,
    private readonly controlText = '',
  ) {
    this.textContent = `${text} ${controlText}`.trim();
  }
  matches(): boolean {
    return false;
  }
  cloneNode(): Label {
    return new Label(this.text, this.controlText);
  }
  querySelectorAll(): { remove: () => void }[] {
    return [
      {
        remove: () => {
          this.textContent = this.text;
        },
      },
    ];
  }
}

class Control {
  attributes: Record<string, string>;
  labels: Label[] = [];
  disabled = false;
  readOnly = false;
  concealed = false;
  visible = true;
  parentElement: Control | null = null;
  style = { display: 'block', visibility: 'visible', opacity: '1', contentVisibility: 'visible' };
  storedValue = 'unchanged';
  events: { type: string; bubbles: boolean }[] = [];
  onEvent: ((event: Event) => void) | undefined;
  constructor(
    readonly tagName: string,
    attributes: Record<string, string> = {},
  ) {
    this.attributes = attributes;
  }
  get id(): string {
    return this.attributes['id'] ?? '';
  }
  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }
  matches(selector: string): boolean {
    return selector === ':disabled' && this.disabled;
  }
  closest(): Control | null {
    return this.concealed ? this : null;
  }
  getClientRects(): object[] {
    return this.visible ? [{}] : [];
  }
  dispatchEvent(event: Event): boolean {
    this.events.push({ type: event.type, bubbles: event.bubbles });
    this.onEvent?.(event);
    return true;
  }
}

class Input extends Control {
  constructor(attributes: Record<string, string> = {}) {
    super('INPUT', attributes);
  }
  get type(): string {
    return this.attributes['type'] ?? 'text';
  }
  get value(): string {
    throw new Error('Page scanning must never read control values.');
  }
  set value(value: string) {
    this.storedValue = value;
  }
}

interface Option {
  value: string;
  textContent: string;
  disabled: boolean;
  closest: () => object | null;
}

class Select extends Control {
  multiple = false;
  options: Option[] = [
    { value: 'US', textContent: 'United States', disabled: false, closest: () => null },
  ];
  constructor(attributes: Record<string, string> = {}) {
    super('SELECT', attributes);
  }
  get value(): string {
    throw new Error('Page scanning must never read control values.');
  }
  set value(value: string) {
    this.storedValue = value;
  }
}

class Textarea extends Control {
  constructor(attributes: Record<string, string> = {}) {
    super('TEXTAREA', attributes);
  }
  get value(): string {
    throw new Error('Page scanning must never read control values.');
  }
  set value(value: string) {
    this.storedValue = value;
  }
}

function page(controls: Control[]) {
  const location = { href: 'https://example.test/form' };
  const labels = new Map<string, Label>();
  const context = {
    document: {
      querySelectorAll: () => controls,
      getElementById: (id: string) => labels.get(id) ?? null,
    },
    location,
    HTMLInputElement: Input,
    HTMLSelectElement: Select,
    HTMLTextAreaElement: Textarea,
    getComputedStyle: (element: Control) => element.style,
    Event,
    URL,
  };
  return {
    controls,
    location,
    labels,
    scan: (): ReturnType<typeof scanPageFields> =>
      JSON.parse(
        JSON.stringify(runInNewContext(`(${scanPageFields.toString()})()`, context)),
      ) as ReturnType<typeof scanPageFields>,
    fill: (
      fills: Parameters<typeof fillPageFields>[1],
      expectedUrl = location.href,
    ): ReturnType<typeof fillPageFields> =>
      JSON.parse(
        JSON.stringify(
          runInNewContext(`(${fillPageFields.toString()})(expectedUrl, fills)`, {
            ...context,
            expectedUrl,
            fills,
          }),
        ),
      ) as ReturnType<typeof fillPageFields>,
  };
}

function requireField(fields: FieldDescriptor[], index: number): FieldDescriptor {
  const field = fields.find((candidate) => candidate.index === index);
  assert.ok(field);
  return field;
}

test('serialized scan returns attributes and labels only, retaining DOM control indices', () => {
  const email = new Input({
    id: 'contactEmail',
    name: 'email',
    type: 'email',
    autocomplete: 'email',
    placeholder: 'Email',
    'aria-labelledby': 'heading',
    'aria-label': 'Contact email',
  });
  email.labels = [new Label('Email address', 'PRIVATE DEFAULT TEXTAREA CONTENT')];
  const readonly = new Input({ name: 'name' });
  readonly.readOnly = true;
  const disabled = new Input({ name: 'name' });
  disabled.disabled = true;
  const browser = page([
    new Input({ type: 'hidden' }),
    email,
    readonly,
    disabled,
    new Input({ type: 'password', autocomplete: 'new-password' }),
    new Textarea({ name: 'address' }),
    new Select({ name: 'country' }),
    new Input({ name: 'otp', autocomplete: 'one-time-code' }),
  ]);
  browser.labels.set('heading', new Label('Applicant'));
  assert.deepEqual(browser.scan(), {
    url: browser.location.href,
    fields: [
      {
        index: 1,
        tag: 'input',
        type: 'email',
        name: 'email',
        id: 'contactEmail',
        autocomplete: 'email',
        placeholder: 'Email',
        label: 'Email address Applicant Contact email',
      },
      {
        index: 5,
        tag: 'textarea',
        type: '',
        name: 'address',
        id: '',
        autocomplete: '',
        placeholder: '',
        label: '',
      },
      {
        index: 6,
        tag: 'select',
        type: '',
        name: 'country',
        id: '',
        autocomplete: '',
        placeholder: '',
        label: '',
      },
    ],
  });
  assert.equal(JSON.stringify(browser.scan()).includes('PRIVATE'), false);
  assert.equal(JSON.stringify(browser.scan()).includes('unchanged'), false);
});

test('scan excludes CSS-hidden controls, hidden ancestors and unsupported input types', () => {
  const controls = Array.from({ length: 8 }, () => new Input({ name: 'email' }));
  const [noRects, concealed, display, visibility, opacity, ancestor, collapsed, content] = controls;
  assert.ok(
    noRects && concealed && display && visibility && opacity && ancestor && collapsed && content,
  );
  noRects.visible = false;
  concealed.concealed = true;
  display.style.display = 'none';
  visibility.style.visibility = 'hidden';
  opacity.style.opacity = '0';
  ancestor.parentElement = new Control('DIV');
  ancestor.parentElement.style.display = 'none';
  collapsed.style.visibility = 'collapse';
  content.style.contentVisibility = 'hidden';
  assert.deepEqual(page(controls).scan().fields, []);
  for (const type of [
    'hidden',
    'file',
    'checkbox',
    'radio',
    'button',
    'submit',
    'reset',
    'date',
    'number',
    'range',
    'color',
  ]) {
    assert.deepEqual(page([new Input({ type, name: 'email' })]).scan().fields, [], type);
  }
});

test('serialized fill uses native setters, bubbles input/change and supports select labels', () => {
  const controls = [
    new Input({ type: 'email' }),
    new Input({ type: 'password', autocomplete: 'current-password' }),
    new Textarea(),
    new Select(),
  ];
  const browser = page(controls);
  const fields = browser.scan().fields;
  Object.defineProperty(controls[0], 'value', {
    set: () => {
      throw new Error('Own setter must be bypassed.');
    },
  });
  const values = [
    'alex@example.test',
    'synthetic-login-test-only',
    '123 Example Street',
    'united states',
  ];
  const result = browser.fill(
    fields.map((field, index) => ({ field, value: values[index] ?? '' })),
  );
  assert.deepEqual(result, { filled: 4 });
  assert.deepEqual(
    controls.map((element) => element.storedValue),
    [...values.slice(0, 3), 'US'],
  );
  for (const element of controls) {
    assert.deepEqual(element.events, [
      { type: 'input', bubbles: true },
      { type: 'change', bubbles: true },
    ]);
  }
});

test('fill rejects exact-URL mismatches, unsupported protocols and credentials before writing', () => {
  for (const active of [
    'https://example.test/other',
    'https://example.test/form#new',
    'https://sub.example.test/form',
    'http://example.test/form',
  ]) {
    const control = new Input({ name: 'email' });
    const browser = page([control]);
    const field = requireField(browser.scan().fields, 0);
    browser.location.href = active;
    assert.equal(
      browser.fill([{ field, value: 'synthetic@example.test' }], 'https://example.test/form')
        .filled,
      0,
    );
    assert.equal(control.storedValue, 'unchanged');
    assert.deepEqual(control.events, []);
  }
  for (const active of [
    'file:///form',
    'chrome://settings',
    'https://user:secret@example.test/form',
    'https://@example.test/form',
  ]) {
    const browser = page([new Input({ name: 'email' })]);
    const field = requireField(browser.scan().fields, 0);
    browser.location.href = active;
    assert.equal(browser.fill([{ field, value: 'synthetic@example.test' }]).filled, 0);
  }
});

test('fingerprint mismatch in any target prevents the entire batch from filling', () => {
  for (const attribute of ['name', 'id', 'autocomplete', 'placeholder', 'type', 'aria-label']) {
    const controls = [new Input({ name: 'email' }), new Input({ name: 'firstName' })];
    const browser = page(controls);
    const fields = browser.scan().fields;
    const second = controls[1];
    assert.ok(second);
    second.attributes[attribute] = attribute === 'type' ? 'email' : 'changed';
    const result = browser.fill(fields.map((field) => ({ field, value: 'synthetic' })));
    assert.equal(result.filled, 0, attribute);
    assert.ok(result.error);
    assert.deepEqual(
      controls.map((element) => element.storedValue),
      ['unchanged', 'unchanged'],
    );
    assert.deepEqual(
      controls.flatMap((element) => element.events),
      [],
    );
  }
  const browser = page([new Input({ name: 'email' })]);
  const descriptor = requireField(browser.scan().fields, 0);
  for (const field of [
    { ...descriptor, tag: 'textarea' },
    { ...descriptor, index: 5 },
    { ...descriptor, hidden: true },
  ]) {
    assert.equal(browser.fill([{ field, value: 'synthetic' }]).filled, 0);
  }
});

test('fill rechecks editable and visible status even when attribute fingerprint is unchanged', () => {
  const mutations: ((element: Input) => void)[] = [
    (element) => {
      element.disabled = true;
    },
    (element) => {
      element.readOnly = true;
    },
    (element) => {
      element.visible = false;
    },
    (element) => {
      element.concealed = true;
    },
    (element) => {
      element.style.opacity = '0';
    },
    (element) => {
      element.style.display = 'none';
    },
  ];
  for (const mutate of mutations) {
    const element = new Input({ name: 'email' });
    const browser = page([element]);
    const field = requireField(browser.scan().fields, 0);
    mutate(element);
    assert.equal(browser.fill([{ field, value: 'synthetic' }]).filled, 0);
    assert.equal(element.storedValue, 'unchanged');
  }
});

test('fill independently refuses new-password and OTP controls even when directly requested', () => {
  const cases = [
    { type: 'password', autocomplete: 'new-password' },
    { type: 'text', autocomplete: 'one-time-code' },
    { type: 'password', name: 'confirmPassword' },
    { type: 'password', name: 'OTPInput' },
    { type: 'text', name: 'verificationCode' },
    { type: 'text', name: 'securityCode' },
    { type: 'text', autocomplete: 'cc-name' },
  ];
  for (const attributes of cases) {
    const control = new Input(attributes);
    const browser = page([control]);
    const field: FieldDescriptor = {
      index: 0,
      tag: 'input',
      type: control.type,
      name: control.getAttribute('name') ?? '',
      id: '',
      autocomplete: control.getAttribute('autocomplete') ?? '',
      placeholder: '',
      label: '',
    };
    assert.equal(
      browser.fill([{ field, value: 'synthetic' }]).filled,
      0,
      JSON.stringify(attributes),
    );
    assert.equal(control.storedValue, 'unchanged');
  }
});

test('fill stops when an input handler navigates, replaces or changes a later field', () => {
  for (const mutation of ['navigate', 'replace', 'hide', 'rename']) {
    const first = new Input({ name: 'firstName' });
    const second = new Input({ name: 'email' });
    const browser = page([first, second]);
    const fields = browser.scan().fields;
    first.onEvent = (event) => {
      if (event.type !== 'input') return;
      if (mutation === 'navigate') browser.location.href = 'https://example.test/next';
      if (mutation === 'replace') browser.controls[1] = new Input({ name: 'email' });
      if (mutation === 'hide') second.visible = false;
      if (mutation === 'rename') second.attributes['name'] = 'different';
    };
    const result = browser.fill(fields.map((field) => ({ field, value: 'synthetic' })));
    assert.equal(result.filled, 1, mutation);
    assert.ok(result.error);
    assert.equal(first.storedValue, 'synthetic');
    assert.equal(second.storedValue, 'unchanged');
  }
});

test('invalid select options, disabled options, multiple selects and duplicate targets abort preflight', () => {
  for (const mutation of ['unknown', 'disabled', 'group-disabled', 'multiple']) {
    const first = new Input({ name: 'firstName' });
    const select = new Select({ name: 'country' });
    const browser = page([first, select]);
    const fields = browser.scan().fields;
    const option = select.options[0];
    assert.ok(option);
    if (mutation === 'disabled') option.disabled = true;
    if (mutation === 'group-disabled') option.closest = () => ({});
    if (mutation === 'multiple') select.multiple = true;
    const result = browser.fill(
      fields.map((field) => ({ field, value: mutation === 'unknown' ? 'missing' : 'US' })),
    );
    assert.equal(result.filled, 0, mutation);
    assert.equal(first.storedValue, 'unchanged');
    assert.equal(select.storedValue, 'unchanged');
  }
  const browser = page([new Input({ name: 'email' })]);
  const field = requireField(browser.scan().fields, 0);
  assert.equal(
    browser.fill([
      { field, value: 'one' },
      { field, value: 'two' },
    ]).filled,
    0,
  );
  assert.equal(browser.fill([{ field: { ...field, index: -1 }, value: 'synthetic' }]).filled, 0);
  assert.equal(browser.fill([{ field: { ...field, index: 0.5 }, value: 'synthetic' }]).filled, 0);
  assert.deepEqual(browser.fill([]), { filled: 0 });
});
