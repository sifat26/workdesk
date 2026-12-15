# M2.1b — route 2: the owned-console hash pin is stale; the v19 widening was the wrong fix

**Date:** 2026-12-10 (Asia/Dhaka). **Scope:** bounded, no-Chrome investigation to name *why* `Classify` rejected the owned member. **No browser attempt, no one-shot identity consumed** — both v19 leaves remain absent, and the v11/v18 evidence directories are untouched (12 files each).

## 1. What the probe measured

[Test-MemberShape-v22.ps1](evidence/2026-12-08-m2-1b-next-attempt/Test-MemberShape-v22.ps1) starts the real owned host through the real `WorkDeskRepairJob`, drives `Observe()` six times so `Track()` populates `Members`, then evaluates every `Classify` predicate in isolation. Result — [member-shape-v22.json](evidence/2026-12-08-m2-1b-next-attempt/member-shape-v22.json):

| PID | Parent | Image | Args | Branch | `AssignedBeforeResume` | Parent count |
| --- | --- | --- | --- | --- | --- | --- |
| 2936 | 16624 | `node.exe` | 2 | `helper` | `true` | 0 |
| 15528 | **2936** (the helper) | `conhost.exe` | 2 | `console` | `false` | 1 |

Cleanup **VERIFIED**, 0 listeners, listener frame at 329 ms.

So the earlier "member enumeration empty" was a timing artifact of my harness, not a property of the job: with six observe rounds the roster enumerates correctly.

## 2. The finding, and it overturns my own v19 fix

The owned console member reaches the console branch. Evaluating its sub-conditions:

| Console-branch condition | Result |
| --- | --- |
| Image is `C:\Windows\System32\conhost.exe` | ✅ |
| Exactly one parent, creation-ordered | ✅ (1) |
| Authenticode signature | ✅ `Valid`, `CN=Microsoft Windows, O=Microsoft Corporation, …` |
| argv looks like a console child (`0x4` present) | ✅ |
| **Image hash equals pinned `0afce92d…`** | ❌ **actual `64a39be6e0c45db821a6670a2f842b26ffb07f95134e97e61e88dc0c988f03b3`** |

The pinned hash does not match the binary on this machine. Verified directly on disk:

```
C:\Windows\System32\conhost.exe
  sha256      64a39be6e0c45db821a6670a2f842b26ffb07f95134e97e61e88dc0c988f03b3
  size        1,015,808
  fileVersion 10.0.26100.10248 (WinBuild.160101.0800)
  signature   Valid — CN=Microsoft Windows, O=Microsoft Corporation, …
  lastWrite   2026-12-09 21:13:37
  OS build    10.0.26300.0
```

The binary is genuinely Microsoft-signed and is **newer than the pin**: it was written 2026-12-09 21:13, after the pin was recorded. This is a stale constant in the harness, not an anomaly in the environment.

## 3. Why this makes the v19 widening wrong

In v19 I widened the console branch to the image check alone. That does **not** clear the block — it moves it one statement down, into the very next line of the same branch:

```powershell
if((Hash $member.Image) -cne '0afce92d925a7ef2ae27c088e9416c52c762979c9ceb8dfca46371afa8c6bd83'){throw 'Owned console image changed'}
```

That is another bare string throw → `RuntimeException` → the same `failureClass = script-runtime`, at the same stage. My recorded prediction that fix (2) "widens the branch and classifies the member" was therefore **incomplete**: the branch still terminates on the hash comparison.

The pin lives at line 56 of both `Browser.integrated-v6.ps1` (attested) and the derived `Classify.integrated-v19.ps1`. It is a single constant and is the actual root cause.

## 4. What this establishes, and what it does not

Established:

- The unmatched member is the **owned `conhost.exe`**, parented by the helper, correctly assigned… no: **not** assigned before resume (`false`), but parent-verified — which is why it needs the console branch at all.
- The console branch fails on **exactly one** condition: the image hash.
- The hash on disk is Microsoft-signed, current, and newer than the pin, so the pin is stale.
- The v19 widening is insufficient, and this is now known **before** spending an attempt.

Not established:

- Whether re-pinning the hash clears the whole block. It is the only *console-branch* failure, but Chrome, the extension load, the directory grant and the handshake are still unexercised, and the run could fail later for unrelated reasons.
- Whether the hash will drift again. A pin on a Windows system binary is inherently fragile: any Windows servicing update rewrites `conhost.exe`.

## 5. Revised fix (replacing v19's item 2)

1. **Re-pin** the console image hash to `64a39be6e0c45db821a6670a2f842b26ffb07f95134e97e61e88dc0c988f03b3`, and record the observed `fileVersion 10.0.26100.10248` and OS build alongside it so the next drift is obvious.
2. **Prefer identity over byte-equality** for this member: the signature check already proves `CN=Microsoft Windows`, and the parent/count check proves ownership. Requiring an exact hash of a servicing-updated OS binary adds fragility without adding assurance that the signature does not already provide. Keeping the hash as a *recorded observation* rather than a *hard gate* is the better trade.
3. Keep the v19 unmatched-member diagnostic (item 1) — it is still correct and is what made this finding legible.

Items 1 and 2 change a security-relevant check, so they need explicit owner approval before implementation. Item 2 in particular relaxes a hard gate, so I am not applying it unilaterally.

## 6. Checks

| Item | Result |
| --- | --- |
| Member-shape probe (v22) | 2 members, branches `helper` + `console`, cleanup VERIFIED |
| Console hash vs pin | **mismatch** — actual `64a39be6…`, pinned `0afce92d…` |
| On-disk `conhost.exe` signature | **Valid**, `CN=Microsoft Windows` |
| `conhost.exe` fileVersion / OS build | 10.0.26100.10248 / 10.0.26300.0 |
| Browser attempt | **NOT RUN** |
| One-shot leaves after probe | both absent — nothing consumed |
| Chrome / extension / grant / handshake / crypto | **NOT RUN** |
| Product tests / lint / typecheck / build / database | **NOT RUN** |
| v11 / v18 evidence | untouched (12 files each) |

## 7. Decision required

Approve the revised fix (re-pin, and demote the hash to a recorded observation while keeping signature + parent checks), or keep the hash as a hard gate and accept that every Windows servicing update will re-break the run. Only then build v20 and hold at Verify. Do not start M2.2.
