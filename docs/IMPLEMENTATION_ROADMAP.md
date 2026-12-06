# WorkDesk — Implementation Roadmap

Estimates are rough planning ranges, not commitments. Re-estimate after repository and VPS inspection.

## M0 — Foundation (3–5 working days)
- [x] Confirm product scope and initial release boundaries; the user approved tooling-only M0 scope on 2026-12-06.
- [ ] Inspect VPS specs and development environment. Workstation inspected; VPS specifications remain unverified.
- [x] Create monorepo with pnpm/Turborepo. Frozen clean install and workspace discovery verified locally on 2026-12-06.
- [x] Add lint, format, typecheck, test conventions. Configuration checks passed locally on 2026-12-06; these are not application tests/builds.
- [x] Add documentation and CI baseline. Workflow syntax and CI-equivalent commands verified locally; hosted execution remains unverified.
- Acceptance: frozen clean install, workspace discovery, and CI-equivalent local checks passed. GitHub-hosted execution and VPS specifications remain separately reported as unverified.

## M1 — Backend and database foundation (5–8 days)
- [x] Bounded local Nest/Express API foundation (M1.1); broader modules/worker remain future work.
- [x] PostgreSQL pg lifecycle/readiness plus approved reviewed-SQL tooling (revised M1.2, exact node-pg-migrate 9.0.1).
- [x] Exact P4 identity/device metadata schema and reviewed product SQL (M1.3); real catalog/constraint/reapplication acceptance verified.
- [x] Exact local liveness/readiness contracts and runtime environment validation/sanitized failures.
- [ ] OpenAPI and Linux database CI / overall M1 closure (M1.4).
  - [x] M1.4a: explicitly approved development-only opt-in local UI/JSON, dependency compatibility and local regression validation.
  - [ ] M1.4b acceptance: approved portable harness/CI configuration implemented and Windows regressions pass; actual Linux/hosted execution NOT RUN.
- Drizzle/Kit are deferred to separately approved future integration under [ADR-014](DECISIONS.md), not an M1 prerequisite.
- Current Windows evidence: [M1.4b](../reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md) passes **4 configuration**, **44 API registered / 41 pass / 3 Linux-only skips**, and all **28 PostgreSQL** tests. All 32 accepted API cases and 28 database assertions remain. Four cleanup modes across five projects leave zero owned resources. Frozen scripts-disabled install, format, lint, strict typecheck, build and workflow structure/wiring pass. P5 now approves repository implementation/Windows validation of M1.4b; publication/hosted execution requires the separate handoff approval. Real Linux process/socket/image-store behavior and hosted CI are NOT RUN; overall M1 remains incomplete. Historical [M1.4a evidence/proposal](../reports/milestones/2026-12-06-m1-4a-local-openapi.md) is preserved.

## M2 — Encryption foundation (7–12 days; security review required)
- [ ] Threat model and data classification.
- [ ] Select audited cryptographic libraries.
- [ ] Key derivation, envelope encryption, key versioning.
- [ ] Client-side encrypt/decrypt test vectors.
- [ ] Device enrollment and recovery design.
- Acceptance: tested encryption round trips, tamper detection, no plaintext private payloads in server storage. Independent review before production.

## M3 — Web and extension foundation (5–8 days)
- [ ] Next.js app shell.
- [ ] Chrome MV3 extension shell.
- [ ] Shared types/schemas/API client.
- [ ] Login/session integration.
- Acceptance: web and extension can authenticate and communicate with API.

## M4 — Vault and sync (7–12 days)
- [ ] Vault item CRUD with ciphertext.
- [ ] Local cache and pending sync queue.
- [ ] Device sync cursors and idempotency.
- [ ] Conflict preservation and tombstones.
- [ ] Encrypted backup/restore.
- Acceptance: offline edits sync; conflicts are preserved; device revoke works.

## M5 — Knowledge Hub and Links (7–10 days)
- [ ] Document capture/editor/preview.
- [ ] Local search index.
- [ ] Bookmarks, collections, tags.
- [ ] Version history.
- Acceptance: documents and links can be saved, searched locally, and synced encrypted.

## M6 — Productivity and Activity (7–12 days)
- [ ] Projects/tasks/reminders.
- [ ] Optional activity tracking.
- [ ] Local aggregation and privacy controls.
- Acceptance: tracking off by default; active time logic and pause/clear/retention tested.

## M7 — Capture, Autofill, AI, Developer Tools (8–14 days)
- [ ] Screenshot/capture workflows.
- [ ] Autofill profiles and mapping.
- [ ] Optional AI provider integration.
- [ ] Local developer utilities.
- Acceptance: permission boundaries and data-flow controls verified.

## M8 — Production hardening (10–20+ days)
- [ ] Threat-model review and independent security audit.
- [ ] Dependency/security scanning.
- [ ] Rate limits, CSP, CSRF, authorization tests.
- [ ] Backup restore drill and monitoring.
- [ ] Deployment, rollback, incident response.
- Acceptance: documented operational and security readiness.

## Defer
Public sharing, real-time collaboration, desktop-wide recording, Flutter, teams, microservices, Kubernetes, Elasticsearch, advanced OCR/semantic search.
