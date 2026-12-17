# WorkDesk Chrome Extension (MV3)

Lightweight Manifest V3 quick-capture extension in `apps/extension/`, bundled with `esbuild`. Reuses `@workdesk/crypto` and `@workdesk/api-client`.

## Build & load

```powershell
pnpm --filter @workdesk/extension build   # writes loadable extension to apps/extension/dist/
```

Load `apps/extension/dist/` as an unpacked extension in `chrome://extensions` (Developer mode). `dist/` is gitignored.

## Architecture

- `manifest.json`: MV3, minimal permissions `activeTab`, `contextMenus`, `storage`; loopback host permissions for `http://127.0.0.1/*` and `http://localhost/*`. Background is an ES module service worker.
- `src/background.ts`: registers right-click context menus (`link`, `selection`, `page`), queues captures in `chrome.storage.local`, updates the action badge from storage (restart-safe; no long-lived global state).
- `src/popup.ts` / `popup.html`: configurable API Base URL (default `http://127.0.0.1:3001`), sign-in (`@workdesk/api-client`; access token in `chrome.storage.session` only), vault unlock with passphrase via `@workdesk/crypto`, Save current tab, Capture note/task, pending queue list, Flush queue.
- Encrypted captures (`vault-record` envelope with the user's vault master key) are pushed with `POST /api/v1/sync/push`. When signed out/locked/offline, captures stay in the local pending queue and are encrypted only during flush; plaintext is never sent to the API.
- `src/core/`: URL validation, payload builders, pending queue with dedup/flush, vault key unlock/encryption, Chrome storage adapters.

## Limitations

- Custom API hosts beyond localhost require adding matching `host_permissions` to `manifest.json`.
- Vault bootstrap creation is done in the web app; the popup unlocks an existing bootstrap.
- Master key exists only in popup memory and is lost when the popup closes.
