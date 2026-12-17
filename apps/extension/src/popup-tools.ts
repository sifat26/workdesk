import type { WorkDeskApiClient } from '@workdesk/api-client';
import {
  clearAutofillRecords,
  loadAutofillRecords,
  type AutofillRecord,
} from './core/autofill-vault.js';
import { createLinkDraft, type CaptureDraft } from './core/payloads.js';
import { parseTagsInput } from './core/validation.js';
import { updateActionBadge } from './core/chrome-storage.js';
import {
  generateFakeFormValues,
  matchFormFields,
  matchLoginForUrl,
  type FieldDescriptor,
} from './autofill-matcher.js';
import { fillPageFields, scanPageFields } from './page-autofill.js';
import {
  filterOpenTabs,
  isFreshTranslateSelection,
  TRANSLATE_SELECTION_KEY,
  translateText,
  validateAiBaseUrl,
  type AiProvider,
} from './tabs-and-translate.js';

interface PopupSession {
  readonly api: WorkDeskApiClient;
  readonly token: string | null;
  readonly masterKey: Uint8Array | null;
  readonly userId: string | null;
}

function element<T extends HTMLElement>(id: string): T {
  const value = document.getElementById(id);
  if (value === null) throw new Error(`Missing popup control: ${id}`);
  return value as T;
}

export class PopupTools {
  private version = 0;
  private records: AutofillRecord[] = [];
  private scan: {
    tabId: number;
    documentId: string;
    url: string;
    fields: FieldDescriptor[];
  } | null = null;
  private preview: { field: FieldDescriptor; value: string }[] = [];
  private fake = false;
  private loading = false;
  private closed = false;
  private translateAbort: AbortController | null = null;

  constructor(
    private readonly session: () => PopupSession,
    private readonly deliver: (draft: CaptureDraft) => Promise<'pushed' | 'queued'>,
    private readonly status: (message: string, tone: 'info' | 'error' | 'success') => void,
  ) {}

  bind(): void {
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-panel]')) {
      button.addEventListener('click', () => this.openPanel(button.dataset['panel'] ?? 'capture'));
    }
    element('scan-page').addEventListener('click', () => void this.scanPage());
    element('autofill-record').addEventListener('change', () => this.preparePreview(false));
    element('fake-fill').addEventListener('click', () => this.preparePreview(true));
    element('confirm-fill').addEventListener('click', () => void this.confirmFill());
    // Permission requests begin synchronously inside the user gesture.
    element('load-tabs').addEventListener('click', () => void this.loadTabs());
    element('save-tabs').addEventListener('click', () => void this.saveTabs());
    element('translate-run').addEventListener('click', () => void this.translate());
    element('translate-clear').addEventListener('click', () => this.clearTranslation());
    for (const id of [
      'translate-provider',
      'translate-base',
      'translate-model',
      'translate-key',
      'translate-input',
      'translate-language',
      'translate-preserve',
    ]) {
      element(id).addEventListener('input', () => {
        this.translateAbort?.abort();
        element<HTMLTextAreaElement>('translate-output').value = '';
      });
    }
    window.addEventListener(
      'pagehide',
      () => {
        this.closed = true;
        this.clearSensitive();
        this.clearTranslation();
      },
      { once: true },
    );
    void this.restoreSelection();
  }

  private value(id: string): string {
    return element<HTMLInputElement>(id).value;
  }

  private openPanel(name: string): void {
    for (const panel of document.querySelectorAll<HTMLElement>('[data-tool-panel]'))
      panel.hidden = panel.dataset['toolPanel'] !== name;
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-panel]'))
      button.setAttribute('aria-pressed', String(button.dataset['panel'] === name));
  }

  clearSensitive(): void {
    this.version += 1;
    clearAutofillRecords(this.records);
    this.clearPreview();
    this.scan = null;
    element<HTMLSelectElement>('autofill-record').replaceChildren(
      new Option('Scan a page to find suggestions', ''),
    );
    element('scan-summary').textContent =
      'Scan runs only on click. Unlock to load saved logins and profiles.';
    this.clearTranslation();
  }

  private clearPreview(): void {
    for (const entry of this.preview) entry.value = '';
    this.preview = [];
    this.fake = false;
    element('fill-preview').replaceChildren();
    element<HTMLButtonElement>('confirm-fill').disabled = true;
    element('fake-warning').hidden = true;
    element('downgrade-warning').hidden = true;
  }

  private async scanPage(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.clearSensitive();
    const version = this.version;
    element<HTMLButtonElement>('scan-page').disabled = true;
    try {
      const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
      if (
        tab?.id === undefined ||
        tab.url === undefined ||
        !/^https?:$/u.test(new URL(tab.url).protocol)
      )
        throw new Error('Open an HTTP or HTTPS page to scan.');
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [0] },
        func: scanPageFields,
      });
      const result = results[0];
      if (this.closed || version !== this.version) return;
      if (result?.result === undefined || !result.documentId)
        throw new Error('Unable to inspect this page.');
      this.scan = { tabId: tab.id, documentId: result.documentId, ...result.result };
      const session = this.session();
      if (session.token !== null && session.masterKey !== null && session.userId !== null) {
        await loadAutofillRecords(
          session.api,
          session.token,
          session.masterKey,
          session.userId,
          () =>
            !this.closed &&
            version === this.version &&
            this.session().masterKey === session.masterKey &&
            this.session().token === session.token,
          this.records,
        );
      }
      if (this.closed || version !== this.version) return;
      const select = element<HTMLSelectElement>('autofill-record');
      select.replaceChildren(new Option('Choose a login or profile', ''));
      for (const record of this.records) {
        if (record.kind === 'login' && !matchLoginForUrl(record.url, this.scan.url).matches)
          continue;
        select.add(
          new Option(
            `${record.kind === 'login' ? 'Login' : 'Profile'}: ${record.title}`,
            record.id,
          ),
        );
      }
      element('scan-summary').textContent =
        `${matchFormFields(this.scan.fields).length} recognized fields on ${new URL(this.scan.url).origin}. ${select.options.length - 1} saved suggestions. Top-level forms only.`;
      this.status(
        'Scan complete. Choose a saved entry or preview fake data, then confirm the fields.',
        'info',
      );
    } catch {
      if (!this.closed && version === this.version) {
        clearAutofillRecords(this.records);
        this.clearPreview();
        this.scan = null;
        this.status(
          'Page scan or vault loading failed. Restricted pages cannot be scanned; check your sign-in and connection.',
          'error',
        );
      }
    } finally {
      this.loading = false;
      element<HTMLButtonElement>('scan-page').disabled = false;
    }
  }

  private preparePreview(fake: boolean): void {
    this.clearPreview();
    if (this.scan === null) {
      this.status('Scan the active page first.', 'info');
      return;
    }
    const record = this.records.find((entry) => entry.id === this.value('autofill-record'));
    if (!fake && record === undefined) return;
    const match = record?.kind === 'login' ? matchLoginForUrl(record.url, this.scan.url) : null;
    if (!fake && match !== null && !match.matches) return;
    const values = fake ? generateFakeFormValues() : (record?.values ?? {});
    this.fake = fake;
    for (const entry of matchFormFields(this.scan.fields)) {
      if (fake && entry.key === 'password') continue;
      if (
        !fake &&
        record?.kind === 'login' &&
        !['username', 'email', 'password'].includes(entry.key)
      )
        continue;
      if (!fake && record?.kind === 'autofill_profile' && entry.key === 'password') continue;
      const value = values[entry.key];
      if (typeof value !== 'string' || value.length === 0) continue;
      this.preview.push({ field: entry.field, value });
      const row = document.createElement('li');
      row.textContent = `${entry.field.label || entry.field.name || entry.key}: ${entry.key === 'password' ? '[password hidden]' : value}`;
      element('fill-preview').appendChild(row);
    }
    element('fake-warning').hidden = !fake;
    element('downgrade-warning').hidden = fake || match?.downgradeWarning !== true;
    element<HTMLButtonElement>('confirm-fill').disabled = this.preview.length === 0;
    if (this.preview.length === 0)
      this.status('No populated values match the detected fields.', 'info');
  }

  private async confirmFill(): Promise<void> {
    const scan = this.scan;
    if (scan === null || this.preview.length === 0) return;
    if (!this.fake && this.session().masterKey === null) {
      this.clearSensitive();
      return;
    }
    const version = this.version;
    element<HTMLButtonElement>('confirm-fill').disabled = true;
    try {
      const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
      if (version !== this.version || this.closed) return;
      if (tab?.id !== scan.tabId || tab.url !== scan.url)
        throw new Error('Page changed. Scan it again.');
      // Target the exact document inspected, so a same-origin navigation cannot receive these values.
      const results = await chrome.scripting.executeScript({
        target: { tabId: scan.tabId, documentIds: [scan.documentId] },
        func: fillPageFields,
        args: [scan.url, this.preview],
      });
      if (this.closed || version !== this.version) return;
      const result = results[0]?.result;
      if (result === undefined || result.error !== undefined)
        throw new Error('Form changed. Scan and preview it again.');
      this.status(
        `Filled ${result.filled} field(s). Review the page before submitting.`,
        'success',
      );
    } catch {
      if (!this.closed && version === this.version)
        this.status('Fill cancelled or page changed. Scan and preview again.', 'error');
    } finally {
      if (version === this.version) this.clearPreview();
    }
  }

  private async loadTabs(): Promise<void> {
    try {
      const granted = await chrome.permissions.request({ permissions: ['tabs'] });
      if (!granted || this.closed) {
        this.status('Open-tab permission was not granted.', 'info');
        return;
      }
      const tabs = filterOpenTabs(await chrome.tabs.query({ currentWindow: true }));
      const list = element('open-tabs');
      list.replaceChildren();
      for (const tab of tabs) {
        const row = document.createElement('label');
        row.className = 'tab-choice';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = true;
        checkbox.dataset['url'] = tab.url;
        checkbox.dataset['title'] = tab.title;
        const label = document.createElement('span');
        label.textContent = `${tab.title || tab.url}\n${tab.url}`;
        row.append(checkbox, label);
        list.appendChild(row);
      }
      element<HTMLButtonElement>('save-tabs').disabled = tabs.length === 0;
      this.status(
        `Loaded ${tabs.length} unique web tabs in this window. Uncheck any you do not want to save.`,
        'info',
      );
    } catch {
      this.status('Unable to load open tabs.', 'error');
    }
  }

  private async saveTabs(): Promise<void> {
    const selected = [...element('open-tabs').querySelectorAll<HTMLInputElement>('input:checked')];
    if (selected.length === 0) {
      this.status('Select at least one tab.', 'info');
      return;
    }
    element<HTMLButtonElement>('save-tabs').disabled = true;
    let pushed = 0;
    let queued = 0;
    try {
      const tags = parseTagsInput(this.value('tabs-tags'));
      const collection = this.value('tabs-collection').trim();
      if (collection) tags.push(collection.toLowerCase());
      for (const checkbox of selected) {
        if (this.closed) return;
        const draft = createLinkDraft({
          url: checkbox.dataset['url'] ?? '',
          title: checkbox.dataset['title'] ?? '',
          tags,
          description: collection ? `Collection: ${collection}` : '',
        });
        const outcome = await this.deliver(draft);
        if (outcome === 'pushed') pushed += 1;
        else queued += 1;
        checkbox.checked = false;
      }
      this.status(
        `Saved ${pushed} encrypted links; ${queued} queued locally as plaintext until unlock/flush.`,
        queued ? 'info' : 'success',
      );
    } catch {
      this.status(
        `Saved ${pushed} encrypted and ${queued} queued. Remaining checked tabs were not saved.`,
        'error',
      );
    } finally {
      element<HTMLButtonElement>('save-tabs').disabled = false;
    }
  }

  private async restoreSelection(): Promise<void> {
    const version = this.version;
    try {
      const stored = await chrome.storage.session.get(TRANSLATE_SELECTION_KEY);
      const selection: unknown = stored[TRANSLATE_SELECTION_KEY];
      await chrome.storage.session.remove(TRANSLATE_SELECTION_KEY);
      if (!this.closed && version === this.version && isFreshTranslateSelection(selection)) {
        element<HTMLTextAreaElement>('translate-input').value = selection.text;
        this.openPanel('translate');
      }
      await updateActionBadge(Number(element('pending-count').textContent) || 0);
    } catch {
      /* Selection is optional and never falls back to durable storage. */
    }
  }

  private clearTranslation(): void {
    this.translateAbort?.abort();
    this.translateAbort = null;
    for (const id of ['translate-key', 'translate-input', 'translate-output'])
      element<HTMLInputElement>(id).value = '';
  }

  private async translate(): Promise<void> {
    let baseUrl: string;
    const provider: AiProvider =
      this.value('translate-provider') === 'gemini' ? 'gemini' : 'openai-compatible';
    try {
      baseUrl = validateAiBaseUrl(this.value('translate-base'), provider);
    } catch {
      this.status('Use an HTTPS provider endpoint or loopback HTTP endpoint.', 'error');
      return;
    }
    const parsed = new URL(baseUrl);
    const originPattern = `${parsed.protocol}//${parsed.hostname}/*`;
    const apiKey = this.value('translate-key').trim();
    const model = this.value('translate-model').trim();
    const text = this.value('translate-input');
    if (!apiKey || !model || !text.trim()) {
      this.status('Enter a provider key, model and text to translate.', 'error');
      return;
    }
    this.translateAbort?.abort();
    const abort = new AbortController();
    this.translateAbort = abort;
    element<HTMLButtonElement>('translate-run').disabled = true;
    element<HTMLTextAreaElement>('translate-output').value = '';
    try {
      // Chrome requires this optional origin request in the original click gesture.
      const granted = await chrome.permissions.request({ origins: [originPattern] });
      if (!granted || abort.signal.aborted || this.closed) return;
      const result = await translateText(
        { provider, apiKey, model, baseUrl },
        text,
        this.value('translate-language'),
        element<HTMLInputElement>('translate-preserve').checked,
        { signal: abort.signal },
      );
      if (!abort.signal.aborted && !this.closed) {
        element<HTMLTextAreaElement>('translate-output').value = result;
        this.status('Translation received. Nothing was saved automatically.', 'success');
      }
    } catch {
      if (!abort.signal.aborted && !this.closed)
        this.status('Translation failed. Check provider permissions, URL, model and key.', 'error');
    } finally {
      element<HTMLButtonElement>('translate-run').disabled = false;
    }
  }
}
