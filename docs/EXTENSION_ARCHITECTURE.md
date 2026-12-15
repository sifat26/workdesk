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
- Persist ciphertext queues and minimal nonsensitive restart state in approved chrome.storage/IndexedDB use; never unwrapped keys, passwords, plaintext vault/index data or an unlocked flag. A restarted key-owning context starts locked.
- Make event handlers restart-safe and idempotent.
- Avoid permanent polling and unnecessary timers.
- Batch network operations.
- Do not use remotely hosted executable code.

## M2 security design boundary (proposed, no extension implemented)

[ADR-019](DECISIONS.md) permits [M2 planning](M2_IMPLEMENTATION_PLAN.md), not this product extension's implementation. Accepted M2.1a establishes Node feasibility only. ADR-021/022 preserve preparation/[the original failed execution](../reports/milestones/2026-12-07-m2-1b-browser-execution.md) under [the unchanged proposal](../reports/milestones/2026-12-07-m2-1b-browser-preparation.md). ADR-023/[the repair report](../reports/milestones/2026-12-07-m2-1b-containment-repair.md) preserve containment **5/30**, native deadline tests **12/114 + 2/26**, recovery and exact six-package installation evidence. ADR-024/[the continuation report](../reports/milestones/2026-12-07-m2-1b-fixture-continuation.md) record approved typing corrections, **four fresh strict checks / four emissions / ten native esbuild 0.28.2 bundles PASS**, unfinished browser orchestration and lost helper-source contents. That earlier native-query failure is historical; later recovery eligibility passed, then replacement helper source loss recurred and triggered the explicit stop. The exact continuation root remains retained, with no new current cleanup proof or deletion. Earlier recovered roots and original failed closure remain historical. Signed Chrome **158.0.8127.108 x64** remains a metadata target; no browser launch, unpacked loading or cryptography. Browser/MV3 compatibility, adoption and the product extension remain unverified/unimplemented.

The default MV3 CSP disallows WASM; the self-only fixture policy adds `'wasm-unsafe-eval'`, with local static assets and no extension API/host permissions. No general unsafe-eval, remote loader, dependency patch or sandbox bypass. Static worker modules are supported; dynamic imports are not. Branded Chrome137+ does not support the old `--load-extension` route; use manual Load unpacked in the owned profile. Separate strict DOM/WebWorker configs, real tsc emission, native bundles and static manifest/CSP/metafile checks now have recorded passes. They do not establish executed browser asset/module/WASM provenance or adoption; packaging explicitly records readyForBrowserExecution/cryptoExecuted false.

The fixture uses standard ServiceWorkerGlobal/MessageChannel messages to avoid a Chrome API typings dependency. Strict WebWorker compilation passes; discovery/wake of its actual **manifest-created** worker and sender/path behavior remain browser gates. Website registration or a mocked worker cannot substitute. This is a disposable testing choice, not the product messaging protocol. Actual page/dedicated/MV3 counts remain **0/28 normal / 0/3 genuine failure each**, total **0/84 normal / 0/9 genuine failure**. Debugger keepalive, explicit stop, observed natural idle/new locked generation/canary loss and dedicated reset remain NOT RUN. Finite owned Windows processes/profile/helper, verified closure and exact cleanup are mandatory; personal Chrome/shared resources remain untouched.

An explicitly approved public-file bridge adds independent native deadline arming/acknowledgment/completion without changing CSP, packages or extension permissions. Only tiny-child prerequisite tests pass; actual directory-picker grants/support in extension pages and transient `.crswap` behavior remain untested. Corrected picker narrowing/receiver/unknown validation and nonnullable callback capture pass strict checking without declaration patches, added types or compiler relaxation. Remaining faults lack initial-prearm consumption; expected no-WASM registration failure conflicts with requiring an active worker. Complete reproducible preparation and the real browser supervisor remain unfinished. Later recovery eligibility passed historically, but replacement source loss recurred; [ADR-025](DECISIONS.md) and [the reconciliation report](../reports/milestones/2026-12-07-m2-1b-recovery-reconciliation.md) record the explicit stop before runtime or removal. No control activity may keep MV3 alive during natural idle.

Proposed keys live only in a privileged volatile owner. Worker suspension, owner closure or browser restart loses unlock state; encrypted queues survive and can request a later explicit unlock. Do not maintain hidden keepalives or use chrome.storage.session to preserve keys. Storage.local/sync may expose entries to content scripts by default: restrict supported storage access to trusted contexts and keep key/plaintext material out of every storage area. Session storage surviving suspension does not make it an approved key store. Auto-lock/concurrent-context policy is unresolved.

Content scripts share an untrusted DOM with the website despite isolated JavaScript worlds. Never send them raw keys, an entire vault or arbitrary decrypt capability. Future messages must validate sender/tab/origin/document/action and current user intent, and release only deliberately selected autofill fields. Once released, a page can read those fields. Keep vault records and crypto code out of web-accessible resources without separate review. Imported/model/page text cannot authorize access or AI disclosure; vault keys/content never go to AI. See [classification and residual risks](SECURITY.md), including malicious extension updates and unlocked client compromise.

## Activity tracking
- Explicit opt-in; off by default.
- Track only necessary events.
- Exclude incognito and idle/background time.
- Do not imply that active time equals productivity.
- Give pause, clear, export, and retention controls.
