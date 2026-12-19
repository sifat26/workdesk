import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import {
  LucideCheck,
  LucideCloudOff,
  LucideCopy,
  LucideDices,
  LucideInfo,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideSave,
  LucideSearch,
  LucideShieldCheck,
  LucideTrash,
  LucideUserCheck,
  LucideX,
} from '@lucide/angular';
import {
  AUTOFILL_CATEGORIES,
  AutofillProfilesService,
  autofillCategoryLabel,
  filterAutofillProfiles,
  type AutofillCategory,
  type AutofillCustomField,
  type AutofillProfile,
  type AutofillProfileInput,
} from '../../core/autofill-profiles.service';
import { AuthService } from '../../core/auth.service';
import {
  FAKE_TEST_DATA_LABEL,
  generateFakeTestData,
  type FakeTestData,
} from '../../core/fake-data';
import { SyncEngineService } from '../../core/sync-engine.service';
import { VaultSessionService } from '../../core/vault-session.service';

interface DisplayField {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

function fieldValue(event: Event): string {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return target.value;
  }
  return '';
}

function isAutofillCategory(value: string): value is AutofillCategory {
  return (AUTOFILL_CATEGORIES as readonly string[]).includes(value);
}

@Component({
  selector: 'app-autofill-page',
  host: { '(document:keydown.escape)': 'cancelDelete()' },
  imports: [
    RouterLink,
    LucideCheck,
    LucideCloudOff,
    LucideCopy,
    LucideDices,
    LucideInfo,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideSave,
    LucideSearch,
    LucideShieldCheck,
    LucideTrash,
    LucideUserCheck,
    LucideX,
  ],
  templateUrl: './autofill.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AutofillPage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly syncEngine = inject(SyncEngineService);
  protected readonly profilesService = inject(AutofillProfilesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private requestedItemId: string | null = null;

  protected readonly fakeDataLabel = FAKE_TEST_DATA_LABEL;
  protected readonly categories = AUTOFILL_CATEGORIES;
  protected readonly categoryOptions: readonly (AutofillCategory | 'all')[] = [
    'all',
    ...AUTOFILL_CATEGORIES,
  ];

  protected readonly categoryFilter = signal<AutofillCategory | 'all'>('all');
  protected readonly query = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftCategory = signal<AutofillCategory>('personal');
  protected readonly draftFields = signal<Record<string, string>>({});
  protected readonly draftCustomFields = signal<readonly AutofillCustomField[]>([]);
  protected readonly fakeData = signal<FakeTestData | null>(null);
  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly profiles = this.profilesService.profiles;
  protected readonly unreadable = this.profilesService.unreadable;
  protected readonly loading = this.profilesService.loading;
  protected readonly serviceError = this.profilesService.error;
  protected readonly syncing = this.syncEngine.syncing;
  protected readonly pendingCount = this.syncEngine.pendingCount;
  protected readonly clipboardCountdown = this.vaultSession.clipboardCountdown;
  protected readonly clipboardLabel = this.vaultSession.clipboardLabel;

  protected readonly error = computed(() => this.localError() ?? this.serviceError());

  protected readonly filteredProfiles = computed(() =>
    filterAutofillProfiles(this.profiles(), this.categoryFilter(), this.query()),
  );

  protected readonly pendingDeleteProfile = computed<AutofillProfile | null>(() => {
    const id = this.confirmDeleteId();
    if (id === null) return null;
    return this.profiles().find((profile) => profile.id === id) ?? null;
  });

  constructor() {
    const routerSubscription = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.applyRequestedItemFromUrl();
    });
    this.destroyRef.onDestroy(() => routerSubscription.unsubscribe());
    this.applyRequestedItemFromUrl();
    void this.auth.initialize().then(() => this.reload());
  }

  private applyRequestedItemFromUrl(): void {
    this.requestedItemId = this.router.parseUrl(this.router.url).queryParamMap.get('item');
    this.applyRequestedItem();
  }

  private applyRequestedItem(): void {
    const id = this.requestedItemId;
    if (id === null || !this.profilesService.canRead()) return;
    const profile = this.profiles().find((entry) => entry.id === id);
    if (profile === undefined || this.editingId() === profile.id) return;
    this.categoryFilter.set('all');
    this.query.set('');
    this.editProfile(profile);
  }

  protected reload(): Promise<void> {
    if (!this.profilesService.canRead()) {
      this.profilesService.clear();
      return Promise.resolve();
    }
    return this.profilesService.refresh().then(() => this.applyRequestedItem());
  }

  protected categoryLabel(category: AutofillCategory | 'all'): string {
    return category === 'all' ? 'All' : autofillCategoryLabel(category);
  }

  protected field(name: string): string {
    return this.draftFields()[name] ?? '';
  }

  protected onFieldInput(name: string, event: Event): void {
    const value = fieldValue(event);
    this.draftFields.update((current) => ({ ...current, [name]: value }));
  }

  protected onQueryInput(event: Event): void {
    this.query.set(fieldValue(event));
  }

  protected setCategoryFilter(category: AutofillCategory | 'all'): void {
    this.categoryFilter.set(category);
  }

  protected onDraftCategoryChange(event: Event): void {
    const value = fieldValue(event);
    if (isAutofillCategory(value)) this.draftCategory.set(value);
  }

  protected addCustomField(): void {
    this.draftCustomFields.update((fields) => [...fields, { label: '', value: '' }]);
  }

  protected removeCustomField(index: number): void {
    this.draftCustomFields.update((fields) => fields.filter((_, position) => position !== index));
  }

  protected updateCustomField(index: number, patch: Partial<AutofillCustomField>): void {
    this.draftCustomFields.update((fields) =>
      fields.map((field, position) => (position === index ? { ...field, ...patch } : field)),
    );
  }

  protected onCustomLabelInput(index: number, event: Event): void {
    this.updateCustomField(index, { label: fieldValue(event) });
  }

  protected onCustomValueInput(index: number, event: Event): void {
    this.updateCustomField(index, { value: fieldValue(event) });
  }

  protected displayFields(profile: AutofillProfile): DisplayField[] {
    const entries: DisplayField[] = [
      { key: 'fullName', label: 'Full name', value: profile.fullName },
      { key: 'email', label: 'Email', value: profile.email },
      { key: 'phone', label: 'Phone', value: profile.phone },
      { key: 'addressLine', label: 'Address', value: profile.addressLine },
      { key: 'city', label: 'City', value: profile.city },
      { key: 'postalCode', label: 'Postal code', value: profile.postalCode },
      { key: 'country', label: 'Country', value: profile.country },
      { key: 'dateOfBirth', label: 'Date of birth', value: profile.dateOfBirth },
      { key: 'company', label: 'Company', value: profile.company },
      { key: 'jobTitle', label: 'Job title', value: profile.jobTitle },
      { key: 'website', label: 'Website', value: profile.website },
      { key: 'skills', label: 'Skills', value: profile.skills },
      { key: 'notes', label: 'Notes', value: profile.notes },
    ].filter((entry) => entry.value.length > 0);
    profile.customFields.forEach((field, index) => {
      if (field.value.length > 0) {
        entries.push({
          key: `custom-${index}`,
          label: field.label.length > 0 ? field.label : 'Custom field',
          value: field.value,
        });
      }
    });
    return entries;
  }

  protected summaryText(profile: AutofillProfile): string {
    const title = profile.label.length > 0 ? profile.label : profile.fullName || 'Autofill profile';
    const lines = [`${title} [${autofillCategoryLabel(profile.category)}]`];
    for (const field of this.displayFields(profile)) {
      lines.push(`${field.label}: ${field.value}`);
    }
    return lines.join('\n');
  }

  protected async copyValue(value: string, label: string): Promise<void> {
    if (value.length === 0) return;
    const copied = await this.vaultSession.copySecret(value, label);
    if (!copied) this.localError.set('Clipboard access is unavailable in this browser context.');
  }

  protected startNew(): void {
    this.editingId.set(null);
    this.draftCategory.set('personal');
    this.draftFields.set({});
    this.draftCustomFields.set([]);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected editProfile(profile: AutofillProfile): void {
    this.editingId.set(profile.id);
    this.draftCategory.set(profile.category);
    this.draftFields.set({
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
    });
    this.draftCustomFields.set(profile.customFields.map((field) => ({ ...field })));
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelEdit(): void {
    this.startNew();
  }

  protected async saveProfile(): Promise<void> {
    if (this.busy()) return;
    if (!this.profilesService.canRead()) {
      this.localError.set('Unlock your synced vault to save autofill profiles.');
      return;
    }
    const label = this.field('label').trim();
    const fullName = this.field('fullName').trim();
    if (label.length === 0 && fullName.length === 0) {
      this.localError.set('Add a profile label or full name first.');
      return;
    }
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const input: AutofillProfileInput = {
        category: this.draftCategory(),
        label,
        fullName,
        email: this.field('email'),
        phone: this.field('phone'),
        addressLine: this.field('addressLine'),
        city: this.field('city'),
        postalCode: this.field('postalCode'),
        country: this.field('country'),
        dateOfBirth: this.field('dateOfBirth'),
        company: this.field('company'),
        jobTitle: this.field('jobTitle'),
        website: this.field('website'),
        skills: this.field('skills'),
        notes: this.field('notes'),
        customFields: this.draftCustomFields(),
      };
      await this.profilesService.saveProfile(input, this.editingId());
      this.startNew();
      this.notice.set('Autofill profile encrypted locally and queued for sync.');
    } catch {
      this.localError.set('Unable to encrypt and save the autofill profile.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async duplicateProfile(profile: AutofillProfile): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      await this.profilesService.duplicateProfile(profile);
      this.notice.set('Autofill profile duplicated as a new encrypted profile.');
    } catch {
      this.localError.set('Unable to duplicate the autofill profile.');
    } finally {
      this.busy.set(false);
    }
  }

  protected askDelete(id: string): void {
    this.confirmDeleteId.set(id);
  }

  protected cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  protected async deleteProfile(profile: AutofillProfile): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.localError.set(null);
    try {
      await this.profilesService.deleteProfile(profile);
      if (this.editingId() === profile.id) this.startNew();
      this.confirmDeleteId.set(null);
      this.notice.set('Autofill profile tombstone queued for sync.');
    } catch {
      this.localError.set('Unable to delete the autofill profile.');
    } finally {
      this.busy.set(false);
    }
  }

  protected generateFake(): void {
    this.fakeData.set(generateFakeTestData());
  }

  protected async populateFromFake(): Promise<void> {
    const fake = this.fakeData() ?? generateFakeTestData();
    this.fakeData.set(fake);
    this.draftFields.update((current) => ({
      ...current,
      label: 'Fake test profile',
      fullName: fake.fullName,
      email: fake.email,
      phone: fake.phone,
      addressLine: fake.addressLine,
      city: fake.city,
      postalCode: fake.postalCode,
      country: fake.country,
      dateOfBirth: fake.dateOfBirth,
      company: fake.company,
      jobTitle: fake.jobTitle,
      website: fake.website,
      notes: 'Synthetic / Fake Test Data — Not Real',
    }));
    this.draftCustomFields.update((fields) => {
      const filtered = fields.filter((field) => field.label !== 'Synthetic UUID');
      return [...filtered, { label: 'Synthetic UUID', value: fake.uuid }];
    });
    this.localError.set(null);
    this.notice.set('Form populated with clearly labeled fake test data.');
  }

  protected async syncNow(): Promise<void> {
    if (!this.profilesService.canRead() || this.syncing()) return;
    await this.syncEngine.syncNow();
    await this.profilesService.refresh();
  }
}
