import { computed, inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { SyncEngineService } from './sync-engine.service';
import { VaultSessionService } from './vault-session.service';

export const AUTOFILL_PROFILE_KIND = 'autofill_profile';
export const AUTOFILL_CATEGORIES = [
  'personal',
  'professional',
  'address',
  'education',
  'custom',
] as const;

export type AutofillCategory = (typeof AUTOFILL_CATEGORIES)[number];

export interface AutofillCustomField {
  readonly label: string;
  readonly value: string;
}

export interface AutofillProfileInput {
  readonly category?: AutofillCategory;
  readonly label?: string;
  readonly fullName?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly addressLine?: string;
  readonly city?: string;
  readonly postalCode?: string;
  readonly country?: string;
  readonly dateOfBirth?: string;
  readonly company?: string;
  readonly jobTitle?: string;
  readonly website?: string;
  readonly skills?: string;
  readonly notes?: string;
  readonly customFields?: readonly AutofillCustomField[];
}

export interface AutofillProfileFields {
  readonly category: AutofillCategory;
  readonly label: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly addressLine: string;
  readonly city: string;
  readonly postalCode: string;
  readonly country: string;
  readonly dateOfBirth: string;
  readonly company: string;
  readonly jobTitle: string;
  readonly website: string;
  readonly skills: string;
  readonly notes: string;
  readonly customFields: AutofillCustomField[];
}

export interface AutofillProfile extends AutofillProfileFields {
  readonly id: string;
  readonly updatedAt: string;
  readonly envelopeJson: string;
}

export interface UnreadableAutofillProfile {
  readonly id: string;
  readonly updatedAt: string;
  readonly reason: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function normalizeAutofillCategory(value: unknown): AutofillCategory {
  return typeof value === 'string' && (AUTOFILL_CATEGORIES as readonly string[]).includes(value)
    ? (value as AutofillCategory)
    : 'personal';
}

function normalizeCustomFields(value: unknown): AutofillCustomField[] {
  if (!Array.isArray(value)) return [];
  const fields: AutofillCustomField[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const label = stringValue(entry['label']).trim();
    const fieldValue = stringValue(entry['value']);
    if (label.length === 0 && fieldValue.length === 0) continue;
    fields.push({ label, value: fieldValue });
  }
  return fields;
}

export function normalizeAutofillFields(input: AutofillProfileInput): AutofillProfileFields {
  return {
    category: normalizeAutofillCategory(input.category),
    label: (input.label ?? '').trim(),
    fullName: (input.fullName ?? '').trim(),
    email: (input.email ?? '').trim(),
    phone: (input.phone ?? '').trim(),
    addressLine: (input.addressLine ?? '').trim(),
    city: (input.city ?? '').trim(),
    postalCode: (input.postalCode ?? '').trim(),
    country: (input.country ?? '').trim(),
    dateOfBirth: (input.dateOfBirth ?? '').trim(),
    company: (input.company ?? '').trim(),
    jobTitle: (input.jobTitle ?? '').trim(),
    website: (input.website ?? '').trim(),
    skills: (input.skills ?? '').trim(),
    notes: (input.notes ?? '').trim(),
    customFields: normalizeCustomFields(input.customFields ?? []),
  };
}

function parseStoredProfile(raw: unknown): AutofillProfileFields | null {
  if (!isRecord(raw) || raw['kind'] !== AUTOFILL_PROFILE_KIND) return null;
  return normalizeAutofillFields({
    category: normalizeAutofillCategory(raw['category']),
    label: stringValue(raw['label']),
    fullName: stringValue(raw['fullName']),
    email: stringValue(raw['email']),
    phone: stringValue(raw['phone']),
    addressLine: stringValue(raw['addressLine']),
    city: stringValue(raw['city']),
    postalCode: stringValue(raw['postalCode']),
    country: stringValue(raw['country']),
    dateOfBirth: stringValue(raw['dateOfBirth']),
    company: stringValue(raw['company']),
    jobTitle: stringValue(raw['jobTitle']),
    website: stringValue(raw['website']),
    skills: stringValue(raw['skills']),
    notes: stringValue(raw['notes']),
    customFields: normalizeCustomFields(raw['customFields']),
  });
}

export function filterAutofillProfiles(
  profiles: readonly AutofillProfile[],
  category: AutofillCategory | 'all',
  query = '',
): AutofillProfile[] {
  const needle = query.trim().toLowerCase();
  return [...profiles]
    .filter((profile) => {
      if (category !== 'all' && profile.category !== category) return false;
      if (needle.length === 0) return true;
      return [
        profile.label,
        profile.fullName,
        profile.email,
        profile.phone,
        profile.addressLine,
        profile.city,
        profile.company,
        profile.jobTitle,
        profile.website,
        profile.skills,
        profile.notes,
        ...profile.customFields.map((field) => `${field.label} ${field.value}`),
      ].some((value) => value.toLowerCase().includes(needle));
    })
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

export function autofillCategoryLabel(category: AutofillCategory): string {
  switch (category) {
    case 'personal':
      return 'Personal';
    case 'professional':
      return 'Professional';
    case 'address':
      return 'Address';
    case 'education':
      return 'Education';
    case 'custom':
      return 'Custom';
  }
}

@Injectable({ providedIn: 'root' })
export class AutofillProfilesService {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly syncEngine = inject(SyncEngineService);

  private readonly profilesState = signal<readonly AutofillProfile[]>([]);
  private readonly unreadableState = signal<readonly UnreadableAutofillProfile[]>([]);
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);

  readonly profiles = this.profilesState.asReadonly();
  readonly unreadable = this.unreadableState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly canRead = computed(
    () =>
      this.auth.status() === 'authenticated' &&
      this.vaultSession.unlocked() &&
      this.auth.user() !== null,
  );

  constructor() {
    this.vaultSession.onLock(() => {
      this.clear();
    });
  }

  clear(): void {
    this.profilesState.set([]);
    this.unreadableState.set([]);
    this.errorState.set(null);
  }

  async refresh(): Promise<void> {
    if (!this.canRead()) {
      this.clear();
      return;
    }
    this.loadingState.set(true);
    this.errorState.set(null);
    const profiles: AutofillProfile[] = [];
    const unreadable: UnreadableAutofillProfile[] = [];
    try {
      await this.syncEngine.loadLocalState();
      const activeRows = this.syncEngine.items().filter((row) => row.deletedAt === null);
      for (const row of activeRows) {
        if (row.itemType !== 'secret') continue;
        let plaintext: Uint8Array | null = null;
        try {
          plaintext = await this.vaultSession.decryptRecord(row.envelopeJson, row.id);
          const parsed: unknown = JSON.parse(new TextDecoder().decode(plaintext));
          if (!isRecord(parsed) || parsed['kind'] !== AUTOFILL_PROFILE_KIND) continue;
          const fields = parseStoredProfile(parsed);
          if (fields === null) continue;
          profiles.push({
            id: row.id,
            ...fields,
            updatedAt: row.updatedAt,
            envelopeJson: row.envelopeJson,
          });
        } catch {
          let isProfileCandidate = false;
          try {
            if (plaintext !== null) {
              const attempt: unknown = JSON.parse(new TextDecoder().decode(plaintext));
              isProfileCandidate = isRecord(attempt) && attempt['kind'] === AUTOFILL_PROFILE_KIND;
            }
          } catch {
            isProfileCandidate = false;
          }
          if (isProfileCandidate) {
            unreadable.push({
              id: row.id,
              updatedAt: row.updatedAt,
              reason: 'Unable to decrypt this autofill profile.',
            });
          }
        } finally {
          if (plaintext !== null) plaintext.fill(0);
        }
      }
      profiles.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
      this.profilesState.set(profiles);
      this.unreadableState.set(unreadable);
    } catch {
      this.errorState.set('Unable to read local encrypted autofill profiles.');
    } finally {
      this.loadingState.set(false);
    }
  }

  saveProfile(
    input: AutofillProfileInput,
    existingId: string | null = null,
  ): Promise<AutofillProfile> {
    return this.persist(input, existingId);
  }

  duplicateProfile(profile: AutofillProfile): Promise<AutofillProfile> {
    const fields: AutofillProfileFields = {
      category: profile.category,
      label: profile.label,
      fullName: profile.fullName,
      email: profile.email,
      phone: profile.phone,
      addressLine: profile.addressLine,
      city: profile.city,
      postalCode: profile.postalCode,
      country: profile.country,
      dateOfBirth: profile.dateOfBirth,
      company: profile.company,
      jobTitle: profile.jobTitle,
      website: profile.website,
      skills: profile.skills,
      notes: profile.notes,
      customFields: profile.customFields.map((field) => ({ ...field })),
    };
    return this.persist(
      {
        ...fields,
        label: fields.label.length > 0 ? `${fields.label} (copy)` : 'Copied profile',
      },
      null,
    );
  }

  async deleteProfile(profile: AutofillProfile): Promise<void> {
    if (!this.canRead()) throw new Error('Vault is locked.');
    await this.syncEngine.queueMutation({
      id: profile.id,
      itemType: 'secret',
      envelopeJson: profile.envelopeJson,
      deleted: true,
    });
    await this.refresh();
  }

  private async persist(
    input: AutofillProfileInput,
    existingId: string | null,
  ): Promise<AutofillProfile> {
    if (!this.canRead()) throw new Error('Vault is locked.');
    const now = new Date().toISOString();
    const fields = normalizeAutofillFields(input);
    const id = existingId ?? globalThis.crypto.randomUUID();
    const payload = {
      kind: AUTOFILL_PROFILE_KIND,
      version: 1,
      ...fields,
      updatedAt: now,
    };
    const plaintext = new TextEncoder().encode(JSON.stringify(payload));
    try {
      const envelopeJson = await this.vaultSession.encryptRecord(plaintext, id);
      await this.syncEngine.queueMutation({ id, itemType: 'secret', envelopeJson });
      await this.refresh();
      const saved = this.profilesState().find((profile) => profile.id === id);
      if (saved === undefined) throw new Error('Saved profile could not be read back.');
      return saved;
    } finally {
      plaintext.fill(0);
    }
  }
}
