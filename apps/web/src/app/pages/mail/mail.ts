import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import DOMPurify from 'dompurify';
import { ApiError, type MailStatusResponse, type SendMailInput } from '@workdesk/api-client';
import {
  LucideCheck,
  LucideChevronDown,
  LucideClock,
  LucideCode2,
  LucideCopy,
  LucideEye,
  LucideFileText,
  LucideFormInput,
  LucideHistory,
  LucideInfo,
  LucideKeyRound,
  LucideLayoutTemplate,
  LucideLoaderCircle,
  LucideLock,
  LucideLockOpen,
  LucideMail,
  LucideMonitor,
  LucideMoon,
  LucidePencil,
  LucidePlus,
  LucidePuzzle,
  LucideRefreshCw,
  LucideSave,
  LucideSend,
  LucideServer,
  LucideShieldCheck,
  LucideSmartphone,
  LucideSparkles,
  LucideTrash,
  LucideTriangleAlert,
  LucideWandSparkles,
  LucideX,
} from '@lucide/angular';
import { API_CLIENT } from '../../core/api-client';
import { AuthService } from '../../core/auth.service';
import {
  CodeFormatterService,
  type FormatterErrorLocation,
} from '../../core/code-formatter.service';
import {
  compileEmailHtml,
  EMAIL_SNIPPETS,
  EMAIL_TEMPLATES,
  extractPreheader,
  lintEmailHtml,
  type EmailLintWarning,
  type EmailSnippet,
  type EmailTemplate,
} from '../../core/email-compiler';
import {
  MailVaultService,
  type MailDraft,
  type SmtpProfileSummary,
} from '../../core/mail-vault.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { ToastService } from '../../core/toast.service';
import { CodeEditor } from '../../shared/code-editor';

export type MailPreviewDevice = 'desktop' | 'mobile';
export type MailSenderMode = 'server' | 'custom';
export const MAIL_PREVIEW_WIDTHS: Record<MailPreviewDevice, number> = {
  desktop: 600,
  mobile: 375,
};

export function parseRecipientList(value: string): string[] {
  return value
    .split(/[,;]/u)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target.value;
  }
  if (target instanceof HTMLSelectElement) {
    return target.value;
  }
  return '';
}

function checkedValue(event: Event): boolean {
  const target = event.target;
  return target instanceof HTMLInputElement && target.checked;
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

const INITIAL_TEMPLATE = EMAIL_TEMPLATES[0] ?? null;
const INITIAL_HTML = INITIAL_TEMPLATE?.html ?? '';
const INITIAL_PREHEADER = INITIAL_HTML.length > 0 ? extractPreheader(INITIAL_HTML) : '';

function withoutRemoteResources(source: string): string {
  // Template contents stay inert while resource attributes are removed, before DOMParser runs.
  const template = document.createElement('template');
  template.innerHTML = source;
  for (const element of template.content.querySelectorAll('*')) {
    if (['BASE', 'META', 'SVG', 'MATH'].includes(element.tagName.toUpperCase())) {
      element.remove();
      continue;
    }
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const localImage =
        element.tagName === 'IMG' &&
        name === 'src' &&
        /^(?:data:image\/|blob:)/i.test(attribute.value);
      if (
        !localImage &&
        (['src', 'srcset', 'srcdoc', 'data', 'poster', 'background'].includes(name) ||
          (name === 'href' && element.tagName === 'LINK'))
      ) {
        element.removeAttribute(attribute.name);
      }
    }
  }
  return template.innerHTML;
}

type MailTextField = 'to' | 'cc' | 'bcc' | 'subject' | 'preheader';
type ProfileField =
  | 'name'
  | 'host'
  | 'port'
  | 'useSsl'
  | 'useStartTls'
  | 'username'
  | 'password'
  | 'fromAddress'
  | 'fromName';

@Component({
  selector: 'app-mail-page',
  imports: [
    RouterLink,
    CodeEditor,
    LucideCheck,
    LucideChevronDown,
    LucideClock,
    LucideCode2,
    LucideCopy,
    LucideEye,
    LucideFileText,
    LucideFormInput,
    LucideHistory,
    LucideInfo,
    LucideKeyRound,
    LucideLayoutTemplate,
    LucideLoaderCircle,
    LucideLock,
    LucideLockOpen,
    LucideMail,
    LucideMonitor,
    LucideMoon,
    LucidePencil,
    LucidePlus,
    LucidePuzzle,
    LucideRefreshCw,
    LucideSave,
    LucideSend,
    LucideServer,
    LucideShieldCheck,
    LucideSmartphone,
    LucideSparkles,
    LucideTrash,
    LucideTriangleAlert,
    LucideWandSparkles,
    LucideX,
  ],
  templateUrl: './mail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MailPage {
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly mailVault = inject(MailVaultService);
  protected readonly formatter = inject(CodeFormatterService);
  private readonly api = inject(API_CLIENT);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toasts = inject(ToastService);
  private readonly editor = viewChild<CodeEditor>('mailEditor');
  private sessionVersion = 0;
  private userId = this.auth.user()?.id ?? null;
  private authStatus = this.auth.status();
  private unlocked = this.vaultSession.unlocked();
  private vaultDraftLoaded = false;
  private destroyed = false;

  protected readonly templates = EMAIL_TEMPLATES;
  protected readonly snippets = EMAIL_SNIPPETS;
  protected readonly previewWidths = MAIL_PREVIEW_WIDTHS;

  protected readonly drafts = this.mailVault.drafts;
  protected readonly profiles = this.mailVault.profiles;
  protected readonly history = this.mailVault.history;
  protected readonly canRead = this.mailVault.canRead;

  protected readonly draftHtml = signal(INITIAL_HTML);
  protected readonly preheader = signal(INITIAL_PREHEADER);
  protected readonly to = signal('');
  protected readonly cc = signal('');
  protected readonly bcc = signal('');
  protected readonly subject = signal('');
  protected readonly activeDraftId = signal<string | null>(null);
  protected readonly lastSavedAt = signal<string | null>(null);

  protected readonly templatesOpen = signal(false);
  protected readonly snippetsOpen = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly drawerTab = signal<'drafts' | 'settings'>('drafts');
  protected readonly extraOpen = signal(false);
  protected readonly viewMode = signal<'html' | 'split' | 'preview'>('split');
  protected readonly previewDevice = signal<MailPreviewDevice>('desktop');
  protected readonly previewDark = signal(false);

  protected readonly formatterError = signal<{
    readonly message: string;
    readonly location?: FormatterErrorLocation;
  } | null>(null);
  protected readonly formatting = signal(false);
  protected readonly copying = signal(false);
  protected readonly savingDraft = signal(false);
  protected readonly savingProfile = signal(false);
  protected readonly sending = signal(false);
  protected readonly localError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly mailStatus = signal<MailStatusResponse | null>(null);
  protected readonly statusLoading = signal(false);
  protected readonly statusError = signal<string | null>(null);
  protected readonly senderMode = signal<MailSenderMode>('server');
  protected readonly selectedProfileId = signal<string | null>(null);

  protected readonly editingProfileId = signal<string | null>(null);
  protected readonly profileName = signal('');
  protected readonly profileHost = signal('');
  protected readonly profilePort = signal('587');
  protected readonly profileUseSsl = signal(false);
  protected readonly profileUseStartTls = signal(true);
  protected readonly profileUsername = signal('');
  protected readonly profilePassword = signal('');
  protected readonly profileFromAddress = signal('');
  protected readonly profileFromName = signal('');

  protected readonly previewWidth = computed(() => MAIL_PREVIEW_WIDTHS[this.previewDevice()]);
  private readonly previewSource = computed(() => withoutRemoteResources(this.draftHtml()));
  protected readonly previewSrcdoc = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.compilePreview()),
  );
  protected readonly effectivePreheader = computed(() => {
    const entered = this.preheader().trim();
    return entered.length > 0 ? entered : extractPreheader(this.previewSource());
  });
  protected readonly lintWarnings = computed<readonly EmailLintWarning[]>(() =>
    lintEmailHtml(this.previewSource()),
  );
  protected readonly lintErrors = computed(
    () => this.lintWarnings().filter((warning) => warning.severity === 'error').length,
  );
  protected readonly lintWarningCount = computed(
    () => this.lintWarnings().filter((warning) => warning.severity === 'warning').length,
  );

  protected readonly serverSmtpAvailable = computed(() => {
    const status = this.mailStatus();
    return (
      this.auth.status() === 'authenticated' &&
      status !== null &&
      status.serverSmtpConfigured &&
      status.userAllowedForServerSmtp
    );
  });
  protected readonly serverSmtpDisabledReason = computed(() => {
    if (this.statusLoading()) return 'Checking Server SMTP availability…';
    if (this.auth.status() !== 'authenticated') return 'Sign in to use Server SMTP.';
    if (this.statusError() !== null) return this.statusError() ?? 'Mail status is unavailable.';
    const status = this.mailStatus();
    if (status === null) return 'Mail sending status is not loaded.';
    if (!status.serverSmtpConfigured) return 'Server SMTP is not configured on the server.';
    if (!status.userAllowedForServerSmtp) {
      return 'Your account is not authorized to use Server SMTP.';
    }
    return '';
  });
  protected readonly customSmtpDisabledReason = computed(() => {
    if (this.auth.status() !== 'authenticated') {
      return 'Sign in and unlock your vault to use encrypted SMTP profiles.';
    }
    if (!this.vaultSession.unlocked()) {
      return 'Unlock your vault to use encrypted SMTP profiles.';
    }
    if (this.statusLoading()) return 'Checking custom SMTP availability…';
    if (this.mailStatus() === null) return 'Mail sending status is not loaded.';
    if (!this.mailStatus()?.allowCustomSmtp) return 'Custom SMTP is disabled on the server.';
    if (this.profiles().length === 0) {
      return 'No encrypted SMTP profiles yet. Create one below.';
    }
    return '';
  });
  protected readonly customSmtpAvailable = computed(
    () => this.canRead() && this.mailStatus()?.allowCustomSmtp === true && !this.statusLoading(),
  );
  protected readonly selectedProfile = computed<SmtpProfileSummary | null>(() => {
    const id = this.selectedProfileId();
    if (id === null) return null;
    return this.profiles().find((profile) => profile.id === id) ?? null;
  });
  protected readonly showNoSendingMethod = computed(
    () =>
      !this.statusLoading() &&
      !this.serverSmtpAvailable() &&
      !(this.customSmtpAvailable() && this.profiles().length > 0),
  );

  constructor() {
    const offLock = this.vaultSession.onLock(() => this.clearSensitiveState());
    const offSession = this.auth.onSessionCleared(() => this.clearSensitiveState(true));
    effect(() => {
      this.auth.user();
      this.auth.status();
      this.vaultSession.unlocked();
      untracked(() => {
        if (this.syncSession()) {
          void this.loadMailStatus();
          void this.reloadVaultData();
        }
      });
    });
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      offLock();
      offSession();
      this.vaultDraftLoaded = true;
      this.clearSensitiveState(true);
    });
    void this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      await this.auth.initialize();
    } catch {
      // Session initialization failure leaves the offline editor usable.
    }
    if (this.destroyed) return;
    await this.loadMailStatus();
    if (this.destroyed) return;
    await this.reloadVaultData();
    this.syncDefaultSender();
  }

  protected async loadMailStatus(): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed) return;
    if (this.auth.status() !== 'authenticated') {
      this.mailStatus.set(null);
      this.statusError.set(null);
      return;
    }
    this.statusLoading.set(true);
    this.statusError.set(null);
    try {
      const status = await this.auth.withAuth((token) => {
        this.assertCurrent(version);
        return this.api.getMailStatus(token);
      });
      if (!this.isCurrent(version)) return;
      this.mailStatus.set(status);
    } catch (error) {
      if (!this.isCurrent(version)) return;
      this.mailStatus.set(null);
      this.statusError.set(this.describeStatusError(error));
    } finally {
      if (this.isCurrent(version)) this.statusLoading.set(false);
    }
  }

  protected async reloadVaultData(): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed) return;
    if (!this.canRead()) {
      this.mailVault.clear();
      return;
    }
    try {
      await this.mailVault.refresh();
    } catch {
      if (!this.isCurrent(version)) return;
      this.localError.set('Unable to read encrypted mail data.');
    }
    if (!this.isCurrent(version)) return;
    this.ensureSelectedProfile();
  }

  private ensureSelectedProfile(): void {
    const current = this.selectedProfileId();
    const profiles = this.profiles();
    if (current === null || !profiles.some((profile) => profile.id === current)) {
      this.selectedProfileId.set(profiles[0]?.id ?? null);
    }
  }

  private syncDefaultSender(): void {
    if (
      this.senderMode() === 'server' &&
      !this.serverSmtpAvailable() &&
      this.customSmtpAvailable() &&
      this.profiles().length > 0
    ) {
      this.senderMode.set('custom');
    } else if (
      this.senderMode() === 'custom' &&
      (this.profiles().length === 0 || !this.customSmtpAvailable()) &&
      this.serverSmtpAvailable()
    ) {
      this.senderMode.set('server');
    }
  }

  protected updateField(field: MailTextField, event: Event): void {
    const value = fieldValue(event);
    switch (field) {
      case 'to':
        this.to.set(value);
        break;
      case 'cc':
        this.cc.set(value);
        break;
      case 'bcc':
        this.bcc.set(value);
        break;
      case 'subject':
        this.subject.set(value);
        break;
      case 'preheader':
        this.preheader.set(value);
        break;
    }
  }

  protected updateDraftHtml(value: string): void {
    this.draftHtml.set(value);
    this.formatterError.set(null);
  }

  protected openTemplates(): void {
    this.templatesOpen.set(true);
    this.snippetsOpen.set(false);
  }

  protected closeTemplates(): void {
    this.templatesOpen.set(false);
  }

  protected applyTemplate(template: EmailTemplate): void {
    this.draftHtml.set(template.html);
    this.preheader.set(extractPreheader(template.html));
    this.templatesOpen.set(false);
    this.formatterError.set(null);
    this.localError.set(null);
    this.notice.set(`Applied ${template.name} template.`);
    this.toasts.show('Template applied', template.name, 'success');
  }

  protected toggleSnippets(): void {
    this.snippetsOpen.update((open) => !open);
  }

  protected setViewMode(mode: 'html' | 'split' | 'preview'): void {
    this.viewMode.set(mode);
  }

  protected toggleExtra(): void {
    this.extraOpen.update((open) => !open);
  }

  protected openDrawer(tab: 'drafts' | 'settings' = 'drafts'): void {
    this.drawerTab.set(tab);
    this.drawerOpen.set(true);
    this.snippetsOpen.set(false);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected selectDrawerTab(tab: 'drafts' | 'settings'): void {
    this.drawerTab.set(tab);
  }

  protected insertSnippet(snippet: EmailSnippet): void {
    const editor = this.editor();
    if (editor === undefined) {
      this.localError.set('Editor is still loading. Try inserting the snippet again.');
      return;
    }
    editor.insertAtCursor(snippet.html);
    this.snippetsOpen.set(false);
    this.localError.set(null);
    this.notice.set(`Inserted ${snippet.name} at the cursor.`);
    this.toasts.show('Snippet inserted', snippet.name, 'success');
  }

  protected setPreviewDevice(device: MailPreviewDevice): void {
    this.previewDevice.set(device);
  }

  protected togglePreviewDark(): void {
    this.previewDark.update((dark) => !dark);
  }

  protected setSenderMode(mode: MailSenderMode): void {
    this.senderMode.set(mode);
  }

  protected updateSenderMode(event: Event): void {
    const value = fieldValue(event);
    if (value === 'server' || value === 'custom') this.senderMode.set(value);
  }

  protected updateSelectedProfile(event: Event): void {
    const id = fieldValue(event);
    this.selectedProfileId.set(id.length > 0 ? id : null);
    if (id.length > 0) this.senderMode.set('custom');
  }

  protected async formatHtml(): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed) return;
    if (this.formatting()) return;
    this.formatting.set(true);
    this.formatterError.set(null);
    this.notice.set(null);
    this.localError.set(null);
    try {
      const result = await this.formatter.format(
        this.draftHtml(),
        'email.html',
        this.formatter.settings(),
      );
      if (!this.isCurrent(version)) return;
      if (result.ok) {
        this.draftHtml.set(result.formatted);
        this.notice.set(`Formatted as ${result.language}.`);
        this.toasts.show('HTML formatted', `Prettier CSS-sensitivity mode applied.`, 'success');
      } else {
        this.formatterError.set(
          result.location === undefined
            ? { message: result.error }
            : { message: result.error, location: result.location },
        );
      }
    } finally {
      if (this.isCurrent(version)) this.formatting.set(false);
    }
  }

  protected jumpToFormatterError(): void {
    const location = this.formatterError()?.location;
    if (location === undefined) return;
    this.editor()?.jumpToLineColumn(location.line, location.column);
  }

  protected async copyCompiledHtml(): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed) return;
    if (this.copying()) return;
    this.copying.set(true);
    this.localError.set(null);
    this.notice.set(null);
    try {
      const compiled = compileEmailHtml(this.draftHtml(), this.preheader());
      if (globalThis.navigator.clipboard?.writeText !== undefined) {
        try {
          await globalThis.navigator.clipboard.writeText(compiled);
          if (!this.isCurrent(version)) return;
          this.notice.set('Email-ready HTML copied to clipboard.');
          this.toasts.show('Copied email-ready HTML', 'Inlined CSS compiled locally.', 'success');
          return;
        } catch {
          // Fall back to a temporary textarea selection below.
        }
      }
      if (!this.isCurrent(version)) return;
      if (this.copyWithTextarea(compiled)) {
        this.notice.set('Email-ready HTML copied to clipboard.');
        this.toasts.show('Copied email-ready HTML', 'Inlined CSS compiled locally.', 'success');
      } else {
        this.localError.set(
          'Could not copy automatically. Your browser blocked clipboard access; select the preview and copy manually.',
        );
      }
    } catch {
      if (this.isCurrent(version)) this.localError.set('Could not compile the email HTML.');
    } finally {
      if (this.isCurrent(version)) this.copying.set(false);
    }
  }

  protected async saveDraft(): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed) return;
    if (this.savingDraft()) return;
    this.localError.set(null);
    this.notice.set(null);
    if (!this.canRead()) {
      this.localError.set('Sign in and unlock your vault to save encrypted drafts.');
      return;
    }
    this.vaultDraftLoaded = true;
    this.savingDraft.set(true);
    try {
      const saved = await this.mailVault.saveDraft(
        {
          title: this.subject().trim() || 'Untitled email',
          to: this.to(),
          cc: this.cc(),
          bcc: this.bcc(),
          subject: this.subject(),
          preheader: this.preheader(),
          html: this.draftHtml(),
        },
        this.activeDraftId(),
      );
      if (!this.isCurrent(version)) return;
      this.activeDraftId.set(saved.id);
      this.lastSavedAt.set(saved.updatedAt);
      this.notice.set('Draft saved encrypted.');
      this.toasts.show('Draft saved encrypted', saved.title, 'success');
    } catch {
      if (this.isCurrent(version)) this.localError.set('Could not save the encrypted draft.');
    } finally {
      if (this.isCurrent(version)) this.savingDraft.set(false);
    }
  }

  protected newDraft(): void {
    this.vaultDraftLoaded = false;
    this.activeDraftId.set(null);
    this.lastSavedAt.set(null);
    this.to.set('');
    this.cc.set('');
    this.bcc.set('');
    this.subject.set('');
    this.preheader.set('');
    this.draftHtml.set('');
    this.formatterError.set(null);
    this.localError.set(null);
    this.notice.set('Started a new draft.');
  }

  protected loadDraft(draft: MailDraft): void {
    this.syncSession();
    if (this.destroyed || !this.canRead()) return;
    this.vaultDraftLoaded = true;
    this.activeDraftId.set(draft.id);
    this.lastSavedAt.set(draft.updatedAt);
    this.to.set(draft.to);
    this.cc.set(draft.cc);
    this.bcc.set(draft.bcc);
    this.subject.set(draft.subject);
    this.preheader.set(draft.preheader);
    this.draftHtml.set(draft.html);
    this.formatterError.set(null);
    this.localError.set(null);
    this.notice.set(`Loaded draft: ${draft.title}`);
  }

  protected async deleteDraft(draft: MailDraft): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed || !this.canRead()) return;
    this.localError.set(null);
    this.notice.set(null);
    try {
      await this.mailVault.deleteDraft(draft);
      if (!this.isCurrent(version)) return;
      if (this.activeDraftId() === draft.id) {
        this.activeDraftId.set(null);
        this.lastSavedAt.set(null);
      }
      this.notice.set('Draft deleted.');
    } catch {
      if (this.isCurrent(version)) this.localError.set('Could not delete the encrypted draft.');
    }
  }

  protected updateProfileField(field: ProfileField, event: Event): void {
    if (field === 'useSsl') {
      this.profileUseSsl.set(checkedValue(event));
      return;
    }
    if (field === 'useStartTls') {
      this.profileUseStartTls.set(checkedValue(event));
      return;
    }
    const value = fieldValue(event);
    switch (field) {
      case 'name':
        this.profileName.set(value);
        break;
      case 'host':
        this.profileHost.set(value);
        break;
      case 'port':
        this.profilePort.set(value);
        break;
      case 'username':
        this.profileUsername.set(value);
        break;
      case 'password':
        this.profilePassword.set(value);
        break;
      case 'fromAddress':
        this.profileFromAddress.set(value);
        break;
      case 'fromName':
        this.profileFromName.set(value);
        break;
    }
  }

  protected editProfile(profile: SmtpProfileSummary): void {
    this.syncSession();
    if (this.destroyed || !this.canRead()) return;
    this.editingProfileId.set(profile.id);
    this.profileName.set(profile.name);
    this.profileHost.set(profile.host);
    this.profilePort.set(String(profile.port));
    this.profileUseSsl.set(profile.useSsl);
    this.profileUseStartTls.set(profile.useStartTls);
    this.profileUsername.set(profile.username);
    this.profilePassword.set('');
    this.profileFromAddress.set(profile.fromAddress);
    this.profileFromName.set(profile.fromName);
    this.localError.set(null);
    this.notice.set(null);
  }

  protected startNewProfile(): void {
    this.resetProfileForm();
    this.localError.set(null);
    this.notice.set(null);
  }

  protected cancelProfileEdit(): void {
    this.resetProfileForm();
    this.localError.set(null);
  }

  protected async saveProfileForm(): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed) return;
    if (this.savingProfile()) return;
    this.localError.set(null);
    this.notice.set(null);
    if (!this.canRead()) {
      this.localError.set('Sign in and unlock your vault to save encrypted SMTP profiles.');
      return;
    }
    const port = Number.parseInt(this.profilePort().trim(), 10);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      this.localError.set('Enter a valid SMTP port (1-65535).');
      return;
    }
    if (this.profileName().trim().length === 0) {
      this.localError.set('Enter a profile name.');
      return;
    }
    if (this.profileHost().trim().length === 0) {
      this.localError.set('Enter an SMTP host.');
      return;
    }
    if (this.profileFromAddress().trim().length === 0) {
      this.localError.set('Enter a from address.');
      return;
    }
    if (this.editingProfileId() === null && this.profilePassword().length === 0) {
      this.localError.set('Password is required for a new SMTP profile.');
      return;
    }
    this.savingProfile.set(true);
    try {
      const saved = await this.mailVault.saveProfile(
        {
          name: this.profileName().trim(),
          host: this.profileHost().trim(),
          port,
          useSsl: this.profileUseSsl(),
          useStartTls: this.profileUseStartTls(),
          username: this.profileUsername().trim(),
          password: this.profilePassword(),
          fromAddress: this.profileFromAddress().trim(),
          fromName: this.profileFromName().trim(),
        },
        this.editingProfileId(),
      );
      if (!this.isCurrent(version)) return;
      this.resetProfileForm();
      this.selectedProfileId.set(saved.id);
      this.syncDefaultSender();
      this.notice.set('SMTP profile saved encrypted.');
    } catch {
      if (this.isCurrent(version))
        this.localError.set('Could not save the encrypted SMTP profile.');
    } finally {
      if (this.isCurrent(version)) {
        this.profilePassword.set('');
        this.savingProfile.set(false);
      }
    }
  }

  protected async deleteProfile(profile: SmtpProfileSummary): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed || !this.canRead()) return;
    if (this.savingProfile()) return;
    this.localError.set(null);
    this.notice.set(null);
    try {
      await this.mailVault.deleteProfile(profile);
      if (!this.isCurrent(version)) return;
      if (this.editingProfileId() === profile.id) this.resetProfileForm();
      if (this.selectedProfileId() === profile.id) this.selectedProfileId.set(null);
      this.ensureSelectedProfile();
      this.syncDefaultSender();
      this.notice.set('SMTP profile deleted.');
    } catch {
      if (this.isCurrent(version))
        this.localError.set('Could not delete the encrypted SMTP profile.');
    }
  }

  protected selectProfileForSending(profile: SmtpProfileSummary): void {
    this.syncSession();
    if (this.destroyed || !this.customSmtpAvailable()) return;
    this.selectedProfileId.set(profile.id);
    this.senderMode.set('custom');
  }

  protected async sendEmail(isTest: boolean): Promise<void> {
    const version = this.captureSession();
    if (this.destroyed) return;
    if (this.sending()) return;
    this.localError.set(null);
    this.notice.set(null);
    if (this.auth.status() !== 'authenticated') {
      this.localError.set('Sign in to send email.');
      return;
    }
    const subjectText = isTest ? this.testSubject(this.subject()) : this.subject().trim();
    if (subjectText.length === 0) {
      this.localError.set('Enter a subject before sending.');
      return;
    }
    const toList = parseRecipientList(this.to());
    const ccList = isTest ? [] : parseRecipientList(this.cc());
    const bccList = isTest ? [] : parseRecipientList(this.bcc());
    let effectiveTo = toList;
    if (isTest) {
      const accountEmail = this.auth.user()?.email?.trim() ?? '';
      if (accountEmail.length === 0) {
        this.localError.set('Your account needs an email address to receive a test email.');
        return;
      }
      effectiveTo = [accountEmail];
    } else if (effectiveTo.length === 0) {
      this.localError.set('Enter at least one recipient.');
      return;
    }
    const mode = this.senderMode();
    if (mode === 'server' && !this.serverSmtpAvailable()) {
      this.localError.set(this.serverSmtpDisabledReason() || 'Server SMTP is not available.');
      return;
    }
    if (mode === 'custom' && !this.canRead()) {
      this.localError.set('Unlock your vault to send with an encrypted SMTP profile.');
      return;
    }
    if (mode === 'custom' && !this.customSmtpAvailable()) {
      this.localError.set(this.customSmtpDisabledReason());
      return;
    }
    let compiled: string;
    try {
      compiled = compileEmailHtml(this.draftHtml(), this.preheader());
    } catch {
      this.localError.set('Could not compile the email HTML.');
      return;
    }
    const maxHtmlBytes = this.mailStatus()?.maxHtmlBytes;
    if (maxHtmlBytes !== undefined && maxHtmlBytes > 0) {
      const byteLength = new TextEncoder().encode(compiled).length;
      if (byteLength > maxHtmlBytes) {
        this.localError.set(
          `Compiled HTML is ${byteLength} bytes, above the server limit of ${maxHtmlBytes} bytes.`,
        );
        return;
      }
    }
    this.sending.set(true);
    let customSmtp: SendMailInput['customSmtp'];
    let senderLabel = 'Server SMTP';
    try {
      if (mode === 'custom') {
        const profileId = this.selectedProfileId() ?? this.profiles()[0]?.id ?? null;
        if (profileId === null) {
          this.localError.set('Select an encrypted SMTP profile first.');
          return;
        }
        const profile = await this.mailVault.getProfileForSend(profileId);
        if (!this.isCurrent(version) || !this.customSmtpAvailable()) return;
        if (profile === null) {
          this.localError.set('The selected encrypted SMTP profile could not be loaded.');
          return;
        }
        customSmtp = {
          host: profile.host,
          port: profile.port,
          useSsl: profile.useSsl,
          useStartTls: profile.useStartTls,
          username: profile.username,
          password: profile.password,
          fromAddress: profile.fromAddress,
          fromName: profile.fromName,
        };
        senderLabel = profile.name;
      }
      const payload: SendMailInput = {
        to: effectiveTo,
        ...(ccList.length > 0 ? { cc: ccList } : {}),
        ...(bccList.length > 0 ? { bcc: bccList } : {}),
        subject: subjectText,
        html: compiled,
        ...(customSmtp !== undefined ? { customSmtp } : {}),
      };
      await this.auth.withAuth((token) => {
        this.assertCurrent(version);
        if (mode === 'custom' ? !this.customSmtpAvailable() : !this.serverSmtpAvailable()) {
          throw new Error('Sending method is no longer available.');
        }
        return this.api.sendMail(token, payload);
      });
      if (!this.isCurrent(version)) return;
      const sentAt = new Date().toISOString();
      if (this.canRead()) {
        try {
          await this.mailVault.recordHistory({
            to: effectiveTo,
            cc: ccList,
            bcc: bccList,
            subject: subjectText,
            sentAt,
            senderLabel,
            isTest,
          });
        } catch {
          // Message delivery succeeded; history persistence is best-effort.
        }
      }
      if (!this.isCurrent(version)) return;
      this.notice.set(isTest ? 'Test email sent.' : 'Email sent.');
      this.toasts.show(
        isTest ? 'Test email sent' : 'Email sent',
        isTest ? 'Delivered to your account email.' : `Delivered to ${effectiveTo.join(', ')}.`,
        'success',
      );
    } catch (error) {
      if (this.isCurrent(version)) this.localError.set(this.describeSendError(error));
    } finally {
      if (this.isCurrent(version)) this.sending.set(false);
    }
  }

  protected formatTimestamp(value: string): string {
    return formatTimestamp(value);
  }

  private compilePreview(): string {
    // Preview restrictions must not alter the HTML exported or sent as email.
    const html = DOMPurify.sanitize(compileEmailHtml(this.previewSource(), this.preheader()), {
      WHOLE_DOCUMENT: true,
      ADD_TAGS: ['style'],
      FORBID_TAGS: ['base', 'meta', 'link', 'iframe', 'object', 'embed', 'form', 'svg', 'math'],
      FORBID_ATTR: ['href', 'target', 'ping', 'srcdoc', 'action', 'formaction'],
    });
    const preview = new DOMParser().parseFromString(html, 'text/html');
    for (const element of preview.querySelectorAll(
      'script, base, meta, link, iframe, object, embed, form, svg, math',
    )) {
      element.remove();
    }
    for (const element of preview.querySelectorAll('*')) {
      for (const attribute of [...element.attributes]) {
        if (
          attribute.name.startsWith('on') ||
          ['href', 'target', 'ping', 'srcdoc', 'action', 'formaction'].includes(attribute.name)
        ) {
          element.removeAttribute(attribute.name);
        }
      }
    }
    const csp = preview.createElement('meta');
    csp.httpEquiv = 'Content-Security-Policy';
    csp.content =
      "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'";
    preview.head.prepend(csp);
    return `<!DOCTYPE html>\n${preview.documentElement.outerHTML}`;
  }

  private syncSession(): boolean {
    const userId = this.auth.user()?.id ?? null;
    const status = this.auth.status();
    const unlocked = this.vaultSession.unlocked();
    if (userId === this.userId && status === this.authStatus && unlocked === this.unlocked) {
      return false;
    }
    const accountChanged = userId !== this.userId || status !== this.authStatus;
    this.userId = userId;
    this.authStatus = status;
    this.unlocked = unlocked;
    this.clearSensitiveState(accountChanged);
    return true;
  }

  private captureSession(): number {
    this.syncSession();
    return this.sessionVersion;
  }

  private isCurrent(version: number): boolean {
    this.syncSession();
    return !this.destroyed && this.sessionVersion === version;
  }

  private assertCurrent(version: number): void {
    if (!this.isCurrent(version)) throw new Error('Mail session changed.');
  }

  private clearSensitiveState(clearStatus = false): void {
    this.sessionVersion += 1;
    if (this.vaultDraftLoaded) this.newDraft();
    this.resetProfileForm();
    this.selectedProfileId.set(null);
    this.formatterError.set(null);
    this.localError.set(null);
    this.notice.set(null);
    this.formatting.set(false);
    this.copying.set(false);
    this.savingDraft.set(false);
    this.savingProfile.set(false);
    this.sending.set(false);
    this.statusLoading.set(false);
    this.drawerOpen.set(false);
    this.snippetsOpen.set(false);
    this.templatesOpen.set(false);
    if (clearStatus) {
      this.mailStatus.set(null);
      this.statusError.set(null);
    }
  }

  private testSubject(subject: string): string {
    const trimmed = subject.trim();
    if (trimmed.length === 0) return '';
    return trimmed.startsWith('[TEST] ') ? trimmed : `[TEST] ${trimmed}`;
  }

  private copyWithTextarea(text: string): boolean {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    try {
      textarea.focus();
      textarea.select();
      const command = (document as unknown as { execCommand?: (commandId: string) => boolean })
        .execCommand;
      return typeof command === 'function' ? command.call(document, 'copy') : false;
    } catch {
      return false;
    } finally {
      textarea.remove();
    }
  }

  private resetProfileForm(): void {
    this.editingProfileId.set(null);
    this.profileName.set('');
    this.profileHost.set('');
    this.profilePort.set('587');
    this.profileUseSsl.set(false);
    this.profileUseStartTls.set(true);
    this.profileUsername.set('');
    this.profilePassword.set('');
    this.profileFromAddress.set('');
    this.profileFromName.set('');
  }

  private describeStatusError(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 401) return 'Your session expired. Sign in again to load mail status.';
      if (error.status === 403) return 'Mail sending is not available for this account.';
    }
    return 'Unable to load mail sending status.';
  }

  private describeSendError(error: unknown): string {
    if (!(error instanceof ApiError)) {
      return 'Could not send email. Check your connection and try again.';
    }
    if (error.status === 401) return 'Your session expired. Sign in again.';
    if (error.status === 403 || error.code === 'forbidden') {
      return 'Sending is not allowed for this account or sender.';
    }
    if (error.status === 429 || error.code === 'rate_limited') {
      return 'Rate limit reached. Wait a minute before sending again.';
    }
    if (error.status === 413) return 'The compiled HTML is too large for the server limit.';
    if (error.code === 'mail_delivery_failed') {
      return 'The SMTP server rejected or failed to deliver the email. Check the sender and SMTP settings.';
    }
    if (error.code === 'invalid_request') {
      return 'The email request was invalid. Check the recipients, subject and HTML size.';
    }
    if (error.status >= 500) return 'The mail service is unavailable. Try again later.';
    return 'The mail service request failed.';
  }

  @HostListener('document:keydown', ['$event'])
  protected onDocumentKeydown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (event.key === 'Escape') {
      if (this.templatesOpen()) {
        this.templatesOpen.set(false);
        return;
      }
      if (this.snippetsOpen()) {
        this.snippetsOpen.set(false);
        return;
      }
      if (this.drawerOpen()) {
        this.drawerOpen.set(false);
        return;
      }
    }
    if (event.shiftKey && event.altKey && key === 'f') {
      event.preventDefault();
      void this.formatHtml();
    }
  }
}
