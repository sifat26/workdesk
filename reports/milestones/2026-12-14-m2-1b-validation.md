# M2.1b offline Run validation, 2026-12-14

The [v42 validator](evidence/2026-12-08-m2-1b-next-attempt/validation-v42-20261214-a1/Validation-v42.cs) independently checks the [v41 result](2026-12-14-m2-1b-result.md) and a [v36 receipt](2026-12-13-m2-1b-terminal-protocol.md) for RUN with BOUND result only. It accepts stable byte arrays and caller-supplied observations. Only the test script uses the pinned v41 encoder. The historical v39 reader remains unchanged.

The reader checks exact ASCII syntax, field order, ranges, attempt, provisional work and one final LF. The longest combination uses primary-failure, VERIFIED, maximum counts and false flags, totaling 438 bytes. It reconstructs the receipt with exact result length and SHA-256, final cleanup, exit, decision and raw measurement. Funding reserves 5,242,880 bytes plus outstanding child allocation (0 to 2,780,164) and one 4,096-byte receipt within 109,051,904 bytes.

Final OK contradicts a reported cleanup failure or a started browser without verified cleanup and closed handles. The prototype conservatively requires zero secondary failures for PARTIAL, in addition to provisional PARTIAL, OK and exit 2. This choice keeps secondary failures visible even when cleanup reports success. A consistent BLOCKED receipt denies acceptance. Contradictions return Invalid. No branch grants PASS.

## Verification

Ran `powershell.exe -NoProfile -File` with [Test-Validation-v42.ps1](evidence/2026-12-08-m2-1b-next-attempt/validation-v42-20261214-a1/Test-Validation-v42.ps1) and `Test-Result-v41.ps1`. Standalone C# compiled via Add-Type. The [v42 results](evidence/2026-12-08-m2-1b-next-attempt/validation-v42-20261214-a1/tests-v42.json) cover 50 decisions, 445 schema checks, 9 bindings, 497 receipt mutations and 20 limits. All 1,021 passed after adding six cases for cleanup labels and funding. All 574 v41 checks reproduced the stored output. A changed valid event count fails with the old digest and succeeds with a matching new receipt. This demonstrates why the observations still require independent verification.

`git log`, `git --no-optional-locks status --porcelain=v1`, `git --no-optional-locks diff --check`, Get-FileHash and the pinned Measure33 support the [preservation receipt](evidence/2026-12-08-m2-1b-next-attempt/validation-v42-20261214-a1/preservation-v42.json). Measurements are sequential. Changes are limited to this report, the four linked evidence files, [status](../../docs/CURRENT_STATUS.md) and [handoff](../latest-session.md). No deletions.

Product tests, lint, typecheck, build, database and browser checks were NOT RUN. No candidate execution or integration. M2.1b remains PARTIAL with 0/84 normal and 0/9 failure browser cases. Runtime remains disabled. Isolation, sender identity, stable readback and durable publication remain unproved. Next, test the v38 acknowledgment reader and v42 validator together offline, including missing acknowledgment, mismatched attempts and contradictory decisions.
