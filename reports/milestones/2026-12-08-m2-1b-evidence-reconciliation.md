# M2.1b missing temporary evidence reconciliation

Date: 2026-12-08 (Asia/Dhaka). Outcome: **budget reconciled; missing contents not recovered**. No browser, new run/root or fixture copy. Browser acceptance remains NOT RUN: 0/84 normal, 0/9 failure; handshake and lifecycle NOT RUN.

The previous launch stopped at a missing explicitly counted temporary output. Read-only searches of the exact Temp filename, saved ledger/dry-run records, current session checkpoints and session event records found that all three previously counted tool outputs are now absent. No cause or deletion actor is established. No missing file is counted as zero, and no historical file/report was rewritten.

## Verified recorded sizes

All paths below are under `C:\Users\sifat\AppData\Local\Temp`.

| Filename | Bytes charged | Evidence |
| --- | ---: | --- |
| `1796714136916-copilot-tool-output-8148-745957a5-b56a-44ff-b5a8-af478e2d218e.txt` | 313,672 | Saved session command `call_18a672e623e743bb88121699229ba911`, shell 746, exit 0: direct Get-Item length |
| `1796714254299-copilot-tool-output-8148-124f9370-cff7-4078-a785-ae20945dfa4a.txt` | 34,010 | Saved command `call_f379178ef83e47e3a3059c4cd5f28ed0`, shell 748, exit 0: both lengths sum to 347,682; subtract verified first size |
| `1796743849171-copilot-tool-output-8148-7bc2cd14-7002-40b0-aeca-988f465a7ea0.txt` | 25,446 | [Saved repair preflight](evidence/2026-12-08-m2-1b-next-attempt/repair-preflight-v1.json) and [previous receipt](evidence/2026-12-08-m2-1b-next-attempt/repair-budget-closeout-v1.json), including SHA-256 |

The first two results were read from `C:\Users\sifat\.copilot\session-state\03aea6ad-3a03-446d-af12-d2f2c3b78564\events.jsonl`. These are exact historical measurements, not estimates from rounded KB messages. Their contents and hashes were not recovered; the arithmetic proves their accounted size only.

A search command produced a new saved output, `1796746477968-copilot-tool-output-8148-125853f7-876e-453b-947e-43fb240e4105.txt`: **44,315 bytes**, SHA-256 `275719448381ebd709b68839b6743ad78025716ebf4de4263c2fc00aa37b8105`. It is also charged. Existing duplicates remain separately counted.

## Accounting and implementation

Before writes, the hash-verified scanner was adapted only in memory: preserve its traversal/exclusions, retain 347,682 bytes for its two absent explicit outputs, then add 25,446 historical bytes and 44,315 new output bytes. All other files were measured with the existing scan. Any other missing mandatory file still causes failure.

At 22:15:35 +06:00: scanner including historical two-file charge **93,195,752**; aggregate **93,265,513**. Add the unchanged **5,242,880-byte reserve** and **65,536-byte closeout allowance**: **98,573,929**, below **100,663,296** by **2,089,367 bytes**. This verified allowance covered the new helper, reports and receipt before writing them.

[Measure-Budget96-v3.ps1](evidence/2026-12-08-m2-1b-next-attempt/Measure-Budget96-v3.ps1) makes that reconciliation repeatable without editing either older scanner. It validates known file lengths/hashes if an output reappears; missing outputs retain their recorded charge. Its returned currentBytes already includes all four outputs: callers must not add them again. New unknown/missing paths are not silently accepted. The [new receipt](evidence/2026-12-08-m2-1b-next-attempt/reconciliation-budget-closeout-v1.json) records final measurement and its own allowance.

Actual commands: scoped file lookup and rg searches; bounded event-record extraction; SHA-256/length checks; in-memory accounting PASS. One overly large search result was saved automatically and counted above. No files deleted or reconstructed. No browser command, runtime cleanup, product change, M2.2, staging, commit or push. Main tests, lint, typecheck, build and database checks each **NOT RUN**. No new architecture decision.

Created: versioned accounting helper, this report and receipt. Updated: current status and latest-session. Historical failures and Git index remain preserved. Next task: use v3 accounting for any future authorized preflight, retain the missing-file charges and require fresh identity checks. This task does not open Chrome or retry the stopped launch.
