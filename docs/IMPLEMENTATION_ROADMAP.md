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
  - [ ] M1.4b acceptance: implementation/Windows accepted and private publication complete; actual Linux/hosted execution BLOCKED by account-level Actions restriction / NOT RUN.
- Drizzle/Kit are deferred to separately approved future integration under [ADR-014](DECISIONS.md), not an M1 prerequisite.
- Accepted historical Windows evidence: [M1.4b](../reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md) passes **4 configuration**, **44 API registered / 41 pass / 3 Linux-only skips**, and all **28 PostgreSQL** tests. All 32 accepted API cases and 28 database assertions remain. Four cleanup modes across five projects leave zero owned resources. Frozen scripts-disabled install, format, lint, strict typecheck, build and workflow structure/wiring pass. The subsequent authorized exact 97-file initial commit **5b462263326ad50f54c37ecc8fc1057a9510d309** was pushed once to [private sifat26/workdesk](https://github.com/sifat26/workdesk). [The publication report](../reports/milestones/2026-12-07-m1-4b-private-publication.md) records an authenticated account-disabled Actions banner, active workflow and zero runs. Quality/database/Linux/hosted cleanup remain **NOT RUN**; overall M1 is incomplete. The owner must resolve the restriction through Support, then inspect automatic CI for that SHA; if absent, separate approval is required for one manual dispatch. Later documentation edits are unstaged/unpushed; no second commit/push is authorized. Subsequent [ADR-019](DECISIONS.md) permits M2 planning only while this gate remains open. Historical [M1.4a evidence/proposal](../reports/milestones/2026-12-06-m1-4a-local-openapi.md) is preserved.

## M2 — Encryption foundation (7–12 days; security review required)
- **Planning/accepted M2.1a complete; M2.1b PARTIAL / BLOCKED:** [M2 plan](M2_IMPLEMENTATION_PLAN.md), [security model](SECURITY.md), [unchanged execution proposal](../reports/milestones/2026-12-07-m2-1b-browser-preparation.md), [original failure](../reports/milestones/2026-12-07-m2-1b-browser-execution.md), [repair evidence](../reports/milestones/2026-12-07-m2-1b-containment-repair.md) and [continuation evidence](../reports/milestones/2026-12-07-m2-1b-fixture-continuation.md). Approved typing corrections now have **four fresh strict checks / four emissions / ten native bundles PASS**. Later recovery eligibility passed historically, but replacement helper contents then became empty too, triggering the explicit recurrence stop; exact marked root retained, zero deletions. Browser/crypto NOT RUN. Historical containment **5/30**, native bridge **12/114 + 2/26**, recovery and exact fresh/frozen installation stay separate; original closure remains failed. Estimate provisional; ADR-024 neither adopts candidates nor closes M1.
- [ ] Threat model and data classification acceptance (written design prepared; review/integration evidence pending).
- [ ] Select cryptographic libraries with verified audit scope, documented gaps and independent review; no exact candidate adopted.
- [ ] Key derivation, envelope encryption, key versioning.
- [ ] Client-side encrypt/decrypt test vectors.
- [ ] Device enrollment and recovery design.
- Order: accepted M2.1a (**31/31**, exact cleanup); preparation; historical native/install/build passes; later integrity controls and recovery eligibility. [Recovery reconciliation](../reports/milestones/2026-12-07-m2-1b-recovery-reconciliation.md) confirms replacement source loss recurred, triggering the explicit stop. Diagnose that loss and establish a verified reproducible helper set before a scoped restart. Remaining fixture/supervisor and fault-MV3 orchestration, **0/84 normal / 0/9 failure** browser cases and lifecycle remain incomplete. Signed Chrome158.0.8127.108/manual owned profile/native esbuild0.28.2 remain the approved targets. Only sanitized/public evidence allowance changed to **48 MiB**; every other bound and approval gate remains. M2.2-M2.5 require separate approval; product boxes stay unchecked, integration M3/M4.
- Acceptance: compatible published vectors, round trips/tamper/malformed/nonce/lifecycle/recovery tests, strict compilation/emitted ESM, real browser/MV3 evidence including observed natural locked restart, finite resources/owned cleanup, documented limits and scoped independent review. Reports separate historical failures, recorded build passes and current source-loss/native cleanup blocker. Static assets/CSP do not establish runtime provenance; native bridge browser grants/transient files remain unverified. Historical cleanup used explicit no-follow proof for recorded owned pnpm junctions, differing from the original blanket reparse rejection; current cleanup has not passed. Future server-storage/authorization claims need client/API data-flow tests. Historical audit/GitHub403 gaps persist; no adoption or production claim.

## M3 — Web and extension foundation (5–8 days)
- [x] Bounded Next.js app shell using synthetic PUBLIC content only; implemented `/`, `/sample` and recovery. Fresh 11/11 web tests, web lint, strict typechecks and production build pass on 2026-12-10; browser/visual/keyboard/live HTTP acceptance NOT RUN. [Verified scope and limits](<../reports/milestones/2026-12-10-m3-app-shell.md#text=## Outcome>). [ADR-033](<DECISIONS.md#text=## ADR-033 - Limited M3 PUBLIC shell sequencing exception>) records the explicit sequencing exception while M1.4b/M2.1b/full M2 remain open; this checks only the shell task and does not complete full M3.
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
