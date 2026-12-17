# WorkDesk Web — Angular 22 Workspace Shell

Standalone, signal-based, zoneless Angular 22 application styled with Tailwind CSS v4 and wired to `@workdesk/crypto`.

## Commands

```powershell
pnpm --filter @workdesk/web start   # ng serve on 127.0.0.1
pnpm --filter @workdesk/web build   # production bundle in dist/
pnpm --filter @workdesk/web test    # Vitest via ng test --watch=false
```

## Features

- Persistent collapsible sidebar and topbar with routes for Overview (`/`), Vault (`/vault`), Knowledge Hub (`/knowledge`), Links (`/links`), Tasks (`/tasks`), Dev Toolbox (`/toolbox`), Settings (`/settings`), plus a Not Found route.
- Global command palette (`Ctrl+K` / `Cmd+K`) with filtering and keyboard navigation (`Escape`, arrow keys, `Enter`).
- Dark/light theme with design tokens in `src/styles.css`, defaulting to dark and persisted in `localStorage`.
- `VaultCryptoService` wraps `@workdesk/crypto` (`generateSalt`, `deriveWrappingKey`, `generateKey`, `encryptEnvelope`, `decryptEnvelope`, `zeroBytes`). `/vault` provides a local sandbox/unlock gate that derives an Argon2id13 wrapping key, encrypts a sample note into a real `EncryptedEnvelope`, shows the ciphertext JSON, and locks/unlocks locally.
- Icons use the official `@lucide/angular` package (`lucide-angular` 1.0.0 only declares peer support through Angular 21). Accessible primitives use `@angular/cdk` + Tailwind v4; no `@spartan-ng/brain` dependency is installed.

## Boundaries

No backend API calls, authentication, cloud sync or private persistence exist in this shell. Module pages other than the local vault sandbox are placeholders for Phases 4–5.
