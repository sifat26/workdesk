# M2.1b guarded candidate review

Date: 2026-12-08, 22:45 +06:00. Outcome: **BLOCKED at static integration review**. No Browser Verify/Run or Chrome execution, no retry, new run/root or fixture change.

The user authorized conditional browser continuation only if review, preflight and budget passed. Current v3 accounting passes: **93,362,764 raw bytes**, including **373,128 bytes charged from recorded missing-file sizes; contents not recovered**. With 5,242,880 reserved and 65,536 closeout allowance, projected total is **98,671,180**, below the 100,663,296 cap. No scope or limit changed.

Read the actual [guarded candidate](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Browser.host-fixed-review-v2.ps1), its call sites, [fix attestation](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/host-fix-v1.json), existing manifest/control state and budget source. All attested candidate source SHA-256 values match. Run ID/root/profile identify the existing `0af24d4f-aa30-4657-bfc1-134a9784efbf` disposable run. Host uses server.fixed-v1.mjs and host-runtime-v2 listener path. The readiness assertion is before readiness acknowledgment/Chrome startup. The prior helper-only HTTP PASS remains historical, not rerun.

## Failed integration checks

1. The candidate explicitly refuses when browser-one-attempt-v1-result.json exists. That historical failure result exists. The candidate also retains the old command IDs and CreateNew verify/ready/result filenames, so removing only the guard would not make continuation valid or preservation-safe.
2. The candidate requires request/armed/completed files to be empty. Existing armed.json is **139 bytes**, the exact saved sequence-1 host-initial-ready acknowledgment. Its verifier still checks the original empty-file inventory. That is explained prior runtime state, not unexplained tampering, but it fails this candidate's current prerequisites. No file was cleared or baseline regenerated.
3. New fixed host, asset list and readiness script are attested on disk, but the candidate's runtime read-lease/hash guards do not include them. The readiness script is dot-sourced before the existing guard/structured runtime block. One-time review hashes do not replace runtime protection.

The first failed review gate stops execution under the user's instruction. No attempt was made to bypass guards, overwrite old results, reset control files or silently integrate another runtime variant. This is a static review failure, not a fabricated saved Browser Verify failure.

## Commands, preservation and next task

Actual checks: bounded source reads/search; SHA-256 comparison for every host-fix attestation source; manifest/control/result existence inspection; hash-verified Measure-Budget96-v3.ps1 with 5 MiB reserve plus 64 KiB report allowance; Git index hash. All source identities and budget pass; integration checks fail as above. Git index unchanged: `788a22da26aa32428700868be92cf8a8acf167a00cfc18c400fb107dab7acbdf`.

Browser/native runtime preflight, HTTP readiness rerun, Chrome, permission, native handshake, crypto and lifecycle: **NOT RUN**. Browser count remains **0/84 normal / 0/9 failure**. Main tests, lint, typecheck, build and database: each **NOT RUN**. Runtime cleanup: NOT RUN because this review started no runtime. Historical cleanup results remain unchanged.

Created this review report; updated current status and latest-session only. Original helpers, fixture, manifest, historical results and roots unchanged. No source/dependency/schema/CI/product changes, staging, commits, pushes, deletion or M2.2.

Next task: explicitly scoped versioned integration for the same run that preserves old one-shot outputs and explains retained control state, adds runtime source guards for new companions, and passes fresh ownership/inventory/readiness checks before Chrome. Do not treat this recommendation as authorization to bypass a failed gate.
