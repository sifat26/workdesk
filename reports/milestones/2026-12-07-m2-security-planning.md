# M2 planning and security design - 2026-12-07

**Outcome:** **COMPLETE for the authorized planning/research/documentation task; encryption implementation NOT STARTED.** All M2 implementation checkboxes remain unchecked. [The M2 plan](../../docs/M2_IMPLEMENTATION_PLAN.md) is a proposal/approval handoff, not package adoption or proof of security. [ADR-019](../../docs/DECISIONS.md) records the explicit sequencing adjustment; M1.4b/overall M1 remain incomplete.

## Authority, inspected reality and preserved baseline

The user authorized local M2 planning and security design while GitHub's account restriction blocks M1 hosted acceptance; no installation, dependency/source/schema changes, generated keys/credentials, encryption execution, authentication selection, workflow/account action, staging/commit/push, deployment or M3. The environment may be shared; all scratch activity was limited to this session's exact paths, with no system-setting change or shared-process termination.

Read AGENTS and mandatory context: project overview/current status/decisions, PRD, architecture, security, schema/API specifications; also roadmap, extension guidance, latest handoff and the [complete publication/execution report](2026-12-07-m1-4b-private-publication.md). Inspected actual package/workspace/toolchain/compiler/CI files, API bootstrap/environment/OpenAPI/health/shared contract, migration/schema/harness tests and configuration tests. No repeated Drizzle/setup investigation. The API implements only health routes and approved metadata SQL; no crypto/auth/client exists. Requirements in the existing SECURITY document were reused and extended rather than duplicated into another threat-model file.

Starting Git: branch main, sole commit **5b462263326ad50f54c37ecc8fc1057a9510d309**, origin/main equal; upstream origin/main; fetch/push origin `https://github.com/sifat26/workdesk.git`; empty staging. Five inherited modified Markdown documents and the untracked publication report were preserved. A new independent restorable current-work snapshot captured **98 files / 793,165 bytes**, per-file raw hashes, paths and semantic Git index state, without relying on HEAD. Ignored environments/dependencies/build outputs and secret values were not inspected. The dated publication report is unchanged byte-for-byte.

CI resumption remains [private sifat26/workdesk](https://github.com/sifat26/workdesk), published M1 SHA **5b462263326ad50f54c37ecc8fc1057a9510d309**. No authenticated WorkDesk remote/account query or workflow observation was repeated in this planning task; public upstream sources were read for research. The earlier authenticated account-disabled banner/zero-run result remains the last verified evidence. There is no run URL/ID, actual Linux result or hosted cleanup evidence to report. Future automatic-run inspection or separately approved manual dispatch must follow that report after the owner resolves the account restriction.

## Design delivered and decisions left open

- Concrete assets/classification, server-visible metadata, attackers and trust boundaries added to [SECURITY](../../docs/SECURITY.md), retaining its original requirements. Cover storage/transport, malicious server/operator/tenant, web delivery/XSS/extension update, content scripts/DOM, stolen/compromised clients, imports/models and AI disclosure.
- [M2 plan](../../docs/M2_IMPLEMENTATION_PLAN.md) distinguishes requirements/proposals/open decisions; separates server authentication from local unlocking; proposes random root/data keys with password wrapping, explicit Argon2id costs and purpose separation, bounded canonical versioned AEAD/AAD/nonce handling, atomic lock/create/rewrap/rotation and recovery/backup/restore behavior. It documents offline/freshness/revocation/old-copy limits and best-effort JS clearing rather than memory-security claims.
- Real browser/MV3 CSP/local-code/worker constraints and restart-locked ciphertext-only persistence are explicit gates. No browser bundler, Chrome floor, durable key store or authentication system selected. [Architecture](../../docs/ARCHITECTURE.md) and [extension architecture](../../docs/EXTENSION_ARCHITECTURE.md) now make ciphertext durability versus volatile key state unambiguous.
- Bounded proposed phases identify prospective files/interfaces, dependencies/approvals, failure boundaries, exact future commands and acceptance: disposable Node feasibility; real browser/MV3 feasibility; approved adapter/format; local lifecycle; reviewed recovery/offline restore; enrollment/revocation protocol review/handoff. Product auth/device/client/sync/cloud integration stays separately gated under later approved work.
- Future tests include compatible independently sourced vectors, byte round trips, tamper/wrong-secret/context rejection, bounded malformed/versioned input, nonce/RNG faults, lock races/crashes, rewrap/rotation, recovery and atomic restore, device/server attacker transcripts and data-flow/AI/log isolation. Every runtime command/test/benchmark is **PLANNED / NOT RUN**.

Open approvals: exact dependency/suite adoption and historical audit gap, strict/browser/MV3 evidence and packaging, exact password encoding/KDF floor/ceiling/latency, format/canonical AAD/resource/usage limits, key grouping/rotation policy, volatile owner/auto-lock/concurrency, server authentication, recipient trust/freshness/revocation protocol, recovery material/UX and backup replace/merge policy, scoped independent review. Library constants are source facts, not measured product settings. These open decisions prevent dependent implementation; no current approval was inferred.

## Exact research evidence and limitations

Read official published metadata/release/source documentation, two exact npm artifacts and the actual historical security assessment; no candidate code installed/imported/executed. Exact candidates **libsodium-wrappers-sumo 0.8.4 / libsodium-sumo 0.8.4**, both published 2026-04-19, ISC, no engines/peers/scripts. Wrapper dependency `^0.8.0` must resolve to exactly reviewed core 0.8.4 in any future probe. Both exact metadata gitHead values match **2830fcf2ce8cefd3fdc7e1efc9fc1cee1d2d95b7**; official tag displays a verified signature but was not locally signature-verified. No reproducible build established.

| Public downloaded artifact | Bytes | SHA-512 and SHA-1 comparisons |
| --- | --- | --- |
| libsodium-wrappers-sumo-0.8.4.tgz | 54,891 | Both matched official exact-version metadata |
| libsodium-sumo-0.8.4.tgz | 568,338 | Both matched official exact-version metadata |

[The plan](../../docs/M2_IMPLEMENTATION_PLAN.md#3-minimal-candidate-stack-and-research-evidence) records full SHA-512 values and public sources. The archive helper listed entries and extracted selected manifests/loaders/declarations only as static text in session storage; no filesystem extraction into project dependencies and no npm/pnpm install. Static checks verified default-object plus ready initialization, published ESM/type paths, required typed byte APIs, secure RNG requirement and WASM loader characteristics. Actual strict TS/Node emitted ESM and browser/MV3 execution remain NOT RUN. Static absence of selected dangerous loader strings is not a comprehensive security audit.

Tagged core submodule **33cc75ab1565d9dcbe808354191bd572ad6b64d0** identifies C **1.0.22** in configure.ac; pinned headers verify AEAD key/nonce/tag **32/24/16 bytes**, Argon2id v1.3/salt **16 bytes** and interactive/moderate/sensitive costs. This does not prove npm binary reproducibility or actual runtime version. No KDF profile was selected or benchmarked. Compatible upstream known-answer inputs/expected outputs must be pinned before execution: RFC 9106's section 5.3 secret/AAD/p=4 vector does not map unchanged to the high-level wrapper API.

The actual [2017 assessment](https://www.privateinternetaccess.com/blog/libsodium-v1-0-12-and-v1-0-13-security-assessment/) reviews **C 1.0.12 and the 98-commit supplement through 1.0.13**. It does not audit current C 1.0.22 as a whole, npm wrappers/generated JS/WASM, declarations/build pipeline, MV3 or WorkDesk. Formal verification was attempted but incomplete. No complete current-stack audit was verified or claimed. Official Chrome CSP/modules/storage/lifecycle references establish constraints, not execution success. Native Web Crypto was compared without substituting PBKDF2 for required Argon2id or choosing a second package.

## Complete file inventory

Eight modified existing files:

| File | Reason |
| --- | --- |
| [docs/SECURITY.md](../../docs/SECURITY.md) | Append classification/assets/attackers/trust boundaries, AI/metadata limits and review gates; preserve original bytes as prefix |
| [docs/DECISIONS.md](../../docs/DECISIONS.md) | Append ADR-019 sequencing approval only; preserve all previous decisions as exact prefix |
| [docs/CURRENT_STATUS.md](../../docs/CURRENT_STATUS.md) | Record planning outcome, unstarted implementation, unresolved decisions and independent M1 CI resumption |
| [docs/IMPLEMENTATION_ROADMAP.md](../../docs/IMPLEMENTATION_ROADMAP.md) | Narrow sequencing exception, link bounded M2 phases and preserve unchecked implementation gates |
| [docs/M1_IMPLEMENTATION_PLAN.md](../../docs/M1_IMPLEMENTATION_PLAN.md) | Add later planning-only exception without accepting unrun M1 CI |
| [docs/ARCHITECTURE.md](../../docs/ARCHITECTURE.md) | Cross-link security design and clarify durable ciphertext versus volatile client key state |
| [docs/EXTENSION_ARCHITECTURE.md](../../docs/EXTENSION_ARCHITECTURE.md) | Clarify MV3 CSP/packaging/restart/storage/content-script boundaries |
| [reports/latest-session.md](../latest-session.md) | Rolling planning/research/approval handoff; prior dated publication evidence preserved |

Two created files:

- [docs/M2_IMPLEMENTATION_PLAN.md](../../docs/M2_IMPLEMENTATION_PLAN.md): requested comprehensive design, research and future phase/approval plan.
- [reports/milestones/2026-12-07-m2-security-planning.md](2026-12-07-m2-security-planning.md): this dated evidence/inventory report.

**Zero existing paths deleted.** No application source/test, dependency manifest/lockfile, compiler/toolchain, SQL/schema, CI, private environment, credentials or generated/session artifact enters the publication inventory. The earlier untracked [publication report](2026-12-07-m1-4b-private-publication.md) remains unchanged. Session-only snapshot/research/check helpers are outside the repository and not delivery artifacts.

## Actual commands, validation and cleanup

All commands below ran only for read-only Git/context, public research or task-owned evidence. Pinned executable paths were used. Web fetches are tool requests, not commands with shell exit codes. Repository document edits used apply_patch; no downloaded package code was executed.

| Actual operation / command | Result |
| --- | --- |
| Read-only `git --no-pager status --short --branch`, `rev-parse`, `ls-files`, manifest/source/test/CI/context inspection | Starting published identity/inherited work/empty staging verified; no Git mutation or remote action |
| `& 'C:\nvm4w\nodejs\node.exe' <session>\m2-planning-preservation.mjs capture` | **Exit 0**; 98 files / 793,165 bytes copied to independent current-work snapshot; current Git/index metadata recorded |
| Official web/registry/source/audit reads | Research evidence cited in plan; no project code/user data sent to public sources |
| `Get-Command tar` | **Exit 0**; existing `C:\WINDOWS\system32\tar.exe` available; no tool installed |
| `& 'C:\nvm4w\nodejs\node.exe' <session>\m2-public-package-research.mjs` | **Exit 0**; exact public metadata/two artifact hashes/archive/static API evidence recorded |
| Pinned Node built-in static text/excerpt inspection of downloaded ESM | **Exit 0**; no candidate import, eval, crypto call or package execution |
| Changed-document readback using bounded file views | **PASS**; all ten changed Markdown documents read back, including the full new plan/security additions/ADR-019 and final handoff sections |
| `& 'C:\nvm4w\nodejs\node.exe' <session>\m2-documentation-check.mjs` | **Exit 0**; ten documents, **174 local links / seven heading fragments / zero invalid links**; six M2 phase checkboxes remain unchecked; repository/SHA references verified |
| `& 'C:\nvm4w\nodejs\node.exe' <session>\m2-planning-preservation.mjs verify` | **Exit 0**; **90 originals unchanged / eight modified / two created / zero deleted**, 100 nonignored files; prior decision/security prefixes, Git identity and semantic index preserved |

`<session>` denotes this chat's session-only files directory, not a command to copy into project scripts. Research helpers use Node built-ins and native tar to inspect archives; the candidate's executable files remain inert text. The helper code itself does not constitute WorkDesk encryption implementation.

| Validation category | This task |
| --- | --- |
| Public metadata/artifact hash/static research | **PASS**, helper exit 0 |
| Documentation readback / local links/fragments | **PASS**; ten documents, 174 local links / seven heading fragments; checker exit 0 |
| Source/inherited-work/decision-prefix/Git preservation | **PASS**; verifier exit 0, measured scope and Git/prefix evidence below |
| Dependency install / frozen install | **NOT RUN / NOT RUN** |
| Formatting | **NOT RUN**, documentation only; configured application format check excludes Markdown |
| Lint | **NOT RUN** |
| Typecheck | **NOT RUN**; declaration inspection is not compilation |
| Build | **NOT RUN** |
| Configuration tests | **NOT RUN** |
| API tests | **NOT RUN** |
| PostgreSQL tests / migrations / resource cleanup acceptance | **NOT RUN / NOT RUN / NOT RUN** |
| Crypto vectors / KDF benchmarks | **NOT RUN / NOT RUN** |
| Browser / Chrome MV3 | **NOT RUN / NOT RUN** |
| Linux / hosted quality / hosted database / hosted cleanup | **BLOCKED / NOT RUN**; inherited account gate, no new run observation |

No application/database/container/browser/worker/helper service was launched. No test counts, suite exit codes/cache rates or fresh zero-container claim exist for this task. No database/daemon contact, shared resource deletion or system-setting change. Session-only baseline/public static research/final verification records are retained intentionally; no temporary dependency project/install/generated key needs cleanup. App/CI regressions cannot be inferred from documentation checks; source/manifest/workflow/SQL byte preservation is the relevant current evidence.

### Final documentation and preservation evidence

- Read back all ten changed Markdown documents and checked their local links: **174 link occurrences / seven heading fragments / zero invalid links**, checker **exit 0**. The checker records 81 external HTTPS link occurrences but does not claim to revalidate every historical external URL; research sources were separately read as described above. Six M2 phase checkboxes and the M2 roadmap implementation checkboxes remain unchecked; resumption repository/SHA references are present.
- Independent current-work comparison: **90 original files unchanged / eight modified / two created / zero deleted**, **100 nonignored files**, verifier **exit 0**. The original **36,950 decision-log bytes** and **3,997 SECURITY bytes** remain exact prefixes. The inherited untracked publication report, historical reports and all source/tests/dependencies/SQL/CI/toolchain files retain baseline bytes.
- Local branch main, HEAD and origin/main remain **5b462263326ad50f54c37ecc8fc1057a9510d309**, with one commit and upstream origin/main. Origin fetch/push URLs remain `https://github.com/sifat26/workdesk.git`. Semantic index-entry SHA-256 remains `7297abd5e1d69664fdb14a35919b8c95a588da398991f80d97cde00a36a22486`; staging is empty. No remote contact or additional publication was needed to verify local refs/configuration.
- Final working tree: **eight tracked Markdown modifications / three untracked Markdown files**, comprising the inherited publication report and two new M2 documents. Every later edit remains local, unstaged and unpushed. This is documentation/preservation evidence, not an application or cryptographic runtime result.

## Next task and exact approval

Recommended first task **M2.1a only**: disposable strict Node/ESM/compatible-vector feasibility before browser packaging or adoption. [The plan's approval wording](../../docs/M2_IMPLEMENTATION_PLAN.md#10-current-validation-and-next-approval) names exact candidate/toolchain versions, scripts-disabled strict-peer/engine probe installs, unchanged declaration checking, synthetic/public-vector runtime tests, historical-audit-gap acceptance for evaluation only and repository-document-only handoff. It excludes main dependency/source/schema/CI edits, authentication/production crypto adoption, bundler/browser environment installation, Git publication and M3. Stop on incompatibility rather than patch/suppress/substitute. This future execution is **not** authorized by the present planning task.

Separately, resolve the GitHub account restriction and follow the existing exact-SHA automatic CI handoff; any manual dispatch/additional commit/push still needs its own approval. M1/M1.4b and M2 implementation remain incomplete. Planning completion does not certify encryption, zero knowledge, device revocation, recovery or server authorization.
