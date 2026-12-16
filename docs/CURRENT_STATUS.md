# WorkDesk — Current Status

**Last updated:** 2026-12-17

## Summary

- **M0 Foundation:** complete locally.
- **M1 Backend/database:** M1.1–M1.4a complete locally (`apps/api`, `pg` pool, `node-pg-migrate`, `identity.users`/`identity.devices`, local development-only OpenAPI). M1.4b hosted acceptance is blocked only by a GitHub account-level Actions restriction; no code defect is known.
- **M2 Encryption foundation:** M2.1a Node crypto feasibility complete (31/31 tests with `libsodium-wrappers-sumo` 0.8.4 + `libsodium-sumo` 0.8.4). M2.1b custom PowerShell/C# browser harness abandoned via ADR-036. Next step is M2.2 `packages/crypto` implementation.
- **M3 Web/extension foundation:** bounded PUBLIC Next.js shell in `apps/web` complete (11/11 tests, lint/typecheck/build pass, synthetic PUBLIC fixtures only). Chrome MV3 extension, authentication, and API client remain pending.

## Cleanup performed (2026-12-17)

- Deleted `reports/milestones/evidence/` — the v1–v64 M2.1b harness loop artifacts. History is preserved in Git.
- Recorded ADR-036 abandoning the custom harness and byte-budget receipt workflow.
- Reset this file and `reports/latest-session.md` to concise current-state summaries.

## Verified local baseline

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `pnpm exec turbo run test --force` were run as part of this cleanup; results are recorded in `reports/latest-session.md`.

## Implementation state

- [x] M0 Foundation (local tooling tasks M0.1–M0.6; VPS inspection and hosted workflow execution unverified)
- [ ] M1 Backend/database
  - [x] M1.1 Local API/environment/liveness/shared contract
  - [x] M1.2 Database lifecycle/disposable PostgreSQL/readiness and `node-pg-migrate` SQL tooling
  - [x] M1.3 Identity/device metadata SQL (`identity.users`, `identity.devices`)
  - [x] M1.4a Local development-only opt-in OpenAPI
  - [ ] M1.4b Hosted Linux acceptance (blocked by GitHub account-level Actions restriction)
- [ ] M2 Encryption foundation
  - [x] M2.1a Node/strict-ESM compatible-vector feasibility evaluation (31/31)
  - [ ] M2.1b Real browser/MV3 feasibility — abandoned (ADR-036)
  - [ ] M2.2–M2.5 `packages/crypto` implementation, lifecycle, recovery and protocol review; not started
- [ ] M3 Web/extension foundation
  - [x] Bounded PUBLIC Next.js shell (`apps/web`, synthetic fixtures only)
  - [ ] Chrome MV3 extension, shared API client, login/session acceptance
- [ ] M4 Vault/sync
- [ ] M5 Knowledge/links
- [ ] M6 Productivity/activity
- [ ] M7 Capture/autofill/AI/tools
- [ ] M8 Production hardening

## Constraints in force

- No custom OS process-tree harnesses, byte-budget receipts, or SHA-256 preservation inventories for future M2 work.
- Future browser testing, when required, uses standard Playwright/Chromium.
- Security rules in `AGENTS.md` and `docs/SECURITY.md` remain in force; no custom cryptography.
