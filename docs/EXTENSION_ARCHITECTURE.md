# WorkDesk — Chrome Extension Architecture

## Manifest V3 structure

```text
apps/extension/
  src/
    popup/
    background/
    content/
    options/
    services/
    storage/
    permissions/
    components/
  public/
    manifest.json
```

## Responsibilities
- Popup: quick actions and compact status.
- Background service worker: event routing, alarms only where needed, message handling, sync scheduling.
- Content scripts: only on demand for autofill/capture/context actions.
- Options/settings: permissions, privacy, account, sync.
- Shared API client and schemas from workspace packages.

## Permission policy
Start with the minimum needed, such as storage and activeTab where appropriate. Add optional permissions only when users enable features:
- `tabs`
- `webNavigation`
- `idle`
- `scripting`
- `notifications`
- host permissions

Exact permissions must be verified against the Chrome APIs used and Chrome Web Store policy. Do not request broad access by default without a documented need.

## MV3 reliability
- Service workers can be suspended and restarted.
- Never rely on in-memory globals for durable state.
- Persist queues and state in chrome.storage or IndexedDB.
- Make event handlers restart-safe and idempotent.
- Avoid permanent polling and unnecessary timers.
- Batch network operations.
- Do not use remotely hosted executable code.

## Activity tracking
- Explicit opt-in; off by default.
- Track only necessary events.
- Exclude incognito and idle/background time.
- Do not imply that active time equals productivity.
- Give pause, clear, export, and retention controls.
