# M2.1b candidate v3 repair and runtime closeout

Date: 2026-12-08 (Asia/Dhaka). Outcome: **repair controls PASS; browser attempt BLOCKED**. Existing run `0af24d4f-aa30-4657-bfc1-134a9784efbf` only. The saved attempt was already consumed before this closeout; no automatic retry followed.

## Repair and preservation

The [preceding review](2026-12-08-m2-1b-guarded-candidate-review.md) identified consumed output names, retained control state and missing runtime source guards. Versioned integration fixes those three issues without changing original helpers, fixture sources, WorkspaceManifest or historical failure records.

- [Browser.candidate-v3.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Browser.candidate-v3.ps1) uses command IDs `canonical-browser-candidate-v3` and `m2-1b-browser-candidate-v3`, and separate `browser-candidate-v3-{verify,ready,result}.json` outputs. Existing outputs refuse replay.
- The actual native protocol writes the armed acknowledgment during prearm. Its old 139-byte acknowledgment must therefore remain intact. A separate four-file candidate control directory outside the inspected root preserves that state. Its same-run/purpose marker is checked; no fixture/profile copy or new run/root was created. The candidate control now contains this attempt's state and must also be preserved.
- [CandidateGuard-v3.ps1](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/CandidateGuard-v3.ps1) checks exact paths, regular non-reparse files and SHA-256 values, retaining read leases before companions are loaded or executed. Browser checks its fixed run/root and guards the new host, asset manifest and readiness assertion. Actual HTTP readiness precedes Chrome.
- The versioned verifier narrowly recognizes the exact historical armed acknowledgment by content/hash. It does not regenerate the inventory baseline or accept arbitrary prior state.

[Attestation](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/candidate-v3-attestation.json) lists all 14 source paths, sizes and hashes. Fresh closeout verification matched all 14 and parsed all five attested PowerShell sources without syntax errors. Original armed SHA-256 remains `aee40a852d15b4034381050a582a343d38653f2576048dcd372701eeb231e4b9`.

## Commands and observed results

These commands ran during this task before its context checkpoint; their saved results were inspected again, not rerun:

| Command | Actual result |
| --- | --- |
| `Integrate-Candidate-v3.ps1` | Exit 0; versioned candidate/control/attestation created with per-write budget gates. |
| `Test-Candidate-v3.ps1` | Exit 0; [nine controls PASS](evidence/2026-12-08-m2-1b-next-attempt/candidate-v3-controls.json). Valid host/control/output passes; old output name, missing host, changed hash, wrong host path, old control path, retained failure state and wrong run marker reject; wiring/history checks pass. |
| `Browser.candidate-v3.ps1 -Mode Verify -CommandId canonical-browser-candidate-v3` | Exit 0; [saved PASS](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/browser-candidate-v3-verify.json). 258 historical identities checked, zero root references, 35 files / 48 entries and exclusive no-follow proof. |
| `Browser.candidate-v3.ps1 -Mode Run -CommandId m2-1b-browser-candidate-v3` | One execution; shell exit 0 but [saved outcome BLOCKED](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/browser-candidate-v3-result.json). Saved outcome is authoritative. |

Real owned loopback HEAD readiness passed with exact status 200/MIME/nosniff/CSP in 103 ms; the shared readiness assertion passed in 6 ms. Disposable Chrome started. Native supervision then failed at `Observe -> Track -> Identify`, with Windows error **5**, `Query owned executable 15348`. The saved record does not establish why Windows denied access, or record that failed PID's creation identity. Do not weaken inspection or infer an exit race. No further runtime repair or retry was attempted.

No manual folder permission was requested or verified. The bridge's one acknowledgment/completion is host readiness, **not a browser native handshake**. No crypto case was started or credited. Browser acceptance remains **0/84 normal / 0/9 failure**. Page/worker/MV3 acceptance, permission/handshake, messaging, reset/debugger/explicit-stop/restart and natural service-worker lifecycle checks: **NOT RUN**.

## Cleanup and fresh closure

Saved supervisor cleanup is **VERIFIED**: handles closed, zero owned listeners, all four pipes EOF/completed/closed; secondary cleanup/native errors empty. Pipe byte counts are 59, 0, 0 and 497; text was not retained. Peak job private commit was 500,715,520 bytes; runtime 19,005 ms. The host's saved closed record confirms PID 24740 closed its listener. The 32-process/1-GiB bounds, deadlines and CSP were unchanged.

Fresh read-only closeout compiled hash-matched ReadOnlyProcess/SocketOwnership sources and checked only the eleven recorded PID/creation pairs: **11 absent**, inspection handles closed. Scoped WMI found zero exact-root references; bounded native listener inspection found zero listeners on port **14795**. No process was signaled. PID 15348 lacks a saved creation identity, so this fresh identity proof cannot cover it independently; the saved owned-job cleanup is separate evidence. Historical failed closures remain unchanged.

## Accounting and changed files

Before closeout writes, v3 raw accounting was **93,459,126 bytes**. A newly saved tool output outside its explicit output list adds **29,582 bytes**, yielding **93,488,708 bytes**. The output is `1796749186850-copilot-tool-output-8148-f870819b-8080-471d-89b4-969528d10130.txt`, SHA-256 `90a15222256dbd8f78aeb54db63ba6088c59cbe3f959d1bb83614ebf8ad49a3d`. Future v3 measurements must add this charge separately exactly once, even if the temporary output disappears. All **373,128 previously missing bytes remain charged; their contents were not recovered**.

The pre-write gate reserved 5,242,880 bytes plus 65,536 bytes for all closeout additions and receipt, and charged the extra output: projected **98,797,124**, below the unchanged **100,663,296-byte** cap. No deletion, movement, deduplication or reclassification. See [closeout receipt](evidence/2026-12-08-m2-1b-next-attempt/candidate-v3-budget-closeout-v1.json) for the later measurement and own-size bound.

Created integration/control scripts, candidate Browser/verifier/guard/attestation, separate candidate control files, regression results, verify/ready/runtime results and host listener/stop/closed records. Their exact sources and outputs are linked above. Closeout adds this report and receipt and updates current status, latest-session and the M2 plan. Original helpers, manifests, historical reports/results and roots are preserved. Git index remains `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`; no staging, commit or push.

Main-workspace tests: **NOT RUN**. Lint: **NOT RUN**. Typecheck: **NOT RUN**. Build: **NOT RUN**. Database: **NOT RUN**. Helper controls/preflight above are separate from those checks; prior build evidence was not rerun. No product source/dependency/schema/CI change, personal profile or M2.2.

M2.1b remains incomplete. Smallest next task: a separately bounded, no-browser investigation of native executable inspection error 5, preserving this consumed attempt. Do not retry Chrome automatically.
