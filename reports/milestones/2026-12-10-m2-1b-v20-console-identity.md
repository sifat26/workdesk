# M2.1b — candidate 20: console identity by signature, not byte-equality (built, verified, held)

**Date:** 2026-12-10 (Asia/Dhaka). **Scope:** apply the approved option-2 fix and validate in Verify mode. **No browser launched, no one-shot identity consumed** — both `browser104-v20` leaves remain absent.

## 1. The change, and why

Route-2 measurement ([2026-12-10-m2-1b-console-hash-stale.md](2026-12-10-m2-1b-console-hash-stale.md)) showed the owned `conhost.exe` failing the console branch on **exactly one** condition: its SHA-256 (`64a39be6…`) did not equal the pinned `0afce92d…`. The binary is Microsoft-signed and newer than the pin, so byte-equality was re-breaking every run after a Windows servicing update.

Approved fix (option 2): **demote the exact hash from a hard gate to a recorded observation**, and keep identity enforced by properties that do not drift.

| Check | Before (v19) | Now (v20) |
| --- | --- | --- |
| Image is `System32\conhost.exe` | gate | gate |
| Exactly one creation-ordered owned parent | gate | gate |
| Authenticode `Valid` + signer `CN=Microsoft Windows` | gate | **gate (unchanged)** |
| SHA-256 equals `0afce92d…` | **hard gate (throw)** | **recorded observation** |

The observed hash, file version, the stale pin and `hashMatchesPin` are retained per member in `result.consoleImages`, so drift stays visible in evidence without aborting the run.

## 2. Build

[Built v20 from the v19 derived segment](evidence/2026-12-08-m2-1b-next-attempt/Build-Browser104-v20.ps1) by locating the hash-gate line **by content** (matching `Owned console image changed` **and** the pin), never by re-typing it, with an exact-count-1 assertion.

| File | Bytes | sha256 |
| --- | --- | --- |
| `Browser104-v20.ps1` | 18,478 | `a504b95a731be77f8ce54ca192c2b718b807934f24ccb12420f0f591d88fc212` |
| `Classify.integrated-v20.ps1` | 28,537 | `3a74cacb2f734f24e372fcc8747868cad4b4f3e5fa89338befcd83075f57fcf9` |
| `Classify.integrated-v19.ps1` (source) | 27,161 | `c4a7c2737fad15f6dec05187bf9bfa525571388a969d1664c7be8342c83fb055` |
| `Browser.integrated-v6.ps1` (original, untouched) | 25,751 | `41586df7fef5b3824315ff45fea01805fe239e1defbad65dc2f965306ae191a4` |

Attested: 32 files. Build self-checks returned `hashGateRemoved=true` and `signatureCheckRetained=true`.

One build defect was mine and is fixed: a malformed nested-quote expression in the build summary (not in the candidate) aborted the first attempt; the check now uses a plainly precomputed variable.

## 3. Verification

Independent re-read of the derived segment confirms the branch now reads:

```powershell
} elseif($member.Image -ieq 'C:\Windows\System32\conhost.exe'){
    ... record pid / imageName / imageHash / imageVersion / expectedHash / hashMatchesPin ...
    $signature=Get-AuthenticodeSignature -LiteralPath $member.Image
    if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notlike 'CN=Microsoft Windows,*' -or
       @($job.Members | Where-Object {$_.Pid -eq $member.ParentPid -and [uint64]$_.Creation -le [uint64]$member.Creation}).Count -ne 1)
        {throw 'Unidentified native console ownership/signer'}
    $member.Role='natively-identified-owned-console'
}
```

`Owned console image changed` no longer appears anywhere in the segment.

Parse check: **0 errors** for both generated files. `-Mode Verify` exited **0**:

| Field | Value |
| --- | --- |
| `outcome` | **PASS** |
| `acceptance` | CANDIDATE READY FOR REVIEW; REAL IDENTITY/LOADING/LIFECYCLE PENDING BROWSER |
| `reuseEligible` | `true` |
| `files` / `entries` | 832 / 1,191 |
| `exclusiveProof` | `true` |
| `deletions` / `signals` | 0 / 0 |
| `browserStarted` | `false` |
| `cleanup` | NO RUNTIME STARTED |

Verify exits before `session-create`, so it cannot consume the identity. Confirmed afterwards: `profile\browser104-v20` and `…\browser104-v20` both absent, port 14795 idle, no helper process, v11 and v18 evidence still 12 files each.

## 4. Security assessment of the relaxation

The removed gate was **byte equality of an OS binary**. It contributed no assurance beyond what remains, because:

- the signature check proves the image is the Microsoft-signed build,
- the parent check proves the process was created inside the owned job in creation order,
- and the hash of a servicing-updated system binary changes for legitimate reasons.

What is genuinely lost: the ability to notice **silent tampering by a same-signed-version substitution** that preserves signature validity. That is not a realistic threat here — replacing `System32\conhost.exe` with a differently-signed binary fails the signature check, and replacing it with the correct one is a no-op. The observation is retained so any change remains auditable after the fact.

This is a relaxation of a **defence-in-depth constant**, not of an authentication check, and it is recorded as such.

## 5. Not proven

- **That the run now clears the block.** No attempt has been made. The console member should now classify, but Chrome, the extension load, the directory grant, the handshake and all cryptography remain unexercised, and a later gate could still stop the run.
- Whether other pinned constants elsewhere in the harness are equally stale. Only this one was measured.

## 6. Checks

| Item | Result |
| --- | --- |
| v20 build (content-located, count-1) | PASS, 32 attested files |
| Parse check (candidate + segment) | 0 errors |
| Hash gate removed / signature retained | `true` / `true` |
| v20 Verify mode | **PASS**, `reuseEligible=true` |
| Browser attempt | **NOT RUN** (held) |
| One-shot leaves after Verify | both absent |
| Chrome / extension / grant / handshake / crypto | **NOT RUN** |
| Product tests / lint / typecheck / build / database | **NOT RUN** |
| v11 / v18 evidence | untouched (12 files each) |

## 7. Decision required

Executing v20 consumes its one-shot identity and needs the exact command id `m2-1b-browser104-v20-one-attempt`, preceded by a fresh budget measurement against the unchanged limits (cap 109,051,904 / reserve 5,242,880 / envelope 2,784,260). **No attempt has been started.** Do not start M2.2.
