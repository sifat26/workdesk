import { ApiError, WorkDeskApiClient, type MeResponse } from '@workdesk/api-client';
import { zeroBytes } from '@workdesk/crypto';
import {
  chromeLocalArea,
  clearSessionToken,
  DEFAULT_API_BASE_URL,
  getSessionToken,
  loadSettings,
  normalizeApiBaseUrl,
  saveSettings,
  setSessionToken,
  updateActionBadge,
} from './core/chrome-storage.js';
import {
  createLinkDraft,
  createNoteDraft,
  createTaskDraft,
  type CaptureDraft,
  type TaskPriority,
} from './core/payloads.js';
import { flushQueue, PendingQueueStore } from './core/queue.js';
import { encryptDraftForVault, unlockVaultMasterKey } from './core/vault.js';
import { isSafeHttpUrl, parseTagsInput } from './core/validation.js';
import { PopupTools } from './popup-tools.js';
import { PopupActivity } from './popup-activity.js';

type StatusTone = 'info' | 'error' | 'success';

interface ActiveTabInfo {
  readonly title: string;
  readonly url: string;
}

interface PopupState {
  apiBaseUrl: string;
  api: WorkDeskApiClient;
  token: string | null;
  user: MeResponse | null;
  masterKey: Uint8Array | null;
  activeTab: ActiveTabInfo;
}

const queueStore = new PendingQueueStore(chromeLocalArea());

const state: PopupState = {
  apiBaseUrl: DEFAULT_API_BASE_URL,
  api: new WorkDeskApiClient(),
  token: null,
  user: null,
  masterKey: null,
  activeTab: { title: '', url: '' },
};

let sessionVersion = 0;
let popupClosed = false;
const tools = new PopupTools(
  () => ({
    api: state.api,
    token: state.token,
    masterKey: state.masterKey,
    userId: state.user?.userId ?? null,
  }),
  deliverDraft,
  showStatus,
);
const activity = new PopupActivity(
  () => ({
    api: state.api,
    token: state.token,
    masterKey: state.masterKey,
    userId: state.user?.userId ?? null,
  }),
  showStatus,
);

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`Missing popup element: ${id}`);
  return element as T;
}

function inputValue(id: string): string {
  return byId<HTMLInputElement>(id).value;
}

function showStatus(message: string, tone: StatusTone): void {
  const element = byId<HTMLDivElement>('status');
  element.textContent = message;
  element.dataset['tone'] = tone;
  element.hidden = message.length === 0;
}

function setBusy(buttonId: string, busy: boolean): void {
  byId<HTMLButtonElement>(buttonId).disabled = busy;
}

function canPush(): boolean {
  return state.token !== null && state.user !== null && state.masterKey !== null;
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Invalid credentials or session expired.';
    if (error.status === 400) return 'Check your input and try again.';
    if (error.status === 409) return 'An account with this email already exists.';
    return 'The WorkDesk API request failed.';
  }
  if (error instanceof Error && error.message.length > 0) return error.message;
  return 'The operation failed.';
}

function describeDraft(draft: CaptureDraft): string {
  if (draft.kind === 'note') {
    const title = draft.note.title.length > 0 ? draft.note.title : 'Untitled note';
    return `Note Â· ${title}`;
  }
  if (draft.kind === 'link') {
    return `Link Â· ${draft.link.title.length > 0 ? draft.link.title : draft.link.url}`;
  }
  return `Task Â· ${draft.task.title}`;
}

function lockVault(): void {
  sessionVersion += 1;
  tools.clearSensitive();
  activity.clearSensitive();
  if (state.masterKey !== null) {
    zeroBytes(state.masterKey);
    state.masterKey = null;
  }
  byId<HTMLInputElement>('vault-passphrase').value = '';
}

function render(): void {
  activity.updateSession();
  const signedIn = state.user !== null;
  byId<HTMLFormElement>('sign-in-form').hidden = signedIn;
  byId<HTMLElement>('signed-in-panel').hidden = !signedIn;
  byId<HTMLElement>('vault-unlocked-panel').hidden = !signedIn || state.masterKey === null;
  byId<HTMLFormElement>('vault-unlock-form').hidden = !signedIn || state.masterKey !== null;
  byId<HTMLInputElement>('api-base-url').value = state.apiBaseUrl;

  if (state.user !== null) {
    byId<HTMLElement>('signed-in-email').textContent = state.user.email;
    const vaultReady = state.masterKey !== null;
    byId<HTMLElement>('vault-badge').textContent = vaultReady ? 'Vault unlocked' : 'Vault locked';
    byId<HTMLElement>('vault-badge').dataset['ready'] = String(vaultReady);
  }

  const tabUrl = state.activeTab.url;
  const safeTab = isSafeHttpUrl(tabUrl);
  byId<HTMLElement>('tab-preview').textContent =
    tabUrl.length === 0
      ? 'No active page detected.'
      : `${state.activeTab.title.length > 0 ? `${state.activeTab.title} â€” ` : ''}${tabUrl}`;
  byId<HTMLButtonElement>('save-tab-button').disabled = !safeTab;

  const hint = byId<HTMLElement>('capture-hint');
  if (state.user === null) {
    hint.textContent =
      'Signed out: captures are stored in the local pending queue until you sign in and unlock the vault.';
  } else if (state.masterKey === null) {
    hint.textContent =
      'Vault locked: captures are stored in the local pending queue until you unlock the vault.';
  } else {
    hint.textContent = 'Vault unlocked: captures are encrypted locally and pushed immediately.';
  }
}

async function refreshQueue(): Promise<void> {
  const queue = await queueStore.list();
  byId<HTMLElement>('pending-count').textContent = String(queue.length);
  const list = byId<HTMLUListElement>('pending-list');
  list.replaceChildren(
    ...queue.slice(0, 6).map((draft) => {
      const item = document.createElement('li');
      item.textContent = describeDraft(draft);
      return item;
    }),
  );
  if (queue.length > 6) {
    const more = document.createElement('li');
    more.textContent = `+ ${queue.length - 6} more queued`;
    list.appendChild(more);
  }
  byId<HTMLButtonElement>('flush-button').disabled = queue.length === 0 || !canPush();
  await updateActionBadge(queue.length);
}

async function loadActiveTab(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    state.activeTab = {
      title: typeof tab?.title === 'string' ? tab.title : '',
      url: typeof tab?.url === 'string' ? tab.url : '',
    };
  } catch {
    state.activeTab = { title: '', url: '' };
  }
}

async function restoreSession(): Promise<void> {
  const token = await getSessionToken();
  if (token === null) return;
  try {
    const user = await state.api.me(token);
    state.token = token;
    state.user = user;
  } catch {
    await clearSessionToken();
    state.token = null;
    state.user = null;
  }
}

async function handleSaveSettings(): Promise<void> {
  const normalized = normalizeApiBaseUrl(inputValue('api-base-url'));
  if (normalized === null) {
    showStatus('Enter a valid http:// or https:// API base URL.', 'error');
    return;
  }
  await saveSettings({ apiBaseUrl: normalized });
  state.apiBaseUrl = normalized;
  state.api = new WorkDeskApiClient({ baseUrl: normalized });
  await clearSessionToken();
  state.token = null;
  state.user = null;
  lockVault();
  render();
  await refreshQueue();
  showStatus('API base URL saved. Sign in again.', 'success');
}

async function handleSignIn(): Promise<void> {
  const email = inputValue('sign-in-email').trim();
  const password = inputValue('sign-in-password');
  const deviceName = inputValue('sign-in-device').trim();
  if (email.length === 0 || password.length === 0 || deviceName.length === 0) {
    showStatus('Enter email, password and a device name.', 'error');
    return;
  }
  setBusy('sign-in-button', true);
  try {
    const response = await state.api.login({ email, password, deviceName });
    await setSessionToken(response.accessToken);
    const user = await state.api.me(response.accessToken);
    state.token = response.accessToken;
    state.user = user;
    byId<HTMLInputElement>('sign-in-password').value = '';
    render();
    await refreshQueue();
    showStatus('Signed in.', 'success');
  } catch (error) {
    showStatus(describeError(error), 'error');
  } finally {
    setBusy('sign-in-button', false);
  }
}

async function handleSignOut(): Promise<void> {
  const token = state.token;
  lockVault();
  if (token !== null) {
    try {
      await state.api.logout(token);
    } catch {
      // Local session is cleared regardless of server availability.
    }
  }
  await clearSessionToken();
  state.token = null;
  state.user = null;
  lockVault();
  render();
  await refreshQueue();
  showStatus('Signed out.', 'info');
}

async function handleUnlockVault(): Promise<void> {
  const user = state.user;
  const token = state.token;
  if (user === null || token === null) {
    showStatus('Sign in before unlocking the vault.', 'error');
    return;
  }
  const passphrase = inputValue('vault-passphrase');
  if (passphrase.length === 0) {
    showStatus('Enter your vault passphrase.', 'error');
    return;
  }
  setBusy('unlock-button', true);
  const version = sessionVersion;
  byId<HTMLInputElement>('vault-passphrase').value = '';
  try {
    const bootstrap = await state.api.getVaultBootstrap(token);
    const masterKey = await unlockVaultMasterKey(passphrase, bootstrap, user.userId);
    if (
      popupClosed ||
      sessionVersion !== version ||
      state.token !== token ||
      state.user?.userId !== user.userId
    ) {
      zeroBytes(masterKey);
      return;
    }
    lockVault();
    state.masterKey = masterKey;
    render();
    await refreshQueue();
    showStatus('Vault unlocked in this popup only.', 'success');
  } catch (error) {
    showStatus(describeError(error), 'error');
  } finally {
    setBusy('unlock-button', false);
  }
}

async function handleSessionExpired(): Promise<void> {
  await clearSessionToken();
  state.token = null;
  state.user = null;
  lockVault();
  render();
  await refreshQueue();
}

async function deliverDraft(draft: CaptureDraft): Promise<'pushed' | 'queued'> {
  const token = state.token;
  const user = state.user;
  const masterKey = state.masterKey;
  if (token !== null && user !== null && masterKey !== null) {
    try {
      const mutation = await encryptDraftForVault(draft, masterKey, user.userId);
      await state.api.pushSync(token, [mutation]);
      return 'pushed';
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await handleSessionExpired();
    }
  }
  await queueStore.add(draft);
  await refreshQueue();
  return 'queued';
}

async function finishCapture(draft: CaptureDraft, successLabel: string): Promise<void> {
  try {
    const outcome = await deliverDraft(draft);
    showStatus(
      outcome === 'pushed'
        ? `${successLabel} encrypted and pushed to WorkDesk.`
        : `${successLabel} saved to the local pending queue.`,
      outcome === 'pushed' ? 'success' : 'info',
    );
  } catch (error) {
    showStatus(describeError(error), 'error');
  }
}

async function handleSaveCurrentTab(): Promise<void> {
  const url = state.activeTab.url;
  if (!isSafeHttpUrl(url)) {
    showStatus('Only http:// and https:// pages can be saved as links.', 'error');
    return;
  }
  try {
    const draft = createLinkDraft({
      url,
      title: state.activeTab.title,
      description: inputValue('link-notes'),
      tags: parseTagsInput(inputValue('link-tags')),
      favorite: false,
    });
    byId<HTMLInputElement>('link-notes').value = '';
    byId<HTMLInputElement>('link-tags').value = '';
    await finishCapture(draft, 'Link');
  } catch (error) {
    showStatus(describeError(error), 'error');
  }
}

async function handleCaptureNote(): Promise<void> {
  const title = inputValue('note-title').trim();
  const markdown = byId<HTMLTextAreaElement>('note-text').value;
  if (title.length === 0 && markdown.trim().length === 0) {
    showStatus('Add a note title or some text first.', 'error');
    return;
  }
  const draft = createNoteDraft({
    title,
    markdown,
    tags: parseTagsInput(inputValue('note-tags')),
    pinned: false,
  });
  byId<HTMLInputElement>('note-title').value = '';
  byId<HTMLTextAreaElement>('note-text').value = '';
  byId<HTMLInputElement>('note-tags').value = '';
  await finishCapture(draft, 'Note');
}

async function handleCaptureTask(): Promise<void> {
  const title = inputValue('task-title').trim();
  if (title.length === 0) {
    showStatus('Enter a task title.', 'error');
    return;
  }
  const priorityValue = inputValue('task-priority');
  const priority: TaskPriority =
    priorityValue === 'low' || priorityValue === 'high' ? priorityValue : 'medium';
  const dueValue = inputValue('task-due-date');
  try {
    const draft = createTaskDraft({
      title,
      notes: byId<HTMLTextAreaElement>('task-notes').value,
      priority,
      dueDate: dueValue.length === 0 ? null : dueValue,
    });
    byId<HTMLInputElement>('task-title').value = '';
    byId<HTMLTextAreaElement>('task-notes').value = '';
    byId<HTMLInputElement>('task-due-date').value = '';
    await finishCapture(draft, 'Task');
  } catch (error) {
    showStatus(describeError(error), 'error');
  }
}

async function handleFlushQueue(): Promise<void> {
  if (!canPush()) {
    showStatus('Sign in and unlock the vault before flushing queued captures.', 'error');
    return;
  }
  setBusy('flush-button', true);
  try {
    const result = await flushQueue(queueStore, async (draft) => {
      const token = state.token;
      const user = state.user;
      const masterKey = state.masterKey;
      if (token === null || user === null || masterKey === null) {
        throw new Error('Sign in and unlock the vault first.');
      }
      const mutation = await encryptDraftForVault(draft, masterKey, user.userId);
      await state.api.pushSync(token, [mutation]);
    });
    await refreshQueue();
    showStatus(
      result.remaining.length === 0
        ? `Flushed ${result.flushed} capture(s).`
        : `Flushed ${result.flushed} capture(s); ${result.remaining.length} remaining.`,
      result.remaining.length === 0 ? 'success' : 'error',
    );
  } catch (error) {
    showStatus(describeError(error), 'error');
  } finally {
    setBusy('flush-button', false);
  }
}

function bindEvents(): void {
  byId<HTMLFormElement>('settings-form').addEventListener('submit', (event) => {
    event.preventDefault();
    void handleSaveSettings();
  });
  byId<HTMLFormElement>('sign-in-form').addEventListener('submit', (event) => {
    event.preventDefault();
    void handleSignIn();
  });
  byId<HTMLButtonElement>('sign-out-button').addEventListener('click', () => {
    void handleSignOut();
  });
  byId<HTMLFormElement>('vault-unlock-form').addEventListener('submit', (event) => {
    event.preventDefault();
    void handleUnlockVault();
  });
  byId<HTMLButtonElement>('lock-button').addEventListener('click', () => {
    lockVault();
    render();
    void refreshQueue();
    showStatus('Vault locked.', 'info');
  });
  byId<HTMLButtonElement>('save-tab-button').addEventListener('click', () => {
    void handleSaveCurrentTab();
  });
  byId<HTMLButtonElement>('capture-note-button').addEventListener('click', () => {
    void handleCaptureNote();
  });
  byId<HTMLButtonElement>('capture-task-button').addEventListener('click', () => {
    void handleCaptureTask();
  });
  byId<HTMLButtonElement>('flush-button').addEventListener('click', () => {
    void handleFlushQueue();
  });
}

async function init(): Promise<void> {
  state.apiBaseUrl = (await loadSettings()).apiBaseUrl;
  state.api = new WorkDeskApiClient({ baseUrl: state.apiBaseUrl });
  await loadActiveTab();
  await restoreSession();
  bindEvents();
  tools.bind();
  activity.bind();
  window.addEventListener(
    'pagehide',
    () => {
      popupClosed = true;
      lockVault();
      byId<HTMLInputElement>('sign-in-password').value = '';
    },
    { once: true },
  );
  render();
  await refreshQueue();
}

void init();
