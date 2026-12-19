import { Component, computed, input, output, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ApiError, type MailStatusResponse, type SendMailInput } from '@workdesk/api-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_CLIENT } from '../../core/api-client';
import { AuthService, type AuthUser } from '../../core/auth.service';
import {
  CodeFormatterService,
  DEFAULT_FORMATTER_SETTINGS,
  type FormatterResult,
  type FormatterSettings,
} from '../../core/code-formatter.service';
import { EMAIL_SNIPPETS, EMAIL_TEMPLATES, type EmailSnippet } from '../../core/email-compiler';
import {
  MailVaultService,
  type MailDraft,
  type MailHistoryInput,
  type MailHistoryRecord,
  type SmtpProfileFull,
  type SmtpProfileInput,
  type SmtpProfileSummary,
} from '../../core/mail-vault.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { CodeEditor } from '../../shared/code-editor';
import { MailPage } from './mail';

@Component({
  selector: 'app-code-editor',
  template: `
    <textarea
      class="editor-stub"
      [value]="value()"
      (input)="valueChange.emit($any($event.target).value)"
    ></textarea>
  `,
})
class CodeEditorStub {
  readonly value = input('');
  readonly language = input('');
  readonly filename = input('');
  readonly readOnly = input(false);
  readonly lineWrapping = input(true);
  readonly valueChange = output<string>();
  readonly cursorChange = output<{ line: number; column: number }>();
  readonly scrollRatioChange = output<number>();
  readonly insertSpy = vi.fn<(text: string) => void>();
  readonly jumpSpy = vi.fn<(line: number, column: number) => void>();
  insertAtCursor(text: string): void {
    this.insertSpy(text);
  }
  jumpToLineColumn(line: number, column: number): void {
    this.jumpSpy(line, column);
  }
  focus(): void {
    // No-op for the test editor stub.
  }
  getContent(): string {
    return this.value();
  }
}

async function waitFor(check: () => boolean, timeoutMs = 3000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for mail UI state.');
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

async function waitForUi(
  fixture: ComponentFixture<MailPage>,
  check: () => boolean,
  timeoutMs = 3000,
): Promise<void> {
  await waitFor(() => {
    fixture.detectChanges();
    return check();
  }, timeoutMs);
}

const AUTHORIZED_STATUS: MailStatusResponse = {
  serverSmtpConfigured: true,
  userAllowedForServerSmtp: true,
  allowCustomSmtp: true,
  maxHtmlBytes: 500000,
  maxRequestsPerMinute: 20,
};

const PROFILE_SUMMARY: SmtpProfileSummary = {
  id: 'profile-1',
  name: 'Personal SMTP',
  host: 'smtp.example.test',
  port: 587,
  useSsl: false,
  useStartTls: true,
  username: 'mailer@example.test',
  fromAddress: 'mailer@example.test',
  fromName: 'WorkDesk Mailer',
  updatedAt: '2026-12-18T00:00:00.000Z',
};

const PROFILE_FULL: SmtpProfileFull = {
  ...PROFILE_SUMMARY,
  password: 'smtp-secret-password',
};

const DRAFT: MailDraft = {
  id: 'draft-1',
  title: 'Saved draft',
  to: 'alice@example.test; bob@example.test',
  cc: 'carol@example.test',
  bcc: '',
  subject: 'Draft subject',
  preheader: 'Draft preheader',
  html: '<p>Saved draft body</p>',
  updatedAt: '2026-12-18T01:00:00.000Z',
};

async function setup(options?: {
  authenticated?: boolean;
  unlocked?: boolean;
  status?: MailStatusResponse | null;
  statusError?: unknown;
  sendError?: unknown;
  profiles?: readonly SmtpProfileSummary[];
  drafts?: readonly MailDraft[];
  history?: readonly MailHistoryRecord[];
  fullProfile?: SmtpProfileFull | null;
  formatResult?: FormatterResult;
}) {
  const authenticated = options?.authenticated ?? true;
  const unlocked = options?.unlocked ?? true;
  const authStatus = signal<'loading' | 'authenticated' | 'unauthenticated'>(
    authenticated ? 'authenticated' : 'unauthenticated',
  );
  const authUser = signal<AuthUser | null>(
    authenticated
      ? { id: 'user-1', email: 'mail@example.test', deviceId: 'device-1', hasVaultBootstrap: true }
      : null,
  );
  const vaultUnlocked = signal(unlocked);
  const canReadState = computed(
    () => authStatus() === 'authenticated' && vaultUnlocked() && authUser() !== null,
  );
  const lockListeners = new Set<() => void>();
  const sessionListeners = new Set<() => void>();
  const withAuth = vi.fn(async (operation: (token: string) => Promise<unknown>) =>
    operation('token-123'),
  );

  const status = options?.status === undefined ? AUTHORIZED_STATUS : options.status;
  const getMailStatus = vi.fn(async () => {
    if (options?.statusError !== undefined) throw options.statusError;
    if (status === null) throw new ApiError(500, 'internal_error', 'No status');
    return status;
  });
  const sendMail = vi.fn<(_token: string, _input: SendMailInput) => Promise<{ sent: boolean }>>(
    async () => {
      if (options?.sendError !== undefined) throw options.sendError;
      return { sent: true };
    },
  );

  const draftsState = signal<readonly MailDraft[]>(options?.drafts ?? []);
  const profilesState = signal<readonly SmtpProfileSummary[]>(options?.profiles ?? []);
  const historyState = signal<readonly MailHistoryRecord[]>(options?.history ?? []);
  const saveDraft = vi.fn(async (input: MailDraftInputLike, existingId: string | null = null) => {
    const saved: MailDraft = {
      id: existingId ?? 'draft-new',
      title: input.title,
      to: input.to,
      cc: input.cc,
      bcc: input.bcc,
      subject: input.subject,
      preheader: input.preheader,
      html: input.html,
      updatedAt: '2026-12-18T02:00:00.000Z',
    };
    draftsState.update((current) => [saved, ...current.filter((entry) => entry.id !== saved.id)]);
    return saved;
  });
  const deleteDraft = vi.fn(async (draft: MailDraft) => {
    draftsState.update((current) => current.filter((entry) => entry.id !== draft.id));
  });
  const saveProfile = vi.fn(
    async (
      input: SmtpProfileInput,
      existingId: string | null = null,
    ): Promise<SmtpProfileSummary> => {
      const summary: SmtpProfileSummary = {
        id: existingId ?? 'profile-new',
        name: input.name,
        host: input.host,
        port: input.port,
        useSsl: input.useSsl,
        useStartTls: input.useStartTls,
        username: input.username,
        fromAddress: input.fromAddress,
        fromName: input.fromName,
        updatedAt: '2026-12-18T02:00:00.000Z',
      };
      profilesState.update((current) => [
        summary,
        ...current.filter((entry) => entry.id !== summary.id),
      ]);
      return summary;
    },
  );
  const deleteProfile = vi.fn(async (profile: SmtpProfileSummary) => {
    profilesState.update((current) => current.filter((entry) => entry.id !== profile.id));
  });
  const getProfileForSend = vi.fn(async (id: string) =>
    options?.fullProfile === undefined
      ? PROFILE_FULL.id === id
        ? PROFILE_FULL
        : null
      : options.fullProfile,
  );
  const recordHistory = vi.fn(async (input: MailHistoryInput): Promise<MailHistoryRecord> => {
    const record: MailHistoryRecord = {
      id: 'history-new',
      to: [...input.to],
      cc: [...(input.cc ?? [])],
      bcc: [...(input.bcc ?? [])],
      subject: input.subject,
      sentAt: input.sentAt ?? '2026-12-18T03:00:00.000Z',
      senderLabel: input.senderLabel,
      isTest: input.isTest,
    };
    historyState.update((current) => [record, ...current]);
    return record;
  });

  const mailVaultStub = {
    drafts: draftsState.asReadonly(),
    profiles: profilesState.asReadonly(),
    history: historyState.asReadonly(),
    canRead: canReadState,
    refresh: vi.fn(async () => undefined),
    clear: vi.fn(() => {
      draftsState.set([]);
      profilesState.set([]);
      historyState.set([]);
    }),
    saveDraft,
    deleteDraft,
    saveProfile,
    deleteProfile,
    getProfileForSend,
    recordHistory,
  };

  const formatterStub = {
    settings: signal(DEFAULT_FORMATTER_SETTINGS).asReadonly(),
    updateSettings: vi.fn(),
    format: vi.fn<
      (source: string, filename: string, settings?: FormatterSettings) => Promise<FormatterResult>
    >(async (source) => options?.formatResult ?? { ok: true, formatted: source, language: 'html' }),
  };

  await TestBed.configureTestingModule({
    imports: [MailPage],
    providers: [
      provideRouter([]),
      {
        provide: API_CLIENT,
        useValue: { getMailStatus, sendMail },
      },
      {
        provide: AuthService,
        useValue: {
          status: authStatus.asReadonly(),
          user: authUser,
          initialize: async () => undefined,
          withAuth,
          onSessionCleared: (listener: () => void) => {
            sessionListeners.add(listener);
            return () => sessionListeners.delete(listener);
          },
        },
      },
      {
        provide: VaultSessionService,
        useValue: {
          unlocked: vaultUnlocked,
          onLock: (listener: () => void) => {
            lockListeners.add(listener);
            return () => lockListeners.delete(listener);
          },
        },
      },
      { provide: MailVaultService, useValue: mailVaultStub },
      { provide: CodeFormatterService, useValue: formatterStub },
    ],
  })
    .overrideComponent(MailPage, {
      remove: { imports: [CodeEditor] },
      add: { imports: [CodeEditorStub] },
    })
    .compileComponents();
  const fixture = TestBed.createComponent(MailPage);
  fixture.detectChanges();
  await fixture.whenStable();
  if (authenticated) {
    await waitFor(() => getMailStatus.mock.calls.length >= 1);
    if (canReadState()) await waitFor(() => mailVaultStub.refresh.mock.calls.length >= 1);
  }
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  fixture.detectChanges();
  const editor = fixture.debugElement.query(By.directive(CodeEditorStub))
    .componentInstance as CodeEditorStub;
  return {
    fixture,
    editor,
    getMailStatus,
    sendMail,
    saveDraft,
    deleteDraft,
    saveProfile,
    deleteProfile,
    getProfileForSend,
    recordHistory,
    mailVaultStub,
    formatterStub,
    draftsState,
    profilesState,
    historyState,
    authUser,
    authStatus,
    vaultUnlocked,
    withAuth,
    lockListeners,
    sessionListeners,
    lock: () => {
      vaultUnlocked.set(false);
      mailVaultStub.clear();
      for (const listener of lockListeners) listener();
    },
    signOut: () => {
      authStatus.set('unauthenticated');
      authUser.set(null);
      mailVaultStub.clear();
      for (const listener of sessionListeners) listener();
    },
  };
}

interface MailDraftInputLike {
  readonly title: string;
  readonly to: string;
  readonly cc: string;
  readonly bcc: string;
  readonly subject: string;
  readonly preheader: string;
  readonly html: string;
}

function setInput(fixture: ComponentFixture<MailPage>, selector: string, value: string): void {
  const element = fixture.nativeElement.querySelector(selector) as
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  element.value = value;
  element.dispatchEvent(
    new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
  );
  fixture.detectChanges();
}

function setEditor(fixture: ComponentFixture<MailPage>, value: string): void {
  const editor = fixture.nativeElement.querySelector('textarea.editor-stub') as HTMLTextAreaElement;
  editor.value = value;
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
}

function click(fixture: ComponentFixture<MailPage>, selector: string): void {
  const element = fixture.nativeElement.querySelector(selector) as HTMLElement;
  element.click();
  fixture.detectChanges();
}

function openMailDrawer(
  fixture: ComponentFixture<MailPage>,
  tab: 'drafts' | 'settings' = 'drafts',
): void {
  if (fixture.nativeElement.querySelector('[data-testid="mail-drawer"]') === null) {
    click(fixture, '[data-testid="mail-drafts-button"]');
  }
  if (tab === 'settings') {
    click(fixture, '[data-testid="mail-drawer-tab-settings"]');
  } else if (fixture.nativeElement.querySelector('[data-testid="mail-drafts-panel"]') === null) {
    click(fixture, '[data-testid="mail-drawer-tab-drafts"]');
  }
}

describe('MailPage', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('renders a sandboxed preview iframe with desktop/mobile widths, dark invert and preheader bar', async () => {
    const { fixture, editor } = await setup();
    const iframe = fixture.nativeElement.querySelector(
      '[data-testid="mail-preview-iframe"]',
    ) as HTMLIFrameElement;
    expect(editor.language()).toBe('html');
    expect(editor.filename()).toBe('email.html');
    expect(editor.lineWrapping()).toBe(true);
    expect(iframe.getAttribute('sandbox')).toBe('');
    expect(iframe.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(iframe.getAttribute('title')).toBe('Email preview');
    expect(iframe.style.width).toBe('600px');
    expect(iframe.getAttribute('srcdoc') ?? iframe.srcdoc).toContain('<!DOCTYPE html>');
    expect(iframe.getAttribute('srcdoc') ?? iframe.srcdoc).toContain('Welcome aboard');

    click(fixture, '[data-testid="mail-preview-mobile"]');
    expect(iframe.style.width).toBe('375px');
    expect(
      (fixture.nativeElement.querySelector('[data-testid="mail-preview-frame"]') as HTMLElement)
        .style.width,
    ).toBe('375px');
    click(fixture, '[data-testid="mail-preview-desktop"]');
    expect(iframe.style.width).toBe('600px');

    click(fixture, '[data-testid="mail-preview-dark"]');
    expect(iframe.style.filter).toContain('invert(1)');
    expect(iframe.style.filter).toContain('hue-rotate(180deg)');
    click(fixture, '[data-testid="mail-preview-dark"]');
    expect(iframe.style.filter).toBe('none');

    setInput(fixture, '[data-testid="mail-preheader-input"]', 'Inbox teaser text');
    expect(
      fixture.nativeElement.querySelector('[data-testid="mail-preheader-preview"]').textContent,
    ).toContain('Inbox teaser text');
    expect(iframe.getAttribute('srcdoc') ?? iframe.srcdoc).toContain('Inbox teaser text');
  });

  it('inserts snippets at the CodeMirror cursor instead of appending HTML', async () => {
    const { fixture, editor } = await setup();
    const before = editor.value();
    click(fixture, '[data-testid="mail-snippets-button"]');
    expect(
      fixture.nativeElement.querySelector('[data-testid="mail-snippets-menu"]'),
    ).not.toBeNull();
    const first = EMAIL_SNIPPETS[0] as EmailSnippet;
    click(fixture, `[data-snippet-id="${first.id}"]`);
    expect(editor.insertSpy).toHaveBeenCalledTimes(1);
    expect(editor.insertSpy).toHaveBeenCalledWith(first.html);
    expect(editor.value()).toBe(before);
    expect(fixture.nativeElement.querySelector('[data-testid="mail-snippets-menu"]')).toBeNull();
  });

  it('applies a template to the editor and updates the compiled preview', async () => {
    const { fixture, editor } = await setup();
    const template = EMAIL_TEMPLATES.find((entry) => entry.id === 'minimal') ?? EMAIL_TEMPLATES[0];
    expect(template).toBeDefined();
    if (template === undefined) return;
    click(fixture, '[data-testid="mail-templates-button"]');
    expect(
      fixture.nativeElement.querySelector('[data-testid="mail-templates-modal"]'),
    ).not.toBeNull();
    click(fixture, `[data-testid="mail-template-card"][data-template-id="${template.id}"]`);
    expect(editor.value()).toBe(template.html);
    expect(fixture.nativeElement.querySelector('[data-testid="mail-templates-modal"]')).toBeNull();
    const iframe = fixture.nativeElement.querySelector(
      '[data-testid="mail-preview-iframe"]',
    ) as HTMLIFrameElement;
    expect(iframe.getAttribute('srcdoc') ?? iframe.srcdoc).toContain('<!DOCTYPE html>');
  });

  it('formats with Shift+Alt+F using the HTML formatter and shows lint warnings', async () => {
    const { fixture, editor, formatterStub } = await setup({
      formatResult: { ok: true, formatted: '<p>Formatted</p>', language: 'html' },
    });
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'f',
        altKey: true,
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await waitFor(() => formatterStub.format.mock.calls.length === 1);
    expect(formatterStub.format.mock.calls[0]?.[1]).toBe('email.html');
    expect(formatterStub.format.mock.calls[0]?.[2]).toEqual(DEFAULT_FORMATTER_SETTINGS);
    await waitForUi(fixture, () => editor.value() === '<p>Formatted</p>');

    setEditor(fixture, '<script>alert(1)</script><img src="x.png">');
    await waitForUi(
      fixture,
      () => fixture.nativeElement.querySelectorAll('[data-testid="mail-lint-item"]').length > 0,
    );
    const lintText = fixture.nativeElement.querySelector('[data-testid="mail-lint"]')
      .textContent as string;
    expect(lintText).toContain('script');
    expect(lintText).toContain('alt');
    expect(
      fixture.nativeElement.querySelector('[data-testid="mail-lint-count"]').textContent,
    ).toContain('2 issue(s)');
  });

  it('compiles and copies email-ready inline HTML to the clipboard', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => undefined);
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const { fixture } = await setup();
    setEditor(fixture, '<style>p{color:red}</style><p>Hello</p>');
    click(fixture, '[data-testid="mail-copy-html"]');
    await waitFor(() => writeText.mock.calls.length === 1);
    const copied = writeText.mock.calls[0]?.[0] ?? '';
    expect(copied).toContain('<!DOCTYPE html>');
    const output = new DOMParser().parseFromString(copied, 'text/html');
    expect(output.querySelector('p')?.style.color).toBe('red');
    expect(output.querySelector('style:not([data-workdesk-base-styles])')).toBeNull();
    await waitForUi(fixture, () =>
      (fixture.nativeElement.textContent as string).includes('copied to clipboard'),
    );
  });

  it('sends a test email through authorized Server SMTP with [TEST] prefix and fallback recipient', async () => {
    const { fixture, sendMail, recordHistory } = await setup();
    setInput(fixture, '[data-testid="mail-subject"]', 'Launch update');
    click(fixture, '[data-testid="mail-send-test"]');
    await waitFor(() => sendMail.mock.calls.length === 1);
    const [token, input] = sendMail.mock.calls[0] ?? [];
    expect(token).toBe('token-123');
    expect(input?.subject).toBe('[TEST] Launch update');
    expect(input?.to).toEqual(['mail@example.test']);
    expect(input?.html).toContain('<!DOCTYPE html>');
    expect(input?.customSmtp).toBeUndefined();
    await waitFor(() => recordHistory.mock.calls.length === 1);
    expect(recordHistory.mock.calls[0]?.[0]).toMatchObject({
      subject: '[TEST] Launch update',
      isTest: true,
      senderLabel: 'Server SMTP',
      to: ['mail@example.test'],
    });
    await waitForUi(fixture, () =>
      (fixture.nativeElement.textContent as string).includes('Test email sent.'),
    );
  });

  it('parses comma/semicolon recipients for normal server sends and maps API errors safely', async () => {
    const { fixture, sendMail } = await setup({
      sendError: new ApiError(429, 'rate_limited', 'Slow down'),
    });
    setInput(fixture, '[data-testid="mail-to"]', 'alice@example.test; bob@example.test');
    setInput(fixture, '[data-testid="mail-cc"]', 'carol@example.test');
    setInput(fixture, '[data-testid="mail-bcc"]', 'dave@example.test, erin@example.test');
    setInput(fixture, '[data-testid="mail-subject"]', 'Hello');
    click(fixture, '[data-testid="mail-send"]');
    await waitFor(() => sendMail.mock.calls.length === 1);
    const input = sendMail.mock.calls[0]?.[1];
    expect(input?.to).toEqual(['alice@example.test', 'bob@example.test']);
    expect(input?.cc).toEqual(['carol@example.test']);
    expect(input?.bcc).toEqual(['dave@example.test', 'erin@example.test']);
    expect(input?.subject).toBe('Hello');
    await waitForUi(fixture, () =>
      (fixture.nativeElement.textContent as string).includes('Rate limit reached'),
    );
    expect(fixture.nativeElement.textContent as string).not.toContain('Slow down');
  });

  it('shows the no-sending-method banner while keeping the editor, preview and copy usable', async () => {
    const { fixture } = await setup({
      status: {
        serverSmtpConfigured: false,
        userAllowedForServerSmtp: false,
        allowCustomSmtp: true,
        maxHtmlBytes: 500000,
        maxRequestsPerMinute: 20,
      },
      profiles: [],
    });
    await waitForUi(
      fixture,
      () => fixture.nativeElement.querySelector('[data-testid="mail-status-banner"]') !== null,
    );
    const banner = fixture.nativeElement.querySelector('[data-testid="mail-status-banner"]')
      .textContent as string;
    expect(banner).toContain(
      'No sending method configured — editor, preview and Copy HTML still work offline',
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="mail-server-disabled-reason"]')
        .textContent as string,
    ).toContain('not configured');
    expect(
      fixture.nativeElement.querySelector('[data-testid="mail-preview-iframe"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.querySelector('textarea.editor-stub')).not.toBeNull();
  });

  it('sends with a selected encrypted SMTP profile without exposing its password in the DOM', async () => {
    const { fixture, sendMail, getProfileForSend } = await setup({
      profiles: [PROFILE_SUMMARY],
      fullProfile: PROFILE_FULL,
    });
    setInput(fixture, '[data-testid="mail-sender-select"]', 'custom');
    setInput(fixture, '[data-testid="mail-profile-select"]', PROFILE_SUMMARY.id);
    setInput(fixture, '[data-testid="mail-to"]', 'alice@example.test');
    setInput(fixture, '[data-testid="mail-subject"]', 'Profile send');
    openMailDrawer(fixture, 'settings');
    click(fixture, '[data-testid="mail-profile-edit"]');
    expect(
      (
        fixture.nativeElement.querySelector(
          '[data-testid="mail-profile-password"]',
        ) as HTMLInputElement
      ).value,
    ).toBe('');
    expect(
      fixture.nativeElement
        .querySelector('[data-testid="mail-profile-password"]')
        ?.getAttribute('placeholder'),
    ).toBe('Enter new password to update');
    expect(fixture.nativeElement.innerHTML as string).not.toContain('smtp-secret-password');

    click(fixture, '[data-testid="mail-send-test"]');
    await waitFor(() => sendMail.mock.calls.length === 1);
    expect(getProfileForSend).toHaveBeenCalledWith(PROFILE_SUMMARY.id);
    const input = sendMail.mock.calls[0]?.[1];
    expect(input?.customSmtp).toEqual({
      host: PROFILE_SUMMARY.host,
      port: PROFILE_SUMMARY.port,
      useSsl: PROFILE_SUMMARY.useSsl,
      useStartTls: PROFILE_SUMMARY.useStartTls,
      username: PROFILE_SUMMARY.username,
      password: 'smtp-secret-password',
      fromAddress: PROFILE_SUMMARY.fromAddress,
      fromName: PROFILE_SUMMARY.fromName,
    });
    expect(fixture.nativeElement.innerHTML as string).not.toContain('smtp-secret-password');
  });

  it('saves, loads and deletes encrypted drafts through MailVaultService', async () => {
    const { fixture, editor, saveDraft, deleteDraft } = await setup({ drafts: [DRAFT] });
    openMailDrawer(fixture);
    click(fixture, '[data-testid="mail-draft-load"]');
    expect(editor.value()).toBe(DRAFT.html);
    expect(
      (fixture.nativeElement.querySelector('[data-testid="mail-to"]') as HTMLInputElement).value,
    ).toBe(DRAFT.to);
    expect(
      (fixture.nativeElement.querySelector('[data-testid="mail-subject"]') as HTMLInputElement)
        .value,
    ).toBe(DRAFT.subject);
    expect(
      (
        fixture.nativeElement.querySelector(
          '[data-testid="mail-preheader-input"]',
        ) as HTMLInputElement
      ).value,
    ).toBe(DRAFT.preheader);
    setInput(fixture, '[data-testid="mail-subject"]', 'Updated draft subject');
    setEditor(fixture, '<p>Updated draft body</p>');
    click(fixture, '[data-testid="mail-save-draft"]');
    await waitFor(() => saveDraft.mock.calls.length === 1);
    const [input, existingId] = saveDraft.mock.calls[0] ?? [];
    expect(existingId).toBe(DRAFT.id);
    expect(input).toMatchObject({
      title: 'Updated draft subject',
      subject: 'Updated draft subject',
      to: DRAFT.to,
      html: '<p>Updated draft body</p>',
    });
    await waitForUi(
      fixture,
      () => fixture.nativeElement.querySelector('[data-testid="mail-last-saved"]') !== null,
    );
    click(fixture, '[data-testid="mail-draft-delete"]');
    await waitFor(() => deleteDraft.mock.calls.length === 1);
  });

  it('saves an encrypted SMTP profile and clears the password input after saving', async () => {
    const { fixture, saveProfile } = await setup();
    openMailDrawer(fixture, 'settings');
    setInput(fixture, '[data-testid="mail-profile-name"]', 'Work SMTP');
    setInput(fixture, '[data-testid="mail-profile-host"]', 'smtp.work.test');
    setInput(fixture, '[data-testid="mail-profile-port"]', '465');
    setInput(fixture, '[data-testid="mail-profile-username"]', 'sender@work.test');
    setInput(fixture, '[data-testid="mail-profile-password"]', 'profile-secret-password');
    setInput(fixture, '[data-testid="mail-profile-from-address"]', 'sender@work.test');
    setInput(fixture, '[data-testid="mail-profile-from-name"]', 'Work Team');
    const form = fixture.nativeElement.querySelector(
      '[data-testid="mail-profile-form"]',
    ) as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await waitFor(() => saveProfile.mock.calls.length === 1);
    const [input, existingId] = saveProfile.mock.calls[0] ?? [];
    expect(existingId).toBeNull();
    expect(input).toMatchObject({
      name: 'Work SMTP',
      host: 'smtp.work.test',
      port: 465,
      username: 'sender@work.test',
      password: 'profile-secret-password',
      fromAddress: 'sender@work.test',
      fromName: 'Work Team',
    });
    await waitForUi(
      fixture,
      () =>
        (
          fixture.nativeElement.querySelector(
            '[data-testid="mail-profile-password"]',
          ) as HTMLInputElement
        ).value === '',
    );
    expect(fixture.nativeElement.innerHTML as string).not.toContain('profile-secret-password');
  });

  it('keeps the offline editor available with sign-in and vault-lock notices', async () => {
    const signedOut = await setup({ authenticated: false, unlocked: false });
    const authNotice = signedOut.fixture.nativeElement.querySelector(
      '[data-testid="mail-auth-notice"]',
    );
    expect(authNotice).not.toBeNull();
    expect(authNotice.textContent as string).toContain('Sign in');
    expect(authNotice.querySelector('a')?.getAttribute('href')).toBe('/auth');
    expect(
      signedOut.fixture.nativeElement.querySelector('[data-testid="mail-preview-iframe"]'),
    ).not.toBeNull();
    expect(signedOut.fixture.nativeElement.querySelector('textarea.editor-stub')).not.toBeNull();
    openMailDrawer(signedOut.fixture, 'drafts');
    expect(
      signedOut.fixture.nativeElement.querySelector('[data-testid="mail-drafts-locked"]'),
    ).not.toBeNull();
    TestBed.resetTestingModule();

    const locked = await setup({ authenticated: true, unlocked: false });
    const unlockNotice = locked.fixture.nativeElement.querySelector(
      '[data-testid="mail-unlock-notice"]',
    );
    expect(unlockNotice).not.toBeNull();
    expect(unlockNotice.querySelector('a')?.getAttribute('href')).toBe('/vault');
    openMailDrawer(locked.fixture, 'settings');
    expect(
      locked.fixture.nativeElement.querySelector('[data-testid="mail-profiles-locked"]'),
    ).not.toBeNull();
    expect(
      locked.fixture.nativeElement.querySelector('[data-testid="mail-preview-iframe"]'),
    ).not.toBeNull();
  });

  it('sends test mail only to the account email and excludes compose To, Cc and Bcc', async () => {
    const { fixture, sendMail, recordHistory } = await setup();
    setInput(fixture, '[data-testid="mail-to"]', 'customer@example.test');
    setInput(fixture, '[data-testid="mail-cc"]', 'team@example.test');
    setInput(fixture, '[data-testid="mail-bcc"]', 'audit@example.test');
    setInput(fixture, '[data-testid="mail-subject"]', '[TEST] Preview');
    await fixture.componentInstance['sendEmail'](true);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0]?.[1]).toMatchObject({
      to: ['mail@example.test'],
      subject: '[TEST] Preview',
    });
    expect(sendMail.mock.calls[0]?.[1]).not.toHaveProperty('cc');
    expect(sendMail.mock.calls[0]?.[1]).not.toHaveProperty('bcc');
    expect(recordHistory.mock.calls[0]?.[0]).toMatchObject({
      to: ['mail@example.test'],
      cc: [],
      bcc: [],
    });
  });

  it('honors disabled custom SMTP in availability, the selector and dispatch guards', async () => {
    const { fixture, sendMail, getProfileForSend } = await setup({
      status: { ...AUTHORIZED_STATUS, serverSmtpConfigured: false, allowCustomSmtp: false },
      profiles: [PROFILE_SUMMARY],
    });
    const option = fixture.nativeElement.querySelector(
      'option[value="custom"]',
    ) as HTMLOptionElement;
    expect(option.disabled).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="mail-status-banner"]'),
    ).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Custom SMTP is disabled');
    fixture.componentInstance['setSenderMode']('custom');
    setInput(fixture, '[data-testid="mail-to"]', 'recipient@example.test');
    setInput(fixture, '[data-testid="mail-subject"]', 'Hello');
    await fixture.componentInstance['sendEmail'](false);
    expect(getProfileForSend).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('adds a restrictive preview-only CSP and removes navigation, nested frames and refresh', async () => {
    const { fixture } = await setup();
    const parse = vi.spyOn(DOMParser.prototype, 'parseFromString');
    setEditor(
      fixture,
      `<meta http-equiv="refresh" content="0;url=https://tracking.example.test/refresh">
      <base href="https://tracking.example.test/"><link rel="stylesheet" href="https://tracking.example.test/style">
      <script>alert(1)</script><iframe srcdoc="<script>alert(2)</script>"></iframe>
      <a href="https://tracking.example.test/click" ping="https://tracking.example.test/ping" target="_blank">Click</a>
      <img src="https://tracking.example.test/pixel" onerror="alert(3)">
      <p style="background-image:url(https://tracking.example.test/css)">Hello</p>`,
    );
    const iframe = fixture.nativeElement.querySelector(
      '[data-testid="mail-preview-iframe"]',
    ) as HTMLIFrameElement;
    const preview = new DOMParser().parseFromString(iframe.srcdoc, 'text/html');
    const policy = preview.head.firstElementChild;
    expect(policy?.getAttribute('http-equiv')).toBe('Content-Security-Policy');
    expect(policy?.getAttribute('content')).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'",
    );
    expect(
      preview.querySelector('script, iframe, base, link, [onerror], [href], [ping], [target]'),
    ).toBeNull();
    expect(preview.querySelectorAll('meta[http-equiv]')).toHaveLength(1);
    expect(iframe.getAttribute('sandbox')).toBe('');
    expect(preview.querySelector('img')?.hasAttribute('src')).toBe(false);
    expect(
      parse.mock.calls.every(
        ([source]) => !/<(?:img|iframe|link)\b[^>]*(?:src|href)\s*=/i.test(source),
      ),
    ).toBe(true);
    expect(fixture.componentInstance['draftHtml']()).toContain(
      'https://tracking.example.test/click',
    );
  });

  it.each(['lock', 'signout', 'account-switch', 'destroy'] as const)(
    'clears vault-loaded compose and all profile plaintext after %s',
    async (boundary) => {
      const state = await setup({ drafts: [DRAFT], profiles: [PROFILE_SUMMARY] });
      const { fixture, lock, signOut, authUser } = state;
      openMailDrawer(fixture);
      click(fixture, '[data-testid="mail-draft-load"]');
      openMailDrawer(fixture, 'settings');
      click(fixture, '[data-testid="mail-profile-edit"]');
      setInput(fixture, '[data-testid="mail-profile-password"]', 'unsaved-password');
      const page = fixture.componentInstance;
      if (boundary === 'lock') lock();
      else if (boundary === 'signout') signOut();
      else if (boundary === 'account-switch')
        authUser.update((user) => (user === null ? null : { ...user, id: 'user-2' }));
      else fixture.destroy();
      if (boundary !== 'destroy') fixture.detectChanges();
      expect(page['draftHtml']()).toBe('');
      expect(page['to']()).toBe('');
      expect(page['cc']()).toBe('');
      expect(page['bcc']()).toBe('');
      expect(page['subject']()).toBe('');
      expect(page['preheader']()).toBe('');
      expect(page['activeDraftId']()).toBeNull();
      expect(page['lastSavedAt']()).toBeNull();
      expect(page['editingProfileId']()).toBeNull();
      expect(page['profileName']()).toBe('');
      expect(page['profileHost']()).toBe('');
      expect(page['profileUsername']()).toBe('');
      expect(page['profilePassword']()).toBe('');
      expect(page['profileFromAddress']()).toBe('');
      expect(page['profileFromName']()).toBe('');
      expect(page['notice']()).toBeNull();
    },
  );

  it('preserves offline typing through unlock and lock while allowing new typing after a vault draft is cleared', async () => {
    const { fixture, editor, vaultUnlocked, lock, profilesState } = await setup({
      unlocked: false,
    });
    setEditor(fixture, '<p>Offline work</p>');
    setInput(fixture, '[data-testid="mail-subject"]', 'Offline subject');
    vaultUnlocked.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(editor.value()).toBe('<p>Offline work</p>');
    lock();
    fixture.detectChanges();
    expect(editor.value()).toBe('<p>Offline work</p>');
    expect(fixture.componentInstance['subject']()).toBe('Offline subject');
    vaultUnlocked.set(true);
    fixture.detectChanges();
    profilesState.set([PROFILE_SUMMARY]);
    fixture.componentInstance['loadDraft'](DRAFT);
    lock();
    fixture.detectChanges();
    expect(editor.value()).toBe('');
    setEditor(fixture, '<p>New offline work</p>');
    fixture.detectChanges();
    expect(editor.value()).toBe('<p>New offline work</p>');
  });

  it.each(['lock', 'signout', 'account-switch', 'destroy'] as const)(
    'does not send when SMTP profile decryption finishes after %s',
    async (boundary) => {
      const { fixture, getProfileForSend, sendMail, recordHistory, lock, signOut, authUser } =
        await setup({ profiles: [PROFILE_SUMMARY] });
      const gate = deferred<SmtpProfileFull | null>();
      getProfileForSend.mockReturnValueOnce(gate.promise);
      setInput(fixture, '[data-testid="mail-sender-select"]', 'custom');
      setInput(fixture, '[data-testid="mail-to"]', 'recipient@example.test');
      setInput(fixture, '[data-testid="mail-subject"]', 'Pending email');
      const pending = fixture.componentInstance['sendEmail'](false);
      expect(getProfileForSend).toHaveBeenCalledTimes(1);
      if (boundary === 'lock') lock();
      else if (boundary === 'signout') signOut();
      else if (boundary === 'account-switch')
        authUser.update((user) => (user === null ? null : { ...user, id: 'user-2' }));
      else fixture.destroy();
      gate.resolve(PROFILE_FULL);
      await pending;
      expect(sendMail).not.toHaveBeenCalled();
      expect(recordHistory).not.toHaveBeenCalled();
      expect(fixture.componentInstance['notice']()).toBeNull();
      expect(fixture.componentInstance['localError']()).toBeNull();
    },
  );

  it('rechecks the session inside an auth retry callback before sending', async () => {
    const { fixture, withAuth, sendMail, recordHistory, lock } = await setup();
    const gate = deferred<undefined>();
    withAuth.mockImplementationOnce(async (operation) => {
      await operation('first-token');
      await gate.promise;
      return operation('retry-token');
    });
    setInput(fixture, '[data-testid="mail-to"]', 'recipient@example.test');
    setInput(fixture, '[data-testid="mail-subject"]', 'Pending retry');
    const pending = fixture.componentInstance['sendEmail'](false);
    expect(sendMail).toHaveBeenCalledTimes(1);
    lock();
    gate.resolve(undefined);
    await pending;
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(recordHistory).not.toHaveBeenCalled();
    expect(fixture.componentInstance['localError']()).toBeNull();
  });

  it('ignores a late send response after lock without recording history or a success notice', async () => {
    const { fixture, sendMail, recordHistory, lock } = await setup();
    const gate = deferred<{ sent: boolean }>();
    sendMail.mockReturnValueOnce(gate.promise);
    setInput(fixture, '[data-testid="mail-to"]', 'recipient@example.test');
    setInput(fixture, '[data-testid="mail-subject"]', 'Pending send');
    const pending = fixture.componentInstance['sendEmail'](false);
    expect(sendMail).toHaveBeenCalledTimes(1);
    lock();
    gate.resolve({ sent: true });
    await pending;
    expect(recordHistory).not.toHaveBeenCalled();
    expect(fixture.componentInstance['notice']()).toBeNull();
  });

  it('does not restore formatted vault HTML after lock or overwrite subsequent offline work', async () => {
    const { fixture, formatterStub, editor, lock } = await setup({ drafts: [DRAFT] });
    const gate = deferred<FormatterResult>();
    formatterStub.format.mockReturnValueOnce(gate.promise);
    openMailDrawer(fixture);
    click(fixture, '[data-testid="mail-draft-load"]');
    const pending = fixture.componentInstance['formatHtml']();
    lock();
    fixture.detectChanges();
    setEditor(fixture, '<p>New offline work</p>');
    gate.resolve({ ok: true, formatted: '<p>Private formatted draft</p>', language: 'html' });
    await pending;
    fixture.detectChanges();
    expect(editor.value()).toBe('<p>New offline work</p>');
    expect(fixture.componentInstance['notice']()).toBeNull();
  });

  it('ignores late draft/profile saves and removes lifecycle subscriptions on destroy', async () => {
    const {
      fixture,
      saveDraft,
      saveProfile,
      lock,
      vaultUnlocked,
      lockListeners,
      sessionListeners,
    } = await setup({ drafts: [DRAFT], profiles: [PROFILE_SUMMARY] });
    const draftGate = deferred<MailDraft>();
    const profileGate = deferred<SmtpProfileSummary>();
    saveDraft.mockReturnValueOnce(draftGate.promise);
    saveProfile.mockReturnValueOnce(profileGate.promise);
    openMailDrawer(fixture);
    click(fixture, '[data-testid="mail-draft-load"]');
    openMailDrawer(fixture, 'settings');
    click(fixture, '[data-testid="mail-profile-edit"]');
    const pendingDraft = fixture.componentInstance['saveDraft']();
    const pendingProfile = fixture.componentInstance['saveProfileForm']();
    lock();
    vaultUnlocked.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    openMailDrawer(fixture, 'settings');
    setInput(fixture, '[data-testid="mail-profile-name"]', 'New form');
    setInput(fixture, '[data-testid="mail-profile-password"]', 'new-password');
    draftGate.resolve(DRAFT);
    profileGate.resolve(PROFILE_SUMMARY);
    await Promise.all([pendingDraft, pendingProfile]);
    expect(fixture.componentInstance['activeDraftId']()).toBeNull();
    expect(fixture.componentInstance['lastSavedAt']()).toBeNull();
    expect(fixture.componentInstance['profileName']()).toBe('New form');
    expect(fixture.componentInstance['profilePassword']()).toBe('new-password');
    expect(fixture.componentInstance['notice']()).toBeNull();
    fixture.destroy();
    expect(fixture.componentInstance['profileName']()).toBe('');
    expect(fixture.componentInstance['profilePassword']()).toBe('');
    expect(lockListeners.size).toBe(0);
    expect(sessionListeners.size).toBe(0);
  });
});
