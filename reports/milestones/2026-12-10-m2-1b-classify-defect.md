# M2.1b — route 1 (fix by inspection): the `host-start` block is `Classify`'s unmatched-member throw

**Date:** 2026-12-10 (Asia/Dhaka). **Scope:** resolve the v18 `host-start` failure by inspection and bounded no-Chrome controls. **No browser attempt was made, no one-shot identity was consumed.** The v11 and v18 evidence directories were not written to.

## 1. What the AST proved first

[Inspect-LaunchCall-v19.ps1](evidence/2026-12-08-m2-1b-next-attempt/Inspect-LaunchCall-v19.ps1) and [Inspect-Throws-v19.ps1](evidence/2026-12-08-m2-1b-next-attempt/Inspect-Throws-v19.ps1) parse `Browser104-v18.ps1` and report structure only — no capability, environment value or statement text.

| Finding | Value |
| --- | --- |
| Parse errors | 0 |
| `WorkDeskRepairJob.Start` overloads | exactly **1** — `(String, String, String, String[])` |
| Launch call at line 140 | `CommandExpressionAst`, 4 arguments, **0 scriptblock arguments**, length 106 |
| Readiness guard text | located in a `ThrowStatementAst` (45 chars) inside a `WhileStatementAst` (192 chars) on line 142 |
| `Mark 'listener-frame-read'` | line 143 — **never reached** in the run |

So the console rendering of line 140 that suggested a trailing callback was a display artifact: `Start` takes no callback, and the guard is a separate wait-loop statement. The first exit-check in the run happened at 97 ms with the host still inside its own startup window.

## 2. The exit-guard hypothesis is refuted

[Test-HostStart-v20b.ps1](evidence/2026-12-08-m2-1b-next-attempt/Test-HostStart-v20b.ps1) starts the real owned host through the real `WorkDeskRepairJob`, with clones placed **beside** the real wrapper so sibling imports resolve and a throwaway temp session so no stop file interferes.

| Measurement | Value |
| --- | --- |
| Listener frame on stdout | **206 ms** |
| Host alive at budget end | **yes, 15,011 ms** |
| stderr | empty |
| stdout | 123 bytes |
| Cleanup | VERIFIED, 0 listeners |

The host does **not** exit before readiness. The guard `Selected host exited before readiness` is therefore not the thrower.

### Correction on an earlier measurement

A first attempt at this harness copied `Host.browser104-v18.mjs` into a temp directory. The wrapper resolves `Host.control-v9.mjs`, `ControlTransport-v9.mjs` and the identity module relative to **its own file**, so that copy died with `ENOENT` and exit code 1. That result was a harness artifact and is withdrawn — it never described candidate behaviour. The clones now live beside the real host.

## 3. What remains in the window, and the evidence naming it

Between `Mark 'host-start'` and `Mark 'listener-frame-read'` the candidate runs `Observe`, whose body ends with `Classify`. `Classify` (from `Browser.integrated-v6.ps1`) iterates `$job.Members` and ends with:

```powershell
} else { throw ('Unidentified owned native member: '+($member | ConvertTo-Json -Compress)) }
```

That is a **bare string throw** → `System.Management.Automation.RuntimeException` → the observed `failureClass = script-runtime`. It is the only statement in that window that can produce exactly this class.

The v18 result corroborates it from retained evidence: its `identities` array records

- PID **11976** → `declared-loopback-static-helper` (matched its branch)
- PID **8896** → **`unclassified`**

11976 was classified, so iteration reached 8896 afterwards and stopped there. A member that is still `unclassified` at cleanup is precisely the signature of `Classify` throwing before it could assign a role. Two independent runs (v11: 7496 + 20796; v18: 11976 + 8896) show the same shape.

## 4. Why the branch missed — not yet proven

`Classify`'s console branch requires all of:

- `$member.Image -ieq 'C:\Windows\System32\conhost.exe'`
- `$member.CommandLine` matching `(?i)^\\\?\\\C:\Windows\system32\conhost\.exe (0x4|0xffffffff -ForceV1)$`
- a matching SHA-256 of the image, a valid Authenticode signature from `CN=Microsoft Windows,*`, and exactly one parent

[Test-ClassifyMember-v21.ps1](evidence/2026-12-08-m2-1b-next-attempt/Test-ClassifyMember-v21.ps1) attempted to read each member's branch, `AssignedBeforeResume`, conhost shape, command-line match and hash. It confirmed the listener frame at 204 ms and clean cleanup, but **`$job.Members` enumerated empty** in that harness, so member 8896's image and argv were not captured. **The specific reason the conhost branch rejected 8896 is therefore unproven**, and I am not going to invent it.

## 5. Status of the four assertions for this window

| Assertion | Status |
| --- | --- |
| Host exits before readiness | **REFUTED** (alive ≥ 15 s, frame at 206 ms) |
| Listener frame delivered | **CONFIRMED** (123 bytes, 45-byte JSON, no BOM) |
| `/page.html`, bootstrap route, deadline machine | **PASS** (v15/v16/v17 controls) |
| `Classify` rejects an owned member with a bare string throw | **HIGH CONFIDENCE** — only such statement in the window, corroborated by retained `Role: unclassified` |

## 6. Fix specification (for a v19 candidate, not built here)

1. **Replace the bare string throw** in `Classify`'s `else` with a categorised diagnostic that records the member's pid, image base name, argv count and whether `AssignedBeforeResume` was set — **without** echoing the command line — then throws a fixed category. This makes a recurrence diagnosable without another opaque attempt.
2. **Widen the console branch** to match the form actually observed, and treat an unmatched *owned* member as a classified `unrecognised-owned-member` role rather than a hard failure, provided it still passes creation-parent and image-hash checks.
3. **Sub-divide the wait window** with marks (`observe-callback`, `classify-enter`, `classify-member-n`, `classify-exit`) so the next attempt localises the statement rather than the window.

Items 1 and 2 change candidate behaviour and must be reviewed before any run; item 3 is diagnostics only.

## 7. Checks

| Item | Result |
| --- | --- |
| AST structural inspection | 0 parse errors; `Start` has one 4-parameter overload; guard is a separate statement |
| Host-start reproduction (v20b) | frame 206 ms, alive 15,011 ms, stderr empty, cleanup VERIFIED |
| Member classification probe (v21) | frame 204 ms, cleanup VERIFIED, **member enumeration empty — inconclusive** |
| Chrome / extension / grant / handshake / crypto | **NOT RUN** |
| Browser acceptance | **0/84 normal, 0/9 failure** |
| Product tests / lint / typecheck / build / database | **NOT RUN** (product code unchanged) |
| v11 and v18 one-shot directories | untouched (12 files each) |

## 8. Next step

Build the **v19 candidate** applying fix items 1–3 under a fresh one-shot identity and budget decision, then review before execution. Do not start M2.2.
