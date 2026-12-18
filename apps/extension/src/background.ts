import { chromeLocalArea, updateActionBadge } from './core/chrome-storage.js';
import { createLinkDraft, createNoteDraft, type CaptureDraft } from './core/payloads.js';
import { PENDING_QUEUE_KEY, PendingQueueStore } from './core/queue.js';
import { isSafeHttpUrl } from './core/validation.js';
import { MAX_TRANSLATE_TEXT_LENGTH, TRANSLATE_SELECTION_KEY } from './tabs-and-translate.js';
import { installActivityTracking } from './activity-background.js';

installActivityTracking();

const MENU_SAVE_LINK = 'workdesk-save-link';
const MENU_SAVE_SELECTION = 'workdesk-save-selection';
const MENU_SAVE_PAGE = 'workdesk-save-page';
const MENU_TRANSLATE_SELECTION = 'workdesk-translate-selection';

function queueStore(): PendingQueueStore {
  return new PendingQueueStore(chromeLocalArea());
}

async function syncBadge(): Promise<void> {
  const queue = await queueStore().list();
  await updateActionBadge(queue.length);
}

function registerContextMenus(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_SAVE_LINK,
      title: 'Save link to WorkDesk',
      contexts: ['link'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_SELECTION,
      title: 'Save selection as WorkDesk note',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_SAVE_PAGE,
      title: 'Save current page to WorkDesk',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: MENU_TRANSLATE_SELECTION,
      title: 'Translate selection in WorkDesk',
      contexts: ['selection'],
    });
  });
}

async function activeTabInfo(): Promise<{ readonly title: string; readonly url: string }> {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    return {
      title: typeof tab?.title === 'string' ? tab.title : '',
      url: typeof tab?.url === 'string' ? tab.url : '',
    };
  } catch {
    return { title: '', url: '' };
  }
}

async function handleContextMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab,
): Promise<void> {
  if (info.menuItemId === MENU_TRANSLATE_SELECTION) {
    const text = (info.selectionText ?? '').trim().slice(0, MAX_TRANSLATE_TEXT_LENGTH);
    if (text.length === 0) return;
    await chrome.storage.session.set({
      [TRANSLATE_SELECTION_KEY]: { text, capturedAt: Date.now() },
    });
    await syncBadge();
    return;
  }
  const now = new Date().toISOString();
  let draft: CaptureDraft | null = null;

  if (info.menuItemId === MENU_SAVE_LINK && typeof info.linkUrl === 'string') {
    if (!isSafeHttpUrl(info.linkUrl)) return;
    const title = tab?.title !== undefined && tab.title.length > 0 ? tab.title : '';
    draft = createLinkDraft(
      {
        url: info.linkUrl,
        title,
        description: '',
        tags: [],
        favorite: false,
      },
      { now, dedupKey: `link:${info.linkUrl}` },
    );
  } else if (info.menuItemId === MENU_SAVE_SELECTION) {
    const selection = (info.selectionText ?? '').trim();
    if (selection.length === 0) return;
    const pageTitle = (await activeTabInfo()).title;
    const title = pageTitle.length > 0 ? `Selection from ${pageTitle}` : 'Saved selection';
    const sourceUrl = typeof info.pageUrl === 'string' ? info.pageUrl : '';
    draft = createNoteDraft(
      {
        title,
        markdown: selection,
        tags: [],
        pinned: false,
      },
      {
        now,
        dedupKey: `selection:${sourceUrl}:${selection.slice(0, 120)}`,
      },
    );
  } else if (info.menuItemId === MENU_SAVE_PAGE && typeof info.pageUrl === 'string') {
    if (!isSafeHttpUrl(info.pageUrl)) return;
    const pageTitle = tab?.title !== undefined && tab.title.length > 0 ? tab.title : '';
    draft = createLinkDraft(
      {
        url: info.pageUrl,
        title: pageTitle,
        description: '',
        tags: [],
        favorite: false,
      },
      { now, dedupKey: `page:${info.pageUrl}` },
    );
  }

  if (draft === null) return;
  await queueStore().add(draft);
  await syncBadge();
}

chrome.runtime.onInstalled.addListener(() => {
  registerContextMenus();
  void syncBadge();
});

chrome.runtime.onStartup.addListener(() => {
  registerContextMenus();
  void syncBadge();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void handleContextMenuClick(info, tab);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (
    (areaName === 'local' && PENDING_QUEUE_KEY in changes) ||
    (areaName === 'session' && TRANSLATE_SELECTION_KEY in changes)
  ) {
    void syncBadge();
  }
});

void syncBadge();
