# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack pivot (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app in `apps/web/`, single Azure Student Pack VPS deployment planned for Phase 6. Master plan: [PLAN_DOTNET_ANGULAR_VPS.md](PLAN_DOTNET_ANGULAR_VPS.md).
- **Phase 1 (.NET backend foundation):** complete. `apps/api/WorkDesk.sln` has `Core`, `Data`, `Services`, `Api`, `UnitTests`, `IntegrationTests`.
- **Phase 2 (client crypto core):** complete. `packages/crypto` (`@workdesk/crypto`) implements libsodium Argon2id13 KDF and XChaCha20-Poly1305-IETF envelopes with 27 passing tests.
- **Phase 3 (Angular 22 shell):** complete. Next.js shell replaced by Angular 22 standalone/signals/zoneless app with Tailwind CSS v4, Lucide icons, shell routing, command palette, theme toggle, and a real `@workdesk/crypto` vault sandbox.
- **Phase 4 (auth/vault API + sync):** not started.

## Phase 3 — `apps/web` (`@workdesk/web`)

- Angular **22.3.3** standalone components, signals, zoneless providers, strict TypeScript, `@if`/`@for` control flow, Vitest 5 (`ng test`).
- Tailwind CSS v4 via `@tailwindcss/postcss` with dark/light CSS tokens (default dark, persisted `workdesk.theme` in `localStorage`).
- Persistent collapsible sidebar + topbar; routes: `/`, `/vault`, `/knowledge`, `/links`, `/tasks`, `/toolbox`, `/settings`, `**` Not Found.
- Global command palette (`Ctrl+K`/`Cmd+K`, Escape, arrow keys, Enter) with `@angular/cdk` focus trap.
- `VaultCryptoService` wraps `@workdesk/crypto`; `/vault` creates a temporary passphrase, derives an Argon2id `KDF_INTERACTIVE` wrapping key, encrypts a sample note into a real `EncryptedEnvelope`, shows raw ciphertext JSON, and supports lock/unlock/re-encrypt.
- Icons: `@lucide/angular` 1.93.0 (official Angular 17+ package; `lucide-angular` 1.0.0 peers stop at Angular 21). Accessible primitives: `@angular/cdk` + Tailwind v4; no `@spartan-ng/brain` added.
- Tests: 13 web tests pass (shell navigation, collapse, theme, command palette, `VaultCryptoService` round-trip/wrong key/wrong context).

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm exec turbo run test --force` — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (36 unit + 5 integration).

## Known limitations / follow-ups

- No browser/Playwright E2E or real backend integration yet; module pages other than Vault are placeholders.
- `dotnet` is installed at `C:\Program Files\dotnet` but not on this machine's default `PATH`.
- Hosted CI has not been updated for the .NET toolchain, Angular build, or new crypto package.
- pnpm workspace has narrow peer rules for Angular build's transitive `@emnapi` packages (not app runtime dependencies).

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [x] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [ ] Phase 4 — Auth, Device Enrollment & Encrypted Vault + Sync
- [ ] Phase 5 — Knowledge Hub, Links, Tasks, Dev Toolbox & Chrome MV3 Extension
- [ ] Phase 6 — Single-VPS Production Hardening & Deployment
