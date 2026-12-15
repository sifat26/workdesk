# M2.1b one-attempt launch — BLOCKED before Chrome

**Date:** 2026-12-10 (Asia/Dhaka), continuation of 2026-12-09 23:50Z work. **Outcome:** ownership Verify **PASS**; the single approved one-attempt Run **BLOCKED before Chrome**; cleanup **VERIFIED**; browser acceptance remains **0/84 normal / 0/9 failure**. No Chrome, extension load, directory grant or cryptography occurred.

## What was verified first

The user's pasted handoff (832 files / 1,189 entries, 258 historical identities, zero root references, exclusive access, PID 6472 reused, no deletions or signals) had no saved repository record; the checked-in state still showed the earlier PID 8140 block. A read-only re-run of the same adapter reproduced the reported result exactly:

```powershell
powershell.exe -NoProfile -File .\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\Browser104.ownership-v12.ps1 -Mode Verify
```

- Exit **0**, `outcome=PASS`, `reuseEligible=true`, `acceptance=CANDIDATE READY FOR REVIEW`.
- `files=832`, `entries=1189`, `processes=258` (252 absent, 6 different/reused identities).
- `rootReferences=0`, `exclusiveProof=true`, `deletions=0`, `signals=0`, elapsed 13,803 ms.
- PID 6472: saved creation 134411838042589977 vs current, native error 5, `different-reused-pid-identity`, no signaling.
- Result saved as [ownership8140-v12-verify-rerun.txt](evidence/2026-12-08-m2-1b-next-attempt/ownership8140-v12-verify-rerun.txt).

Budget was re-measured before launch: raw 96,498,111; raw + 5,242,880 reserve + 2,784,260 envelope = **104,525,251** against the unchanged **109,051,904** cap, headroom **4,526,653**.

## The one attempt

Exact command (one shot, background):

```powershell
powershell.exe -NoProfile -File .\reports\milestones\evidence\2026-12-08-m2-1b-next-attempt\Browser104-v11.ps1 -Mode Run -CommandId m2-1b-browser104-v11-one-attempt
```

Saved [result](evidence/2026-12-08-m2-1b-next-attempt/browser104-v11/browser-budget-v5-result.json):

- `outcome=BLOCKED`, `failure=Candidate prerequisite/runtime failure`, `failureStage=before Chrome or Verify gate`, `browserStarted=false`.
- Native preflight inside the run **PASS** (`files=832`, `entries=1189`, `reuseEligible=true`, `rootReferences=0`, `exclusiveProof=true`, 5,153 ms).
- `cleanup=VERIFIED`, `handlesClosed=true`, `ownedListeners=0`, both pipes EOF/completed/closed, `secondaryFailures=[]`.
- Owned members: 7496 (declared-loopback-static-helper) and 20796 (unclassified). Neither is Chrome; port 14795 has no listener now.
- Bridge: readiness `host-initial-ready` armed at 6 ms and acknowledgement closed at 312 ms; `completed=0`.
- No `browser-budget-v5-ready.json` was written, and `control-budget-v5\completed.json` remained 0 bytes. The stop therefore occurred after the owned listener appeared and native readiness was acknowledged, and **before** the browser-ready record.
- Closeout receipt: `rawBeforeReceipt=96502415`, reserve and envelope unchanged, `pid15348Cause=UNRESOLVED`.

**Unknown, and not claimed:** the precise failing assertion. The candidate deliberately stores only the exception type (`System.Management.Automation.RuntimeException`) and a fixed failure category, so the stop could be the listener-ownership assertion, the loopback HTTP HEAD readiness contract (status/MIME/nosniff/CSP), or the bridge-completion wait. That ordering is an inference from the recorded artefacts, not proven.

Logging note: the console capture I appended to `browser104-v11-one-attempt-console.log` ended with a UTF-8 decoding artefact (`塅呉佃䕄ㄽ`) where the exit code should be. The authoritative outcome is the saved JSON above, not the log tail.

## Consequence

The one-shot output directory `evidence/2026-12-08-m2-1b-next-attempt/browser104-v11/` now exists, `profile\browser104-v11` is absent, and the candidate refuses reuse (`Candidate one-shot output directory exists; no retry`). No retry was attempted and no evidence was deleted. A further run requires a **new versioned candidate/run identity** under a fresh budget decision — it is not something to re-execute.

## Checks

| Item | Result |
| --- | --- |
| Ownership Verify (adapter v12) | **PASS**, exit 0 |
| One-attempt Run | **BLOCKED before Chrome**, exit 1 |
| Owned cleanup | **VERIFIED**, handles/pipes closed, 0 listeners |
| Chrome / extension load / grant / crypto | **NOT RUN** |
| Browser acceptance | **0/84 normal, 0/9 failure** |
| Product tests / lint / typecheck / build / database | **NOT RUN** (unchanged product code) |
| M2.1b / M2 / M1.4b | remain **incomplete** |

## Next recommended task

Bounded, no-Chrome diagnosis of the readiness-stage assertion: re-invoke the same static host path in an isolated non-browser control that captures a categorised reason for each of the three candidate assertions (listener ownership, HTTP readiness contract, bridge completion), with no new root, no Chrome and no budget growth. After that, a new versioned one-attempt candidate needs separate approval. Do not start M2.2.
