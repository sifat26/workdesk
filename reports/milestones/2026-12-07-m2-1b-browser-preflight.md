# M2.1b — Fresh browser preflight and local loopback blocker

**Date:** 2026-12-07 (Asia/Dhaka)  
**Outcome:** Continuation implemented through strict/build/static/native preflight; **M2.1b PARTIAL / BLOCKED before Chrome launch**. Actual loopback readiness fails. Browser **0/84 normal / 0/9 failure**, lifecycle **NOT RUN**. No cryptography or product adoption.

The user authorized direct inspection, routine decisions, tests and continuation of the existing plan. This work stays within M2.1b. [ADR-028](../../docs/DECISIONS.md) records the corrected diagnosis and current boundary. The [public source/execution archive](evidence/2026-12-07-m2-1b-browser-preflight.json) contains actual argument vectors, results, source identities and byte-exact public source. It contains no generated secret or personal profile dump.

## Verified starting state and reconciliation

Read AGENTS, overview, status, decisions, relevant PRD/architecture/security/schema/API sections, M2 plan and preparation/continuation reports. Inspected package manifests, source/tests, Git and the retained evidence. Main/origin remain at `5b462263326ad50f54c37ecc8fc1057a9510d309`; index empty. An independent 111-file hash baseline preserves inherited edits and untracked documents.

The previous ownership report used the pre-canonical inventory. Later saved canonical preparation/build/closeout records explain nine changed files and two added entries: corrected page source/emission, seven packaged assets and page metafile/directory. Current hashes match the later recorded source/assets and totals. This corrects the current unexplained-content-drift diagnosis. It does not explain historical helper truncation or erase the original failed closure.

The first fresh read-only checker stopped on forward-slash versus Windows-path comparison before querying processes. Its failed result remains preserved. Version 2 normalizes paths, checks the complete current entry set, verifies all file bytes and applies native exclusive no-follow proof. It passes: **681 files / 1,050 entries / nine junctions / 118,465,235 bytes**, **44 historical identities absent**, no references. **1,039** native identities match the earlier inventory; **11** belong to the recorded rebuild/additions. Zero signals/deletions.

The original root remains immutable:

`C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-continuation-f6284704-c231-4060-8197-ae5b91f0f9cb`

## Implemented continuation

Created fresh owned run `55c76854-0a54-4fd2-99b0-16423f817fa6`:

`C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-live-55c76854-0a54-4fd2-99b0-16423f817fa6`

Copied each fixture/package file only after source hash/size verification, rebased all eight probe junctions to the fresh root, created a new marker/profile/config/temp/evidence layout and retained historical evidence separately. No package installation/download. Exact versions remain wrapper/core **0.8.4**, TypeScript **6.0.3**, Node types **24.19.4**, undici-types **7.24.6**, native esbuild **0.28.2**, Node **24.16.0**. No pnpm execution occurred; the fixture retains its **11.7.0** package-manager pin. Copying a verified installed graph is not a clean installation.

New temporary sources live under:

`C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-ownership-NNrMFk\live-helper-v1`

- Preserved the earlier unexecuted browser draft. Corrected its reserved `Switch` function name and PowerShell concatenation/array expressions. The finite allowlist now contains exactly **119 unique IDs**, including the planned normal/failure/readiness/lifecycle gates.
- Reused hash-identical Job Object, deadline and operator C# sources. Newly authored command/preflight wrappers remain distinguishable from historical source. Source leases and saved pre/post identities protect cooperative execution. They are not a security sandbox or proof that prior truncation cannot recur.
- Kept the existing native **32-process / 1-GiB private-commit** limits, assignment before resume, no breakaway, 30-minute session bound and unchanged operation/context deadlines. No browser flag, CSP, permission, compiler or dependency relaxation.
- Reran all four no-emit checks, four actual emissions and ten native bundles under native containment. Required commands all exit **0**; their process/pipe/handle closure is verified. All ten bundles match canonical bytes after public run-ID replacement. Three manifest files are byte-identical; three controller copies match the page bundle. Only the existing unreachable Node `require("crypto")` external is retained in relevant metafiles.
- Confirmed signed installed Chrome **158.0.8127.108 x64**, SHA-256 `b0e30c8a3b531dee8f5688da8dac56c8d3beef311d45ad4f304830f47dfc6ce7`, valid Google LLC signature. Metadata verification is not browser execution.
- Used existing Windows PowerShell **5.1.26100.10068** for Framework/WinForms helper compilation. PowerShell 7 cannot resolve the required Framework assembly by the draft's reference names. No execution policy was changed.

## Actual runtime evidence and blocker

Full preflight passes: current byte inventory, native source compilation, 119-ID allowlist, empty finite-job handle closure, **40** previous fresh-run process identities absent, zero references, exclusive proof over **394 files / 499 entries**.

Three one-shot runtime attempts start only the owned static helper. Each confirms its actual loopback listener identity, then fails before Chrome creation:

| Attempt | Actual result | Owned cleanup |
| --- | --- | --- |
| Browser-v2 / `canonical-browser-01` | `.NET HttpWebRequest` HEAD readiness times out; server records zero requests | VERIFIED; handles closed; zero listeners |
| Browser-v3 / `canonical-browser-02` | Bounded direct `TcpClient` connect times out | VERIFIED; handles closed; zero listeners |
| Browser-v4 / `canonical-browser-03` | Native nonblocking socket fails to become writable within one second | VERIFIED; handles closed; zero listeners |
| Independent tiny Node TCP control | Same-process owned listener/client; connect fails with **ECONNREFUSED**, about **97 ms**; no browser/crypto | VERIFIED; all pipes/handles closed |

The Node control sends only a fixed public string and uses finite one-second I/O/three-second whole-control limits inside the same finite job. It fails during connect, before receiving bytes. These results establish a real local-connectivity prerequisite failure beyond the crypto fixture; they do not establish its root cause.

Read-only host metadata finds the IPv4 loopback interface present, filtering services running and firewall profiles enabled. That does **not** prove that a firewall rule caused the failure. No rules/logs, security settings, policy or network configuration were changed. No browser, extension load, directory grant, native/browser handshake or cryptographic case was reached. Do not credit planned checks or a PowerShell process exit of 0 as acceptance: the structured runtime results explicitly say BLOCKED.

## Commands and validation actually run

Exact executable/argument vectors and structured results are in the archive's `commands` and `results` fields. The required contained build executes serially:

```text
node .\node_modules\typescript\bin\tsc -p tsconfig.<page|worker|mv3|host>.json --noEmit
node .\node_modules\typescript\bin\tsc -p tsconfig.<page|worker|mv3|host>.json
<verified native esbuild.exe> .\dist-<target>\<entry>.js --bundle --platform=browser --target=chrome158 --format=esm --external:crypto --outfile=.\<asset> --metafile=.\metafiles\<name>.json
WindowsPowerShell\v1.0\powershell.exe -NoProfile -NonInteractive -File <Test-Runner.ps1>
WindowsPowerShell\v1.0\powershell.exe -NoProfile -NonInteractive -File <Browser-v2.ps1> -CommandId canonical-browser-verify-01 -Mode Verify
WindowsPowerShell\v1.0\powershell.exe -NoProfile -NonInteractive -File <Browser-v2|v3|v4.ps1> -CommandId <recorded-id> -Mode Run
```

| Category | Actual result |
| --- | --- |
| Isolated fixture typecheck | **4 PASS**, exit 0, native containment/closure |
| Isolated emissions / native bundles | **4 / 10 PASS**, exit 0, native containment/closure |
| Static canonical package comparison | **10 bundles / three manifests / three controller copies PASS** |
| Runner syntax / allowlist / native compilation / empty-job closure | **PASS** |
| Real browser normal / failure checks | **0/84 / 0/9, NOT RUN** |
| Browser lifecycle / directory grant / unpacked loading | **NOT RUN** |
| Host readiness / independent local TCP control | **BLOCKED / FAILED**, as above |
| Main configuration/API/PostgreSQL tests | **NOT RUN**; product files unchanged |
| Main lint / typecheck / build | **NOT RUN / NOT RUN / NOT RUN** |
| Installation / clean installation | **NOT RUN / NOT RUN** |
| Targeted evidence formatting | **PASS**, Prettier write/check exits 0; no main formatting sweep |
| Documentation / preservation | **PASS**, results below |
| Hosted/Linux CI | **NOT RUN**; existing account-level blocker unchanged |

Early exploratory TypeScript commands also passed, but lacked native Job Object proof and are not credited toward the contained gate. Two direct esbuild invocations failed on sandbox ancestor-directory access. The contained build initially used a nonexistent `worker-no-rng.js` entry; it stopped with exit 1 and verified closure, then resumed with the actual emitted `no-rng.js`/`no-wasm.js` entries under new result IDs. Copy setup stopped on path normalization and an overly strict partial-copy assertion; resume verified every partial file before continuing. Initial PowerShell 7 Framework compilation and a sandboxed PowerShell 5.1 script invocation failed; only the later structured successful controls are credited. No failed record was overwritten.

## Closure, preservation and durable sources

Final read-only closeout passes: **48 recorded identities absent**, zero exact-root references, zero owned runtime listeners, exclusive no-follow proof for **394 files / 499 entries**. The only static-manifest difference after runtime was the native bridge's recorded 139-byte `armed.json`, which is explicitly accounted for. All three runtime closures and the independent control have native pipe EOF/completion and closed-handle evidence. Resources are retained, not deleted; current closure does not repair historical failed closure.

The archive includes operational helpers, companion manifests, strict fixture sources/templates/configuration and all three failed runtime results. All **66 sources / 718,845 source bytes** were decoded to an owned round-trip directory and compared byte-for-byte/SHA-256. It is evidence for review/reconstruction, not permission to execute encoded strings or reuse old identities. Runtime package/cache/profile data are not archived. Source-truncation cause remains UNKNOWN; no new unexplained source mutation occurred.

Final documentation verification checks all repository Markdown links/heading fragments, UTF-8/newlines, source archive/current-source/round-trip hashes, runtime-source identities, inherited 111-file preservation, append-only decision bytes, Git index/HEAD/upstream and incomplete milestone checkboxes. Final result: **47 Markdown files, 700 local links, 11 heading fragments, zero errors; 107 unchanged baseline files, four intended modifications, two additions and zero deletions**. All **67,110** earlier decision bytes are preserved, and staging/HEAD/upstream remain unchanged. Evidence accounting before the final small verification records totals **39,147,510 bytes**, plus a **262,144-byte** reserve, below **50,331,648 bytes (48 MiB)**. Accounting includes session/public temporary/repository evidence; installed package/cache/store and operational probe/profile directories remain separate retained resources. No profile dump or package cache was added to the archive.

Repository inventory for this task:

- **Modified (4):** `docs/CURRENT_STATUS.md`, append-only `docs/DECISIONS.md`, `docs/M2_IMPLEMENTATION_PLAN.md`, `reports/latest-session.md`.
- **Created (2):** this report and `reports/milestones/evidence/2026-12-07-m2-1b-browser-preflight.json`.
- **Deleted:** none. Application, package/lockfile/compiler, SQL, CI, historical reports, existing index and published commit preserved. No staging, commit, push or deployment.

**Next:** bounded noncryptographic diagnosis of loopback connectivity in the actual execution environment. Once that prerequisite passes, establish fresh ownership/control state before another browser attempt; retain exact versions and all limits. Manual directory grant and unpacked loading remain required at their concrete steps. M2.2 does not begin. M2.1b, overall M2 and M1/M1.4b remain incomplete.
