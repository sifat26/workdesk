# M2.1b — Host execution boundary and prepared browser continuation

**Date:** 2026-12-07 (Asia/Dhaka)  
**Outcome:** **PARTIAL / awaiting explicit process-policy approval. M2.1b is incomplete.** Browser 0/84 normal / 0/9 failure; lifecycle NOT RUN. The [previous preflight](2026-12-07-m2-1b-browser-preflight.md) remains historical. [New public evidence/source archive](evidence/2026-12-07-m2-1b-host-runtime.json).

## Verified progress

Read mandatory repository context, actual manifests/tests, Git and prior evidence. Captured an independent 113-file hash baseline with index/HEAD identities. Existing application work, untracked documents and the published commit remain preserved.

The loopback failure is specific to an observed execution path:

| Actual diagnostic | Result |
| --- | --- |
| Existing shell tool, pinned Node 24.16.0, unchanged three-second public control | FAIL: ECONNREFUSED, about 101 ms |
| Host Node runtime, in-memory owned listener/client and fixed public string | PASS, about 29 ms; both sockets/server closed |
| Host runtime spawning the same pinned Node executable and unchanged control file | PASS, exit 0, about 72 ms; no child process tree |
| Host runtime starting the existing native PowerShell helper | PowerShell exits 1 because local scripts are disabled; native helper/job did not start |

These controls locate a practical execution boundary. They do not identify the underlying enforcement implementation or prove browser compatibility. No firewall/network/security setting was changed. Host controls are noncryptographic diagnostics, not replacements for the approved native containment or browser acceptance gates.

## Automatic-review rejection and concrete pending action

The prepared next command would run the hash-verified local helper through Windows PowerShell 5.1 with `-NoProfile -NonInteractive -ExecutionPolicy Bypass -File <exact-helper>` in the host runtime, retaining existing native Job Object limits.

**Automatic approval review REJECTED this command** because it explicitly bypasses the script restriction without specific user approval. **The bypass was not executed.** The agent requested explicit approval through the pending question and did not attempt indirect execution or another way around the rejection. The requested exception applies only to the helper process; it does not change saved Windows execution policy. A user answer is required before dependent execution.

## Prepared reviewable continuation

Created a fresh owned root `a7cc78ce-e0a5-4830-9834-ad0caf67d191` by copying **388** files only after verifying every source file against the prior closeout manifest. Rebased **nine** junctions and 18 public text files to the new identity/path. Original roots were read-only and remain retained.

Root:

`C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-browser-a7cc78ce-e0a5-4830-9834-ad0caf67d191`

Prepared helpers/launch plan:

`C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-completion-hCAXQ7`

- Ten nonempty helper/companion files, **214,063 source bytes**, with independently verified SHA-256 identities and durable source bytes in the archive.
- Browser, preflight, controls and command runner: **four PowerShell syntax checks PASS**. New native compilation, strict checks/emission/bundling and actual browser execution are NOT RUN; previous successful build evidence was not repeated or relabeled.
- Fresh static manifest: **496 entries / 393 files**, marker/run identity and 48 prior recorded process identities. Full current native proof remains a pending executable preflight.
- Unchanged 32-process / 1-GiB private-commit limit, assignment before resume, no breakaway, native deadlines and 30-minute session bound. No CSP/browser-permission relaxation, remote-debug endpoint or personal profile.
- Exact host launch steps and source hashes are in the archive's `launchPlan`. Manual folder grant and unpacked extension loading remain later human actions.

No fresh browser/static-helper process was started. Temporary copied assets are retained; no deletion occurred. The existing prior resource-closure result remains historical, not a new native check.

## Commands and actual validation

The actual noncryptographic control uses the existing `loopback-control.mjs` with the pinned Node executable, once through the shell and once through host `child_process.spawnSync` with a four-second timeout and 64-KiB output cap. The host in-memory control owns one listener/client, has a 2.5-second whole limit and sends only a fixed public string. Exact control outcomes and the rejected launch arguments are archived.

| Category | This task |
| --- | --- |
| Loopback diagnostics | Two host controls PASS; shell control FAIL |
| Prepared source hash checks / helper syntax | 10/10 PASS / four PASS |
| New native compilation/containment/runtime controls | NOT RUN |
| Browser normal/failure/lifecycle tests | NOT RUN: 0/84, 0/9 |
| Main configuration/API/PostgreSQL tests | NOT RUN |
| Main lint | NOT RUN |
| Main typecheck | NOT RUN |
| Main build | NOT RUN |
| Installation / clean installation | NOT RUN / NOT RUN |
| Targeted new evidence formatting / documentation / preservation | Verified before handoff; results in archive |
| Hosted/Linux CI | NOT RUN; existing M1 blocker unchanged |

An initial read-only source-check cell referred to a binding from the rejected tool cell; the binding did not exist. It made no changes. The corrected hash check passes for all ten sources. This is not an operational test or a source-mutation event.

Repository inventory: **four modified** (`docs/CURRENT_STATUS.md`, append-only `docs/DECISIONS.md`, `docs/M2_IMPLEMENTATION_PLAN.md`, `reports/latest-session.md`); **two created** (this report and its JSON evidence); **none deleted**. Main source/dependencies/lockfile/compiler/schema/CI and historical reports preserved. Nothing staged, committed or pushed.

**Required next step:** receive the explicit answer to the pending process-only PowerShell exception. If approved, run contained host loopback/control validation, fresh byte/native/browser preflight and the actual approved Chrome evaluation. Preserve limits, stop on a failed gate and report genuine browser observations. Approval is not yet granted; no M2.2 or completion claim follows.
