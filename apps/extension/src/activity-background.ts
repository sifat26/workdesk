import {
  ACTIVITY_STORAGE_KEY,
  activityDomain,
  advanceActivity,
  createActivityState,
  isActivityCategory,
  normalizeActivityDomain,
  pruneActivity,
  readActivityState,
  type ActivityState,
} from './activity-tracker.js';

export const ACTIVITY_ALARM = 'workdesk-activity-flush';
const PERMISSIONS: chrome.runtime.ManifestPermission[] = ['tabs', 'idle', 'alarms'];
const BROWSER_SESSION_KEY = 'workdesk_activity_browser_session';

/** Invoke synchronously at background module scope so all waking events register immediately. */
export function installActivityTracking(): void {
  let queue: Promise<unknown> = Promise.resolve();
  let rehydrated = false;
  let browserStartup = false;
  let idleListenerInstalled = false;
  let alarmListenerInstalled = false;
  const emptyState = createActivityState();
  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  };
  const permissions = async (): Promise<boolean> =>
    chrome.permissions.contains({ permissions: PERMISSIONS }).catch(() => false);

  async function observe(state: ActivityState): Promise<string | null> {
    if (!state.enabled || state.paused || chrome.extension?.inIncognitoContext === true)
      return null;
    if (!(await permissions())) return null;
    const idle = await chrome.idle.queryState(60);
    if (idle !== 'active') return null;
    const window = await chrome.windows.getLastFocused();
    if (
      window.focused !== true ||
      window.incognito !== false ||
      window.state === 'minimized' ||
      window.id === undefined
    ) {
      return null;
    }
    if (!(await permissions())) return null;
    const tabs = await chrome.tabs.query({ active: true, windowId: window.id });
    const tab = tabs.length === 1 ? tabs[0] : undefined;
    if (tab?.active !== true || tab.incognito !== false || tab.windowId !== window.id) return null;
    return activityDomain(tab.url);
  }

  async function save(state: ActivityState): Promise<ActivityState> {
    await chrome.storage.local.set({ [ACTIVITY_STORAGE_KEY]: state });
    return state;
  }

  function installOptionalListeners(): void {
    if (!idleListenerInstalled && chrome.idle?.onStateChanged !== undefined) {
      chrome.idle.onStateChanged.addListener((idle) => dispatch(false, idle !== 'active'));
      idleListenerInstalled = true;
    }
    if (!alarmListenerInstalled && chrome.alarms?.onAlarm !== undefined) {
      chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === ACTIVITY_ALARM) dispatch();
      });
      alarmListenerInstalled = true;
    }
  }

  async function reconcile(startup = false, stop = false): Promise<ActivityState> {
    const stored = await chrome.storage.local.get(ACTIVITY_STORAGE_KEY);
    const raw: unknown = stored[ACTIVITY_STORAGE_KEY];
    let state = raw === undefined ? emptyState : readActivityState(raw);
    if (!state.enabled) {
      await chrome.alarms?.clear(ACTIVITY_ALARM);
      return raw === undefined ? state : save({ ...state, active: null });
    }
    if (!(await permissions())) {
      await chrome.alarms?.clear(ACTIVITY_ALARM);
      return save({ ...state, enabled: false, active: null });
    }
    installOptionalListeners();
    const first = !rehydrated;
    if (first) {
      // session storage survives worker suspension but is cleared by a browser restart.
      const session = await chrome.storage.session.get(BROWSER_SESSION_KEY);
      browserStartup ||= session[BROWSER_SESSION_KEY] !== true;
      await chrome.storage.session.set({ [BROWSER_SESSION_KEY]: true });
      rehydrated = true;
    }
    chrome.idle.setDetectionInterval(60);
    await chrome.alarms.create(ACTIVITY_ALARM, { periodInMinutes: 1 });
    const domain = stop ? null : await observe(state).catch(() => null);
    // A browser startup never accounts offline time. Worker revival only resumes a matching,
    // currently observable domain; otherwise the unobserved interval is discarded.
    if (startup || browserStartup || (first && state.active?.domain !== domain))
      state = { ...state, active: null };
    browserStartup = false;
    return save(advanceActivity(state, domain, Date.now()));
  }

  async function message(raw: Record<string, unknown>): Promise<{ state: ActivityState }> {
    const action = raw['action'];
    if (action === 'get') return { state: await reconcile() };
    // Reconcile before changing settings so time never crosses a pause/disable boundary.
    let state = await reconcile();
    const now = Date.now();
    switch (action) {
      case 'enable':
        if (!(await permissions()))
          throw new Error('Activity requires tabs, idle and alarms permissions.');
        state = { ...state, enabled: true, paused: false, active: null };
        break;
      case 'disable':
        state = { ...state, enabled: false, active: null };
        break;
      case 'pause':
        state = { ...state, paused: true, active: null };
        break;
      case 'resume':
        state = { ...state, paused: false, active: null };
        break;
      case 'clear':
        state = { ...state, days: [], active: null };
        break;
      case 'retention':
        if (raw['value'] !== 7 && raw['value'] !== 30 && raw['value'] !== 90) {
          throw new Error('Retention must be 7, 30 or 90 days.');
        }
        state = pruneActivity({ ...state, retentionDays: raw['value'] }, now);
        break;
      case 'exclude': {
        const domain = normalizeActivityDomain(raw['domain']);
        if (domain === null || typeof raw['value'] !== 'boolean')
          throw new Error('Invalid domain exclusion.');
        const domains = state.excludedDomains.filter((host) => host !== domain);
        if (raw['value']) domains.push(domain);
        state = {
          ...state,
          excludedDomains: domains,
          active: null,
          days: raw['value']
            ? state.days.map((day) => ({
                ...day,
                domains: day.domains.filter(
                  (row) => row.domain !== domain && !row.domain.endsWith(`.${domain}`),
                ),
              }))
            : state.days,
        };
        break;
      }
      case 'category': {
        const domain = normalizeActivityDomain(raw['domain']);
        if (domain === null || (raw['value'] !== null && !isActivityCategory(raw['value']))) {
          throw new Error('Invalid domain category.');
        }
        const categoryOverrides = { ...state.categoryOverrides };
        if (raw['value'] === null) Reflect.deleteProperty(categoryOverrides, domain);
        else categoryOverrides[domain] = raw['value'];
        state = { ...state, categoryOverrides };
        break;
      }
      default:
        throw new Error('Unknown activity action.');
    }
    await save(state);
    return { state: await reconcile() };
  }

  const dispatch = (startup = false, stop = false): void => {
    void enqueue(() => reconcile(startup, stop)).catch(() => undefined);
  };
  chrome.runtime.onMessage.addListener((raw: unknown, sender, respond) => {
    if (typeof raw !== 'object' || raw === null || !('type' in raw) || raw.type !== 'activity')
      return;
    if (sender.id !== chrome.runtime.id) {
      respond({ error: 'Activity messages must come from this extension.' });
      return;
    }
    void enqueue(() => message(raw as Record<string, unknown>)).then(respond, (error: unknown) => {
      const known =
        error instanceof Error &&
        /^(Activity requires|Retention must|Invalid domain|Unknown activity)/u.test(error.message);
      respond({
        error: known ? error.message : 'Activity storage or browser state is unavailable.',
      });
    });
    return true;
  });
  chrome.runtime.onStartup.addListener(() => {
    browserStartup = true;
    dispatch(true);
  });
  chrome.runtime.onInstalled.addListener(() => dispatch(true));
  chrome.tabs.onActivated.addListener(() => dispatch());
  chrome.tabs.onUpdated.addListener((_id, changes) => {
    if (changes.url !== undefined || changes.status === 'complete') dispatch();
  });
  chrome.tabs.onRemoved.addListener(() => dispatch());
  chrome.windows.onFocusChanged.addListener((id) =>
    dispatch(false, id === chrome.windows.WINDOW_ID_NONE),
  );
  installOptionalListeners();
  chrome.permissions.onRemoved.addListener(() => dispatch());
  dispatch();
}
