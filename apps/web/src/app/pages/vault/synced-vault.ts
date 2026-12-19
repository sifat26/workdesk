import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ApiError } from '@workdesk/api-client';
import {
  LucideCheck,
  LucideClock,
  LucideCloud,
  LucideCloudOff,
  LucideCopy,
  LucideEye,
  LucideEyeOff,
  LucideFileText,
  LucideInfo,
  LucideKeyRound,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucidePencil,
  LucidePlus,
  LucideRefreshCw,
  LucideSave,
  LucideSearch,
  LucideShieldCheck,
  LucideSparkles,
  LucideStar,
  LucideStarOff,
  LucideTrash,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import {
  estimatePasswordStrength,
  generatePassphrase,
  generatePassword,
} from '../../core/password-utils';
import { SyncEngineService } from '../../core/sync-engine.service';
import { InvalidUrlError, normalizeTags, parseTagsInput } from '../../core/vault-items.service';
import {
  getPrimaryPassword,
  SECRET_KINDS,
  secretKindLabel,
  type CustomField,
  type SecretKind,
  type SecretPayload,
  type VaultSecret,
} from '../../core/vault-secrets.service';
import { VaultSecretsService } from '../../core/vault-secrets.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { VaultBackupPanel } from '../../shared/vault-backup-panel';
import { VaultRecoveryPanel } from '../../shared/vault-recovery-panel';

type SecretFilter = 'all' | SecretKind | 'favorites' | 'reused';

interface FilterOption {
  readonly id: SecretFilter;
  readonly label: string;
}

const FILTER_OPTIONS: readonly FilterOption[] = [
  { id: 'all', label: 'All' },
  { id: 'login', label: 'Login' },
  { id: 'api_key', label: 'API Key' },
  { id: 'database', label: 'Database' },
  { id: 'ssh_key', label: 'SSH' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'recovery_codes', label: 'Recovery' },
  { id: 'note', label: 'Note' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'reused', label: 'Reused' },
];

const SENSITIVE_FIELDS = new Set([
  'password',
  'secret',
  'privateKey',
  'passphrase',
  'connectionString',
]);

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

function isSecretKind(value: string): value is SecretKind {
  return (SECRET_KINDS as readonly string[]).includes(value);
}

@Component({
  selector: 'app-synced-vault',
  host: { '(document:keydown.escape)': 'cancelDelete()' },
  imports: [
    RouterLink,
    VaultBackupPanel,
    VaultRecoveryPanel,
    LucideCheck,
    LucideClock,
    LucideCloud,
    LucideCloudOff,
    LucideCopy,
    LucideEye,
    LucideEyeOff,
    LucideFileText,
    LucideInfo,
    LucideKeyRound,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucidePencil,
    LucidePlus,
    LucideRefreshCw,
    LucideSave,
    LucideSearch,
    LucideShieldCheck,
    LucideSparkles,
    LucideStar,
    LucideStarOff,
    LucideTrash,
    LucideX,
  ],
  templateUrl: './synced-vault.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncedVault {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly syncEngine = inject(SyncEngineService);
  private readonly vaultSecrets = inject(VaultSecretsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private recoveryVersion = 0;
  private requestedItemId: string | null = null;

  protected readonly secretKinds = SECRET_KINDS;
  protected readonly filterOptions = FILTER_OPTIONS;

  protected readonly authStatus = this.auth.status;
  protected readonly user = this.auth.user;
  protected readonly unlocked = this.vaultSession.unlocked;
  protected readonly vaultBusy = this.vaultSession.busy;
  protected readonly vaultError = this.vaultSession.error;
  protected readonly bootstrapRequired = this.vaultSession.bootstrapRequired;
  protected readonly lockReason = this.vaultSession.lockReason;
  protected readonly clipboardCountdown = this.vaultSession.clipboardCountdown;
  protected readonly clipboardLabel = this.vaultSession.clipboardLabel;

  protected readonly syncing = this.syncEngine.syncing;
  protected readonly pendingCount = this.syncEngine.pendingCount;
  protected readonly lastSyncedAt = this.syncEngine.lastSyncedAt;
  protected readonly conflicts = this.syncEngine.conflicts;
  protected readonly syncError = this.syncEngine.error;

  protected readonly secrets = this.vaultSecrets.secrets;
  protected readonly unreadable = this.vaultSecrets.unreadable;
  protected readonly loadingSecrets = this.vaultSecrets.loading;
  protected readonly secretsError = this.vaultSecrets.error;
  protected readonly health = this.vaultSecrets.securityHealth;
  protected readonly reusedIds = this.vaultSecrets.reusedIds;

  protected readonly passphrase = signal('');
  protected readonly recoveryOpen = signal(false);
  protected readonly recoveryKey = signal('');
  protected readonly recoveryPassphrase = signal('');
  protected readonly recoveryConfirm = signal('');
  protected readonly recoveryBusy = signal(false);
  protected readonly filter = signal<SecretFilter>('all');
  protected readonly query = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly draftKind = signal<SecretKind>('login');
  protected readonly draftFields = signal<Record<string, string>>({});
  protected readonly draftTags = signal('');
  protected readonly draftCustomFields = signal<readonly CustomField[]>([]);
  protected readonly draftFavorite = signal(false);
  protected readonly visibleFields = signal<Record<string, boolean>>({});
  protected readonly visibleCustomFields = signal<Record<number, boolean>>({});
  protected readonly historyVisible = signal(false);

  protected readonly generatorOpen = signal(false);
  protected readonly generatorMode = signal<'password' | 'passphrase'>('password');
  protected readonly generatorLength = signal(20);
  protected readonly generatorWordCount = signal(5);
  protected readonly generatorUppercase = signal(true);
  protected readonly generatorLowercase = signal(true);
  protected readonly generatorDigits = signal(true);
  protected readonly generatorSymbols = signal(true);
  protected readonly generatorAvoidAmbiguous = signal(false);
  protected readonly generatedValue = signal('');

  protected readonly confirmDeleteId = signal<string | null>(null);
  protected readonly itemBusy = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly error = computed(
    () => this.localError() ?? this.secretsError() ?? this.syncError() ?? this.vaultError(),
  );

  protected readonly editingSecret = computed(() => {
    const id = this.editingId();
    if (id === null) return null;
    return this.secrets().find((secret) => secret.id === id) ?? null;
  });

  protected readonly generatorTarget = computed<string | null>(() => {
    const kind = this.draftKind();
    if (kind === 'login' || kind === 'database' || kind === 'wifi') return 'password';
    if (kind === 'ssh_key') return 'passphrase';
    return null;
  });

  protected readonly filteredSecrets = computed(() => {
    const query = this.query().trim().toLowerCase();
    const filter = this.filter();
    const reused = this.reusedIds();
    return [...this.secrets()]
      .filter((secret) => {
        const payload = secret.payload;
        if (filter === 'favorites' && !payload.favorite) return false;
        if (filter === 'reused' && !reused.has(secret.id)) return false;
        if (
          filter !== 'all' &&
          filter !== 'favorites' &&
          filter !== 'reused' &&
          payload.kind !== filter
        ) {
          return false;
        }
        if (query.length === 0) return true;
        return (
          payload.title.toLowerCase().includes(query) ||
          payload.tags.some((tag) => tag.includes(query)) ||
          this.summaryText(secret).toLowerCase().includes(query)
        );
      })
      .sort((left, right) => {
        if (left.payload.favorite !== right.payload.favorite) {
          return left.payload.favorite ? -1 : 1;
        }
        return right.updatedAt.localeCompare(left.updatedAt);
      });
  });

  protected readonly pendingDeleteSecret = computed<VaultSecret | null>(() => {
    const id = this.confirmDeleteId();
    if (id === null) return null;
    return this.secrets().find((secret) => secret.id === id) ?? null;
  });

  constructor() {
    const unsubscribe = this.vaultSession.onLock(() => {
      this.recoveryVersion += 1;
      this.passphrase.set('');
      this.clearRecoverySecrets();
      this.recoveryOpen.set(false);
    });
    const routerSubscription = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.applyRequestedItemFromUrl();
    });
    this.destroyRef.onDestroy(() => {
      unsubscribe();
      routerSubscription.unsubscribe();
      this.recoveryVersion += 1;
      this.passphrase.set('');
      this.clearRecoverySecrets();
    });
    this.applyRequestedItemFromUrl();
    if (this.vaultSession.unlocked() && this.auth.user() !== null) {
      void this.vaultSecrets.refresh().then(() => this.applyRequestedItem());
    }
  }

  private applyRequestedItemFromUrl(): void {
    this.requestedItemId = this.router.parseUrl(this.router.url).queryParamMap.get('item');
    this.applyRequestedItem();
  }

  private applyRequestedItem(): void {
    const id = this.requestedItemId;
    if (id === null || !this.vaultSession.unlocked()) return;
    const secret = this.secrets().find((entry) => entry.id === id);
    if (secret === undefined || this.editingId() === secret.id) return;
    this.filter.set('all');
    this.query.set('');
    this.editSecret(secret);
  }

  protected field(name: string): string {
    return this.draftFields()[name] ?? '';
  }

  protected summaryText(secret: VaultSecret): string {
    const payload = secret.payload;
    switch (payload.kind) {
      case 'login':
        return [payload.username, payload.url].filter((part) => part.length > 0).join(' · ');
      case 'api_key':
        return payload.provider;
      case 'database':
        return [payload.engine, payload.host, payload.database]
          .filter((part) => part.length > 0)
          .join(' · ');
      case 'ssh_key':
        return [payload.username, payload.host].filter((part) => part.length > 0).join('@');
      case 'wifi':
        return [payload.ssid, payload.security].filter((part) => part.length > 0).join(' · ');
      case 'recovery_codes':
        return payload.service;
      case 'note':
        return payload.content.slice(0, 80);
    }
  }

  protected kindLabel(kind: SecretKind): string {
    return secretKindLabel(kind);
  }

  protected primaryPassword(secret: VaultSecret): string {
    return getPrimaryPassword(secret.payload) ?? '';
  }

  protected strengthLabel(secret: VaultSecret): string {
    const password = this.primaryPassword(secret);
    return password.length === 0 ? '' : estimatePasswordStrength(password).level;
  }

  protected isReused(secret: VaultSecret): boolean {
    return this.reusedIds().has(secret.id);
  }

  protected isFieldVisible(field: string): boolean {
    return this.visibleFields()[field] === true;
  }

  protected isCustomFieldVisible(index: number): boolean {
    return this.visibleCustomFields()[index] === true;
  }

  protected onPassphraseInput(event: Event): void {
    this.passphrase.set(fieldValue(event));
  }

  protected toggleRecovery(): void {
    this.clearRecoverySecrets();
    this.passphrase.set('');
    this.localError.set(null);
    this.recoveryOpen.update((open) => !open);
  }

  protected onRecoveryInput(field: 'key' | 'passphrase' | 'confirm', event: Event): void {
    const value = fieldValue(event);
    if (field === 'key') this.recoveryKey.set(value);
    else if (field === 'passphrase') this.recoveryPassphrase.set(value);
    else this.recoveryConfirm.set(value);
  }

  protected async recoverVault(): Promise<void> {
    const userId = this.user()?.id;
    if (this.vaultBusy() || this.recoveryBusy() || this.unlocked() || userId === undefined) return;
    const key = this.recoveryKey();
    const passphrase = this.recoveryPassphrase();
    const confirm = this.recoveryConfirm();
    this.clearRecoverySecrets();
    this.passphrase.set('');
    this.localError.set(null);
    this.notice.set(null);
    if (key.trim().length === 0 || passphrase.length === 0) {
      this.localError.set('Enter your recovery key and a new vault passphrase.');
      return;
    }
    if (passphrase !== confirm) {
      this.localError.set('The new vault passphrases do not match. Enter them again.');
      return;
    }
    const version = ++this.recoveryVersion;
    this.recoveryBusy.set(true);
    try {
      const recovered = await this.vaultSession.recoverWithKey(key, passphrase);
      if (
        this.destroyRef.destroyed ||
        version !== this.recoveryVersion ||
        this.user()?.id !== userId
      )
        return;
      if (recovered && this.unlocked()) {
        this.recoveryOpen.set(false);
        await this.finishUnlock('Vault recovered. Use your new vault passphrase next time.');
      }
    } catch {
      if (!this.destroyRef.destroyed && version === this.recoveryVersion) {
        this.localError.set('Unable to recover the vault. Please try again.');
      }
    } finally {
      this.recoveryBusy.set(false);
    }
  }

  private clearRecoverySecrets(): void {
    this.recoveryKey.set('');
    this.recoveryPassphrase.set('');
    this.recoveryConfirm.set('');
  }

  protected setFilter(filter: SecretFilter): void {
    this.filter.set(filter);
  }

  protected onQueryInput(event: Event): void {
    this.query.set(fieldValue(event));
  }

  protected onFieldInput(name: string, event: Event): void {
    const value = fieldValue(event);
    this.draftFields.update((current) => ({ ...current, [name]: value }));
  }

  protected onTagsInput(event: Event): void {
    this.draftTags.set(fieldValue(event));
  }

  protected onFavoriteChange(event: Event): void {
    const target = event.target;
    this.draftFavorite.set(target instanceof HTMLInputElement ? target.checked : false);
  }

  protected onKindChange(event: Event): void {
    const value = fieldValue(event);
    if (isSecretKind(value)) {
      this.draftKind.set(value);
      this.visibleFields.set({});
      this.generatorOpen.set(false);
      this.localError.set(null);
    }
  }

  protected toggleFieldVisibility(field: string): void {
    this.visibleFields.update((current) => ({
      ...current,
      [field]: current[field] !== true,
    }));
  }

  protected toggleCustomFieldVisibility(index: number): void {
    this.visibleCustomFields.update((current) => ({
      ...current,
      [index]: current[index] !== true,
    }));
  }

  protected isSensitiveField(field: string): boolean {
    return SENSITIVE_FIELDS.has(field);
  }

  protected inputTypeFor(field: string): string {
    return this.isSensitiveField(field) && !this.isFieldVisible(field) ? 'password' : 'text';
  }

  protected addCustomField(): void {
    this.draftCustomFields.update((fields) => [
      ...fields,
      { label: '', value: '', sensitive: false },
    ]);
  }

  protected removeCustomField(index: number): void {
    this.draftCustomFields.update((fields) => fields.filter((_, position) => position !== index));
  }

  protected updateCustomField(index: number, patch: Partial<CustomField>): void {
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

  protected onCustomSensitiveChange(index: number, event: Event): void {
    const target = event.target;
    this.updateCustomField(index, {
      sensitive: target instanceof HTMLInputElement ? target.checked : false,
    });
  }

  protected toggleHistoryVisibility(): void {
    this.historyVisible.update((visible) => !visible);
  }

  protected async copyValue(value: string, label: string): Promise<void> {
    if (value.length === 0) return;
    const copied = await this.vaultSession.copySecret(value, label);
    if (!copied) this.localError.set('Clipboard access is unavailable in this browser context.');
  }

  protected async createVault(): Promise<void> {
    if (this.vaultBusy()) return;
    this.localError.set(null);
    this.notice.set(null);
    const passphrase = this.passphrase();
    if (passphrase.length === 0) {
      this.localError.set('Enter a vault passphrase.');
      return;
    }
    const created = await this.vaultSession.bootstrap(passphrase);
    if (created) {
      this.passphrase.set('');
      this.notice.set('Vault created. Only the wrapped master key was uploaded.');
      await this.vaultSecrets.refresh();
    }
  }

  protected async unlockVault(): Promise<void> {
    if (this.vaultBusy()) return;
    this.localError.set(null);
    this.notice.set(null);
    const passphrase = this.passphrase();
    if (passphrase.length === 0) {
      this.localError.set('Enter your vault passphrase.');
      return;
    }
    const unlocked = await this.vaultSession.unlock(passphrase);
    if (unlocked) {
      await this.finishUnlock('Vault unlocked in memory.');
    }
  }

  private async finishUnlock(message: string): Promise<void> {
    this.passphrase.set('');
    this.clearRecoverySecrets();
    this.recoveryOpen.set(false);
    this.notice.set(message);
    await this.vaultSecrets.refresh();
    this.applyRequestedItem();
  }

  protected lockVault(): void {
    this.vaultSession.lock();
    this.vaultSecrets.clear();
    this.resetEditor();
    this.localError.set(null);
    this.notice.set('Vault locked and master key zeroed.');
  }

  protected async syncNow(): Promise<void> {
    if (this.syncing() || !this.vaultSession.unlocked()) return;
    this.localError.set(null);
    this.notice.set(null);
    try {
      await this.syncEngine.syncNow();
      await this.vaultSecrets.refresh();
      this.applyRequestedItem();
      if (this.syncError() === null) this.notice.set('Sync complete.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    }
  }

  protected startNew(kind: SecretKind = this.draftKind()): void {
    this.editingId.set(null);
    this.draftKind.set(kind);
    this.draftFields.set({});
    this.draftTags.set('');
    this.draftCustomFields.set([]);
    this.draftFavorite.set(false);
    this.visibleFields.set({});
    this.visibleCustomFields.set({});
    this.historyVisible.set(false);
    this.generatorOpen.set(false);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected editSecret(secret: VaultSecret): void {
    const payload = secret.payload;
    const fields: Record<string, string> = {
      title: payload.title,
      notes: payload.notes,
    };
    if (payload.kind === 'login') {
      fields['url'] = payload.url;
      fields['username'] = payload.username;
      fields['password'] = payload.password;
    } else if (payload.kind === 'api_key') {
      fields['provider'] = payload.provider;
      fields['key'] = payload.key;
      fields['secret'] = payload.secret;
    } else if (payload.kind === 'database') {
      fields['engine'] = payload.engine;
      fields['host'] = payload.host;
      fields['port'] = payload.port;
      fields['database'] = payload.database;
      fields['username'] = payload.username;
      fields['password'] = payload.password;
      fields['connectionString'] = payload.connectionString;
    } else if (payload.kind === 'ssh_key') {
      fields['host'] = payload.host;
      fields['username'] = payload.username;
      fields['publicKey'] = payload.publicKey;
      fields['privateKey'] = payload.privateKey;
      fields['passphrase'] = payload.passphrase;
    } else if (payload.kind === 'wifi') {
      fields['ssid'] = payload.ssid;
      fields['password'] = payload.password;
      fields['security'] = payload.security;
    } else if (payload.kind === 'recovery_codes') {
      fields['service'] = payload.service;
      fields['codes'] = payload.codes.join('\n');
    } else {
      fields['content'] = payload.content;
    }
    this.editingId.set(secret.id);
    this.draftKind.set(payload.kind);
    this.draftFields.set(fields);
    this.draftTags.set(payload.tags.join(', '));
    this.draftCustomFields.set(payload.customFields.map((field) => ({ ...field })));
    this.draftFavorite.set(payload.favorite);
    this.visibleFields.set({});
    this.visibleCustomFields.set({});
    this.historyVisible.set(false);
    this.generatorOpen.set(false);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelEdit(): void {
    this.startNew(this.draftKind());
  }

  protected async toggleFavorite(secret: VaultSecret): Promise<void> {
    if (this.itemBusy() || !this.vaultSession.unlocked()) return;
    this.itemBusy.set(true);
    this.localError.set(null);
    try {
      await this.vaultSecrets.updateSecret(secret.id, {
        ...secret.payload,
        favorite: !secret.payload.favorite,
      });
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.itemBusy.set(false);
    }
  }

  protected async saveSecret(): Promise<void> {
    if (this.itemBusy()) return;
    if (!this.vaultSession.unlocked()) {
      this.localError.set('Unlock the synced vault first.');
      return;
    }
    this.itemBusy.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const payload = this.buildPayload();
      const kind = this.draftKind();
      await this.vaultSecrets.saveSecret(payload, this.editingId());
      this.startNew(kind);
      this.notice.set('Secret encrypted locally and queued for sync.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.itemBusy.set(false);
    }
  }

  protected askDelete(id: string): void {
    this.confirmDeleteId.set(id);
  }

  protected cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  protected async deleteSecret(secret: VaultSecret): Promise<void> {
    if (this.itemBusy() || !this.vaultSession.unlocked()) return;
    this.itemBusy.set(true);
    this.localError.set(null);
    try {
      await this.vaultSecrets.deleteSecret(secret);
      if (this.editingId() === secret.id) this.startNew(this.draftKind());
      this.confirmDeleteId.set(null);
      this.notice.set('Secret tombstone queued for sync.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    } finally {
      this.itemBusy.set(false);
    }
  }

  protected async resolveKeepServer(id: string): Promise<void> {
    this.localError.set(null);
    try {
      await this.syncEngine.resolveConflictKeepServer(id);
      await this.vaultSecrets.refresh();
      this.notice.set('Kept the server version of the conflicted item.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    }
  }

  protected async resolveOverwriteLocal(id: string): Promise<void> {
    this.localError.set(null);
    try {
      await this.syncEngine.resolveConflictOverwriteLocal(id);
      await this.vaultSecrets.refresh();
      this.notice.set('Local version queued to overwrite the server version.');
    } catch (error) {
      this.localError.set(this.describeError(error));
    }
  }

  protected openGenerator(): void {
    this.generatorOpen.set(true);
    this.generateValue();
  }

  protected closeGenerator(): void {
    this.generatorOpen.set(false);
  }

  protected setGeneratorMode(mode: 'password' | 'passphrase'): void {
    this.generatorMode.set(mode);
    this.generateValue();
  }

  protected onGeneratorLengthInput(event: Event): void {
    const parsed = Number.parseInt(fieldValue(event), 10);
    if (Number.isFinite(parsed)) {
      this.generatorLength.set(Math.min(64, Math.max(8, parsed)));
      this.generateValue();
    }
  }

  protected onGeneratorWordCountInput(event: Event): void {
    const parsed = Number.parseInt(fieldValue(event), 10);
    if (Number.isFinite(parsed)) {
      this.generatorWordCount.set(Math.min(8, Math.max(4, parsed)));
      this.generateValue();
    }
  }

  protected toggleGeneratorOption(
    option: 'uppercase' | 'lowercase' | 'digits' | 'symbols' | 'avoidAmbiguous',
  ): void {
    switch (option) {
      case 'uppercase':
        this.generatorUppercase.update((value) => !value);
        break;
      case 'lowercase':
        this.generatorLowercase.update((value) => !value);
        break;
      case 'digits':
        this.generatorDigits.update((value) => !value);
        break;
      case 'symbols':
        this.generatorSymbols.update((value) => !value);
        break;
      case 'avoidAmbiguous':
        this.generatorAvoidAmbiguous.update((value) => !value);
        break;
    }
    this.generateValue();
  }

  protected generateValue(): void {
    try {
      if (this.generatorMode() === 'passphrase') {
        this.generatedValue.set(generatePassphrase(this.generatorWordCount()));
      } else {
        this.generatedValue.set(
          generatePassword({
            length: this.generatorLength(),
            uppercase: this.generatorUppercase(),
            lowercase: this.generatorLowercase(),
            digits: this.generatorDigits(),
            symbols: this.generatorSymbols(),
            avoidAmbiguous: this.generatorAvoidAmbiguous(),
          }),
        );
      }
    } catch {
      this.generatedValue.set('');
    }
  }

  protected async useGeneratedValue(): Promise<void> {
    const value = this.generatedValue();
    if (value.length === 0) return;
    const target = this.generatorTarget();
    if (target === null) {
      await this.copyValue(value, 'generated value');
      return;
    }
    this.draftFields.update((current) => ({ ...current, [target]: value }));
    this.generatorOpen.set(false);
    this.notice.set('Generated password inserted into the form.');
  }

  private buildPayload(): SecretPayload {
    const now = new Date().toISOString();
    const customFields = this.draftCustomFields()
      .map((field) => ({
        label: field.label.trim(),
        value: field.value,
        sensitive: field.sensitive,
      }))
      .filter((field) => field.label.length > 0 || field.value.length > 0);
    const base = {
      title: this.field('title').trim() || 'Untitled secret',
      notes: this.field('notes'),
      tags: normalizeTags(parseTagsInput(this.draftTags())),
      customFields,
      favorite: this.draftFavorite(),
      passwordHistory: this.editingSecret()?.payload.passwordHistory ?? [],
      updatedAt: now,
    };
    const kind = this.draftKind();
    if (kind === 'login') {
      return {
        ...base,
        kind,
        url: this.field('url'),
        username: this.field('username'),
        password: this.field('password'),
      };
    }
    if (kind === 'api_key') {
      return {
        ...base,
        kind,
        provider: this.field('provider'),
        key: this.field('key'),
        secret: this.field('secret'),
      };
    }
    if (kind === 'database') {
      return {
        ...base,
        kind,
        engine: this.field('engine'),
        host: this.field('host'),
        port: this.field('port'),
        database: this.field('database'),
        username: this.field('username'),
        password: this.field('password'),
        connectionString: this.field('connectionString'),
      };
    }
    if (kind === 'ssh_key') {
      return {
        ...base,
        kind,
        host: this.field('host'),
        username: this.field('username'),
        publicKey: this.field('publicKey'),
        privateKey: this.field('privateKey'),
        passphrase: this.field('passphrase'),
      };
    }
    if (kind === 'wifi') {
      return {
        ...base,
        kind,
        ssid: this.field('ssid'),
        password: this.field('password'),
        security: this.field('security'),
      };
    }
    if (kind === 'recovery_codes') {
      return {
        ...base,
        kind,
        service: this.field('service'),
        codes: this.field('codes')
          .split(/\r?\n/u)
          .map((code) => code.trim())
          .filter((code) => code.length > 0),
      };
    }
    return { ...base, kind: 'note', content: this.field('content') };
  }

  private resetEditor(): void {
    this.editingId.set(null);
    this.draftFields.set({});
    this.draftTags.set('');
    this.draftCustomFields.set([]);
    this.draftFavorite.set(false);
    this.visibleFields.set({});
    this.visibleCustomFields.set({});
    this.historyVisible.set(false);
    this.generatorOpen.set(false);
  }

  private describeError(error: unknown): string {
    if (error instanceof InvalidUrlError) {
      return 'Enter a valid http:// or https:// URL for login secrets.';
    }
    if (error instanceof ApiError) {
      if (error.status === 401) return 'Your session expired. Sign in again.';
      return 'The sync request failed. Please try again.';
    }
    if (error instanceof Error && error.message === 'Vault is locked.') return error.message;
    return 'The vault operation failed.';
  }
}
