# M2.1b — candidate 19 built and verified; held at the review gate (no attempt consumed)

**Date:** 2026-12-10 (Asia/Dhaka). **Scope:** build candidate 19 with the three approved fixes and validate it in Verify mode only. **No browser was launched, no attempt was consumed** — both one-shot leaves remain absent.

## 1. The three fixes, as implemented

Route-1 inspection named the `host-start` thrower as `Classify`'s unmatched-owned-member branch — a bare string throw producing `failureClass = script-runtime`, corroborated by PID 8896 remaining `Role: unclassified` in the v18 result.

| # | Fix | Where |
| --- | --- | --- |
| 1 | Unmatched member no longer throws a bare string. It records bounded structure (pid, parentPid, image leaf name, image hash, argument count, up to four `--` flag arguments, command-line **length only**, `AssignedBeforeResume`) and then decides by ownership: an owned, creation-verified member gets `Role = 'unrecognised-owned-member'`; only an unowned shape aborts | derived segment, replacing the original `else` at line 60 |
| 2 | Owned-console branch widened from `image -ieq conhost.exe -and CommandLine -match '…(0x4\|0xffffffff -ForceV1)$'` to the image check alone, with the hash/signature/parent checks retained | derived segment, replacing line 55 |
| 3 | The retained structure is surfaced into the result file as `unmatchedMembers` before the listener frame is read, so a recurrence is reviewable rather than opaque | candidate, after `Mark 'listener-frame-read'` |

**No command line, argv text or capability is persisted.** `commandLineChars` is a length; `flagArguments` keeps only `--`-prefixed switches, capped at four.

## 2. Why a derived segment instead of editing the shared file

`Browser.integrated-v6.ps1` is a retained, attested artifact (sha256 `41586df7…`). Fixes 1 and 2 live in the `Cases`/`Classify` segment that the candidate splices at run time from it. Rather than mutate that file, the build emits `Classify.integrated-v19.ps1` and points the candidate's splice at it. The original stays byte-identical and the derivation is recorded in the attestation.

| File | Bytes | sha256 |
| --- | --- | --- |
| `Browser104-v19.ps1` | 18,328 | `8e63bc7405e214f15719edb64a01f85cdb19683478dfd770ccd79f8d699a2522` |
| `Classify.integrated-v19.ps1` | 27,161 | `c4a7c2737fad15f6dec05187bf9bfa525571388a969d1664c7be8342c83fb055` |
| `Browser.integrated-v6.ps1` (unchanged) | 25,751 | `41586df7fef5b3824315ff45fea01805fe239e1defbad65dc2f965306ae191a4` |

## 3. Build integrity

Every substitution asserts an exact occurrence count of 1, so drift aborts the build instead of silently producing a different candidate. Two build defects were caught and fixed during this session, both mine:

- The console-branch literal was re-typed with incorrect backslash nesting and matched **0** times. The build now derives the exact source lines from the file bytes (`ReadAllLines`) rather than re-typing nested regex text.
- Relative paths passed to `[IO.File]::ReadAllLines` resolve against the process directory, not PowerShell's location, which produced a spurious `FileNotFoundException` in a verification step.

Segment diff confirms exactly the two intended edits at original lines 55 and 60; the file grows 232 → 255 lines.

Parse check: **0 errors** for both generated files.

## 4. Verify result

`Browser104-v19.ps1 -Mode Verify` exited **0**:

| Field | Value |
| --- | --- |
| `outcome` | **PASS** |
| `acceptance` | CANDIDATE READY FOR REVIEW; REAL IDENTITY/LOADING/LIFECYCLE PENDING BROWSER |
| `reuseEligible` | `true` |
| `files` / `entries` | 832 / **1,191** |
| `exclusiveProof` | `true` |
| `deletions` / `signals` | 0 / 0 |
| `browserStarted` | `false` |
| `cleanup` | NO RUNTIME STARTED |

Verify exits before `session-create`, so it cannot consume the one-shot identity. Confirmed after the run: `profile\browser104-v19` **absent**, `…\browser104-v19` **absent**, port 14795 idle, no helper process.

## 5. What is still unproven

- **Whether the fix actually clears the block.** No attempt has been made. The classified role may let the run proceed to Chrome, or the member may still be rejected at a later gate.
- **Why the conhost branch rejected the member in the first place** — unproven, and now less important: an owned member is classified rather than fatal, and the retained structure will show its image leaf name and hash on the next attempt.
- Chrome, extension load, directory grant, handshake and all cryptography remain **NOT RUN**.
- Nothing here proves M2.1b acceptance. Browser acceptance is still **0/84 normal, 0/9 failure**.

## 6. Checks

| Item | Result |
| --- | --- |
| v19 build (exact-count substitutions) | PASS, 32 attested files |
| Parse check (candidate + derived segment) | 0 errors |
| Segment derivation diff | exactly 2 intended edits |
| v19 Verify mode | **PASS**, `reuseEligible=true` |
| Browser attempt | **NOT RUN** (held at review gate) |
| One-shot leaves after Verify | both absent — nothing consumed |
| Chrome / extension / grant / handshake / crypto | **NOT RUN** |
| Product tests / lint / typecheck / build / database | **NOT RUN** (product code unchanged) |
| v11 / v18 evidence directories | untouched (12 files each) |

## 7. Decision required

The candidate is ready and funded under the unchanged limits (cap 109,051,904 / reserve 5,242,880 / envelope 2,784,260; last measured raw 96,746,019, total 104,773,159, headroom 4,278,745). Executing it consumes the v19 one-shot identity and requires the exact command id `m2-1b-browser104-v19-one-attempt`, preceded by a fresh budget measurement.

**No attempt has been started.** Do not start M2.2.
