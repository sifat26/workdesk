export interface FieldDescriptor {
  index: number;
  tag: string;
  type: string;
  name: string;
  id: string;
  autocomplete: string;
  placeholder: string;
  label: string;
  hidden?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}

export type SemanticField =
  | 'username'
  | 'password'
  | 'email'
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'phone'
  | 'addressLine'
  | 'city'
  | 'postalCode'
  | 'country'
  | 'company'
  | 'jobTitle'
  | 'website';

export function matchLoginForUrl(
  savedUrl: string,
  activeUrl: string,
): { matches: boolean; downgradeWarning: boolean } {
  const parse = (value: string): URL | null => {
    const trimmed = value.trim();
    if (
      !/^https?:\/\//iu.test(trimmed) ||
      trimmed.includes('\\') ||
      Array.from(trimmed).some(
        (character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127,
      )
    ) {
      return null;
    }
    try {
      const url = new URL(trimmed);
      const authority = trimmed.slice(trimmed.indexOf('//') + 2).split(/[/?#]/u)[0];
      if (!authority || !url.hostname || url.username || url.password || authority.includes('@'))
        return null;
      return url;
    } catch {
      return null;
    }
  };
  const saved = parse(savedUrl);
  const active = parse(activeUrl);
  if (!saved || !active) return { matches: false, downgradeWarning: false };
  const savedHost = saved.hostname.replace(/\.$/u, '');
  const activeHost = active.hostname.replace(/\.$/u, '');
  const isIp = savedHost.includes(':') || /^\d+(?:\.\d+){3}$/u.test(savedHost);
  const matches =
    activeHost === savedHost ||
    (!isIp && savedHost.includes('.') && activeHost.endsWith(`.${savedHost}`));
  return {
    matches,
    downgradeWarning: matches && saved.protocol === 'https:' && active.protocol === 'http:',
  };
}

export function matchFormFields(
  descriptors: readonly FieldDescriptor[],
): { field: FieldDescriptor; key: SemanticField }[] {
  const normalize = (value: string): string =>
    value
      .replace(/([A-Z]+)([A-Z][a-z])/gu, '$1 $2')
      .replace(/([a-z\d])([A-Z])/gu, '$1 $2')
      .toLowerCase()
      .replace(/[^a-z\d]+/gu, ' ')
      .trim();
  const autocompleteKeys: Record<string, SemanticField> = {
    username: 'username',
    'current-password': 'password',
    email: 'email',
    name: 'fullName',
    'given-name': 'firstName',
    'family-name': 'lastName',
    tel: 'phone',
    'tel-national': 'phone',
    'street-address': 'addressLine',
    'address-line1': 'addressLine',
    'address-level2': 'city',
    'postal-code': 'postalCode',
    country: 'country',
    'country-name': 'country',
    organization: 'company',
    'organization-title': 'jobTitle',
    url: 'website',
  };
  const matches: { field: FieldDescriptor; key: SemanticField }[] = [];
  for (const field of descriptors) {
    const tag = field.tag.toLowerCase();
    const type = field.type.toLowerCase();
    if (field.hidden || field.disabled || field.readOnly) continue;
    if (!['input', 'select', 'textarea'].includes(tag)) continue;
    if (tag === 'input' && !['text', 'email', 'tel', 'url', 'search', 'password'].includes(type)) {
      continue;
    }
    const tokens = field.autocomplete.toLowerCase().trim().split(/\s+/u);
    const hints = [field.name, field.id, field.label, field.placeholder].map(normalize);
    const blocked =
      /\b(?:otp|totp|captcha|cvv|cvc|pin|2fa|mfa|one time|verification code|security code|auth(?:entication)? code|(?:new|confirm|repeat|retype) password|password (?:confirm|confirmation|again|repeat)|middle name|address line [23])\b/u;
    if (
      tokens.some((token) =>
        /^(?:new-password|one-time-code|cc-.+|bday(?:-.+)?|transaction-.+|address-line[23]|address-level[134]|additional-name|honorific-.+|tel-(?!national$).+)$/u.test(
          token,
        ),
      ) ||
      hints.some((hint) => blocked.test(hint))
    ) {
      continue;
    }

    let key: SemanticField | undefined;
    if (type === 'password' && tag === 'input') {
      key = 'password';
    } else {
      // Explicit HTML semantics take precedence over heuristic labels and identifiers.
      key = tokens
        .map((token) =>
          Object.hasOwn(autocompleteKeys, token) ? autocompleteKeys[token] : undefined,
        )
        .find((value) => value !== undefined);
      if (key === 'password') continue;
      if (!key && type === 'email') key = 'email';
      if (!key && type === 'tel') key = 'phone';
      if (!key && type === 'url') key = 'website';
      const patterns: [SemanticField, RegExp][] = [
        ['email', /\be ?mail(?: address)?\b/u],
        ['username', /\b(?:user ?name|user id|login(?: id| name)?|account (?:name|id))\b/u],
        ['firstName', /\b(?:first|given|forename) ?name\b|\bforename\b/u],
        ['lastName', /\b(?:last|family|sur) ?name\b|\bsurname\b/u],
        ['fullName', /\b(?:(?:full|applicant|contact|your|customer|legal|person) )?name\b/u],
        ['phone', /\b(?:phone|telephone|mobile|cell(?:phone)?|contact number)\b/u],
        ['postalCode', /\b(?:postal(?: code)?|post ?code|zip(?: code)?)\b/u],
        ['addressLine', /\b(?:street(?: address)?|address(?: line)?(?: 1| one)?)\b/u],
        ['city', /\b(?:city|town|locality)\b/u],
        ['country', /\bcountry\b/u],
        ['jobTitle', /\b(?:job title|position|occupation|designation|professional title)\b/u],
        ['company', /\b(?:company|organization|organisation|employer|business name)\b/u],
        ['website', /\b(?:website|web site|homepage|home page|portfolio|url)\b/u],
      ];
      if (!key) {
        // A specific concept wins across all hints before a generic "name" or "address".
        const specific = patterns.filter(
          ([candidate]) => !['fullName', 'addressLine'].includes(candidate),
        );
        key = specific.find(([, pattern]) => hints.some((hint) => pattern.test(hint)))?.[0];
        if (!key)
          key = patterns.find(([, pattern]) => hints.some((hint) => pattern.test(hint)))?.[0];
      }
    }
    if (key) matches.push({ field, key });
  }
  return matches;
}

export function generateFakeFormValues(): Partial<Record<SemanticField, string>> {
  const names = [
    ['Alex', 'Parker'],
    ['Morgan', 'Reed'],
    ['Taylor', 'Brooks'],
    ['Jordan', 'Rivera'],
  ] as const;
  const [firstName, lastName] = names[Math.floor(Math.random() * names.length)] ?? names[0];
  const suffix = String(Math.floor(Math.random() * 100)).padStart(2, '0');
  const username = `${firstName}.${lastName}${suffix}`.toLowerCase();
  return {
    username,
    email: `${username}@example.test`,
    fullName: `${firstName} ${lastName}`,
    firstName,
    lastName,
    phone: `+1-555-01${suffix}`,
    addressLine: '123 Example Street',
    city: 'Sample City',
    postalCode: '00000',
    country: 'United States',
    company: 'Example Test Company',
    jobTitle: 'Test Engineer',
    website: 'https://example.test',
  };
}
