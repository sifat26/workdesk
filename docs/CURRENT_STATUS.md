# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **Stack pivot (ADR-037):** ASP.NET Core **.NET 10 LTS** N-Tier API in `apps/api/`, Angular 22 web app planned for Phase 3, single Azure Student Pack VPS deployment planned for Phase 6. Master plan: [PLAN_DOTNET_ANGULAR_VPS.md](PLAN_DOTNET_ANGULAR_VPS.md).
- **Phase 1 (.NET backend foundation):** complete. `apps/api/WorkDesk.sln` contains `WorkDesk.Core`, `WorkDesk.Data`, `WorkDesk.Services`, `WorkDesk.Api`, `WorkDesk.UnitTests`, `WorkDesk.IntegrationTests`.
- **Phase 2 (client crypto core):** complete. `packages/crypto` (`@workdesk/crypto`) implements the libsodium-based E2EE primitives and has 27 passing unit tests.
- **Phase 3 (Angular 22):** not started; the bounded Next.js shell in `apps/web/` remains as-is until replaced.
- **Phases 4–6:** auth/vault/sync, knowledge/extension, and VPS hardening/deployment are pending.

## Phase 2 — `@workdesk/crypto`

- Dependencies: `libsodium-wrappers-sumo 0.8.4`, `libsodium-sumo 0.8.4` (no custom primitives).
- `src/sodium.ts`: lazy `getSodium()` singleton awaiting `sodium.ready`, CSPRNG readiness probe, and `zeroBytes()`.
- `src/types.ts` / `src/errors.ts`: strict contracts for `KdfParams`, `EnvelopePurpose`, `EnvelopeContext`, `EncryptedEnvelope`, fixed `CryptoError` codes, and safe KDF bounds.
- `src/kdf.ts`: `generateSalt()` (16 bytes), Argon2id13 (`crypto_pwhash`) `deriveWrappingKey()` with UTF-8 password validation (1–1024 bytes), atomic `KDF_INTERACTIVE` / `KDF_MODERATE` presets, and DoS bounds enforcement.
- `src/envelope.ts`: 32-byte `generateKey()`, fresh 24-byte nonce `encryptEnvelope()` / `decryptEnvelope()` using XChaCha20-Poly1305-IETF, base64url encoding, canonical length-prefixed AAD binding version/suite/purpose/context, tamper/auth failure mapping, and `wrapKey()` / `unwrapKey()`.
- Tests (`test/*.test.ts`, `node:test`): 27 passing covering round-trips for all purposes, wrap/unwrap, Argon2id determinism and bounds, tamper detection, replay/context binding, malformed input, nonce uniqueness, and `zeroBytes`.

## Verification baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm exec turbo run test --force` — PASS.
- `dotnet test apps/api/WorkDesk.sln` — PASS (36 unit + 5 integration).

## Known limitations / follow-ups

- No browser/Playwright tests yet; KDF presets have not been profiled on target devices.
- Vault key lifecycle, recovery, storage format and API integration belong to later phases.
- `dotnet` CLI is installed at `C:\Program Files\dotnet` but is not on this machine's default `PATH`.
- Hosted CI has not been updated for the .NET toolchain or the new crypto package.

## Roadmap state

- [x] Phase 1 — .NET 10 N-Tier backend foundation
- [x] Phase 2 — Client-Side Encryption Core (`packages/crypto`)
- [ ] Phase 3 — Angular 22 Web App Shell & UI System (`apps/web`)
- [ ] Phase 4 — Auth, Device Enrollment & Encrypted Vault + Sync
- [ ] Phase 5 — Knowledge Hub, Links, Tasks, Dev Toolbox & Chrome MV3 Extension
- [ ] Phase 6 — Single-VPS Production Hardening & Deployment
