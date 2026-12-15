# M2.1b — v18 one-attempt run: blocked at `host-start` with a categorised reason

**Date:** 2026-12-10 (Asia/Dhaka). **Scope:** prepare candidate 18, execute the single approved attempt, classify the failure. **No retry.** The consumed v11 one-shot directory was never written to and is still intact (12 files, stop file present).

## 1. What was built

The v11 candidate discarded all failure context by design (only `System.Management.Automation.RuntimeException` reached the result file), so a second block would have been equally opaque. v18 adds three things and changes nothing else.

[Build-Browser104-v18.ps1](evidence/2026-12-08-m2-1b-next-attempt/Build-Browser104-v18.ps1) generates the candidate by **surgical replacement with an exact occurrence count of 1** for every substitution, so any drift in the v11 source aborts the build rather than silently producing a different candidate. Untouched logic is byte-identical to v11.

| Addition | Effect |
| --- | --- |
| Stage accounting (`Mark`) | Records the last reached checkpoint with a monotonic timestamp; cannot alter control flow |
| HTTP diagnostics | Persists transport-vs-header breakdown as booleans/integers only — no header text, path or exception message |
| Closed-set failure classification | `timeout` / `access-denied` / `native-error` / `io-refused` / `invalid-state` / `argument` / `null-reference` / `script-runtime` / `other` |

Artifacts: `Browser104-v18.ps1` (18,176 bytes, sha256 `c3a56ee7105098868abdc0809779e5ac339f72b2404d9d4ea83970e7f16c2013`), `Host.browser104-v18.mjs`, `browser104-v18-selection.json`, `browser104-v18-sources.json` (31 attested files). The five remaining `v11` references inside v18 are shared, unchanged components (`Preflight-Browser104-v11.ps1`, `Deadline104-v11.ps1`, the `controller104-v11` fixture names).

Parse check: **0 errors**. Verify mode: **PASS**, `reuseEligible=true`, 832 files / 1,190 entries, `exclusiveProof=true`, 10,008 ms.

## 2. Budget (strictly respected)

Measured immediately before launch, after the workspace grew with the new candidate:

| Component | Bytes |
| --- | --- |
| raw (`WorkDeskRawV5::Measure()`) | 96,746,019 |
| reserve | 5,242,880 |
| envelope (incl. one 4,096-byte receipt) | 2,784,260 |
| **total** | **104,773,159** |
| cap | 109,051,904 |
| **headroom** | **4,278,745** |

Cap, reserve and envelope were not modified. The run's own `budget-funding` gate passed at 11,735 ms.

## 3. Result

[browser-budget-v5-result.json](evidence/2026-12-08-m2-1b-next-attempt/browser104-v18/browser-budget-v5-result.json):

| Field | Value |
| --- | --- |
| `outcome` | **BLOCKED** |
| `failureClass` | **`script-runtime`** |
| `blockingStage` | **`host-start`** |
| `failureStage` | before Chrome or Verify gate |
| `browserStarted` | `false` |
| `normalCases` / `failureCases` | 0 / 0 |
| `cleanup` | **VERIFIED** |
| `handlesClosed` | `true` |
| `ownedListeners` | `0` |
| `nativeFailures` / `secondaryFailures` | `[]` / `[]` |

Stage timeline (ms): `sources-attestation` 5 → `cases-boundary` 271 → `node-identity` 310 → `chrome-identity` 609 → `static-preflight` 779 → `deadline-source` 928 → `native-source-load` 941 → `native-compilation` 991 → `native-preflight` 2,036 → `port-free` 11,660 → `one-shot-absent` 11,670 → `profile-absent` 11,673 → `policy-envelope` 11,676 → `budget-funding` 11,735 → `verify-branch` 12,040 → `session-create` 12,040 → `broker-init` 12,054 → `control-marker` 13,162 → `profile-create` 14,176 → `job-limits` 14,178 → `pipe-init` 14,197 → `bridge-site-arm` 14,583 → **`host-start` 16,804**.

### The host itself succeeded

This is the load-bearing detail. The helper **was created and did publish its listener frame**:

- PID **11976**, creation `134413595212912819`, role `declared-loopback-static-helper`
- `host-budget-v5-listener.json` = `{"pid":11976,"host":"127.0.0.1","port":14795}`, 45 bytes, first byte `0x7b` — no BOM, exactly the expected bytes
- Bridge: `validated-directory` 6 ms, `armed-before-ack` 14 ms (deadline 10,014), `acknowledgment-closed` 656 ms, `failure: null`
- `stdout-0`: 123 bytes, EOF, completed, closed. `stderr-1`: 0 bytes, EOF, closed.

So the block is **not** in the transport, the listener identity, the socket ownership or `/page.html` — all four were independently proven by the v15/v16 no-Chrome controls. The throw happens inside the launch-callback window, after the host is up and before `listener-frame-read` executes.

`failureClass = script-runtime` matters: the C# `Start` wraps its own failures in `AggregateException`/`InvalidOperationException` (which PowerShell would surface as `MethodInvocationException`). A `RuntimeException` means a **PowerShell string `throw`** inside that callback, not a native error.

## 4. Reproducible, not a flake

| | v11 (2026-12-10) | v18 (this run) |
| --- | --- | --- |
| arm → acknowledge | 6 ms → 312 ms | 14 ms → 656 ms |
| `completed` | 0 | 0 |
| stopped before Chrome | yes | yes |
| owned members | 7496 + 20796 | 11976 + 8896 |

Two independent runs, two fresh one-shot directories, same signature. That makes this a **candidate-side defect that reproduces on the launch path**, not a transient environmental failure — a materially stronger conclusion than "unknown cause" from the previous session.

## 5. What remains unproven

- **The exact statement.** The failure category and stage localise the window to `host-start`, but the candidate deliberately collapses exception text to a fixed category (correct for untrusted data), and at least two distinct string throws are reachable inside that window. Naming one would be a guess.
- Whether Chrome, the extension load, the directory grant, the handshake or any cryptography behaves acceptably. **All still NOT RUN.**
- Whether the real `WorkDeskRepairJob` path (job object, native termination, pipe closure) interacts with this defect; v17 exercised only a stub.

## 6. Checks

| Item | Result |
| --- | --- |
| v18 build (exact-count substitutions) | PASS, 31 attested files |
| v18 parse check | 0 errors |
| v18 Verify mode | **PASS** |
| Budget pre-flight | 104,773,159 ≤ 109,051,904; headroom 4,278,745 |
| v18 one-attempt Run | **BLOCKED** — `script-runtime` at `host-start` |
| Cleanup / containment | **VERIFIED** — 0 listeners, handles closed, no Chrome, no leftover processes |
| Chrome / extension / grant / handshake / crypto | **NOT RUN** |
| Browser acceptance | **0/84 normal, 0/9 failure** |
| Product tests / lint / typecheck / build / database | **NOT RUN** (product code unchanged) |
| Retained v11 evidence | untouched (12 files, stop file present) |

## 7. Next recommended task (not started)

A **v19 candidate that separates the launch callback into observable sub-stages** — mark immediately before and after the callback's own statements (`observe-callback-enter`, `root-exited-check`, `callback-sleep`) — so the next attempt localises the statement rather than the window. This needs a fresh one-shot identity and a fresh budget decision; the v18 directory is now consumed.

It also needs a deliberate decision the owner must make: whether a third browser attempt is justified before the callback defect is fixed by inspection instead. Do not start M2.2.
