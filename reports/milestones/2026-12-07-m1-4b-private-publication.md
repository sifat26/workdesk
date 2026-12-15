# M1.4b - Private publication and hosted execution gate

**Local date:** 2026-12-07 (UTC+06:00); preflight began 2026-12-06 locally.  
**Outcome:** **BLOCKED at hosted acceptance; publication COMPLETE.** Approved repository implementation/Windows validation remain accepted. Actual Linux execution and hosted quality/database/cleanup acceptance are **NOT RUN**; M1.4b and overall M1 remain incomplete. M2 was not started.

## Published repository and immutable evidence boundary

| Item | Verified result |
| --- | --- |
| Repository | [sifat26/workdesk](https://github.com/sifat26/workdesk), ID **1486114470** |
| Visibility | **PRIVATE**, authenticated UI/API verified before upload |
| Origin | `https://github.com/sifat26/workdesk.git`, matching fetch/push URL |
| Branch/history | `main`, sole initial/root commit; tracks `origin/main` |
| Published SHA | **5b462263326ad50f54c37ecc8fc1057a9510d309** |
| Commit date | **2026-12-06T20:03:18Z** / 2026-12-07 02:03:18 UTC+06:00 |
| Commit message | `chore: initialize WorkDesk development and backend foundation` |
| Author/committer | Approved **Tanvir Ahmmed Sifat** identity, supplied per command/process; no global configuration change |
| Co-author trailer | `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>` |
| Committed content | Exact **97 reviewed paths / 10,927 insertions**, no source/document content edits before commit |
| Push | One normal `git push --set-upstream origin main`, exit **0** |
| Ref verification | Local main, origin/main and remote main matched the exact published SHA |
| Immediate local state | Clean index/worktree after publication; later documentation below is unstaged/unpushed |
| CI-tested SHA | **None**; published SHA has no observed Actions run |
| CI run URL/ID | **None**; [Actions page](https://github.com/sifat26/workdesk/actions), API reports zero runs |

The user supplied actual identity inputs, approved reuse of the empty lowercase target and separately approved its required private visibility. The user made it private manually while empty; authenticated UI/API independently confirmed visibility/owner/name before any upload. Existing authenticated Git/GCM was used for Git and authenticated GitHub routes for repository metadata. No tokens/passwords were requested, printed or extracted from another application. No GitHub CLI/software was installed, global Git identity changed or signing setting disabled. No generated README/license/gitignore commit, unrelated setting change or public upload occurred.

## Preservation, exact publication set and content review

Preflight read the mandatory durable context, accepted M1.4b report and full proposal/inventory, actual manifests, strict settings, harness/process tests and CI. The pre-publication repository was unborn main with empty index/no remotes; existing files, including untracked work, were preserved. A task-specific session-only snapshot captured **97 files / 769,326 raw bytes**, raw SHA-256, filtered Git blob IDs and original Git config/HEAD. Restoration never depended on HEAD. The snapshot/helper/evidence files were excluded from publication.

The complete committed inventory is the exact unchanged [97-path accepted list](2026-12-06-m1-4b-portable-harness-ci.md#exact-proposed-initial-publication-inventory). An independent set/blob verifier reconciled every path/mode/filtered blob before staging, after staging and in the root commit, and raw hashes confirmed no content rewrite. Only those explicit paths were staged; no blanket add was used. Commit verification also checked sole-root history, main, approved author/committer/trailer and a clean tree. No extra/untracked path was committed.

Scoped content review inspected the intended regular text files and excluded private environments, credentials/keys, dependencies, builds/test output, caches/logs, operating-system/Docker data, Git internals and Copilot/Codex session artifacts. **18 URL-userinfo candidates** were classified as **2 generated child-environment references / 16 known synthetic negative or loopback fixtures**, with **0 unresolved candidates**. Candidate values were not printed. Only the placeholder environment example was included. This is a scoped publication review, not a complete security audit or secret-detection guarantee.

The first post-staging verifier failed because raw `git diff --cached --check` returned **2** on existing Markdown whitespace. A session-only correction classified the warnings without editing project files: all **47** were Markdown lines ending in exactly two spaces after a nonspace, and each diagnostic's added line matched its unchanged baseline line. No other diagnostic was accepted. The rerun passed exact inventory/blob/raw-hash/content verification. The Git whitespace command itself remains **exit 2**, not reported as exit 0. There was no application/workflow/test fix.

## Actual hosted observation and blocker

GitHub exposes active [workflow CI](../../.github/workflows/ci.yml), ID **443335531**, created/updated **2026-12-07T02:03:58+06:00**. Repository/workflow run queries with push/main filters and without filters returned **total_count: 0**. No run matching the published SHA, run ID, job, log or artifact exists in observed evidence.

Native Chrome navigation was interrupted by physical user input twice and was not bypassed. The user then opened the Actions page manually and reported the banner. A fresh authenticated native UI observation independently confirmed:

> GitHub Actions is currently disabled for your account. Please reach out to GitHub Support for assistance.

The final Actions API query still reported **0 runs**. This is an **account-level execution gate**, not an observed runner/workflow/application/ownership-cleanup failure. GitHub's underlying reason is unknown. The adjacent feedback survey and installation-token format announcement do not explain the gate or justify credential/toolchain changes. No support message, token/account/repository setting change, duplicate manual run, second commit or second push was performed.

**Job conclusions:** `quality` / **Quality checks**: **NOT RUN**; dependent `database` / **Disposable PostgreSQL acceptance**: **NOT RUN**. No runner OS/architecture, command exit, test count, skip, cache use, deadline, image or closure result can be inferred. Workflow activation, published YAML, accepted Windows checks and a Linux PostgreSQL container do not establish hosted Linux acceptance.

## Commands and actual publication results

The publication helper and its evidence live only in the session, outside the repository. Basenames below identify those executed helper modes, not a new repository tool or published artifact.

| Command/check actually executed | Actual result |
| --- | --- |
| Read-only Git branch/history/status/index/remotes and project inventory inspection | Expected unborn-main/empty-index/no-remote baseline; later clean tracked main/origin/main verified |
| Session-only `m1-hosted-publication.mjs` capture/verify/review modes | Independent restorable snapshot, exact 97-file set and scoped content review recorded; zero unresolved candidates |
| `node m1-hosted-publication.mjs stage` | **Exit 0**; explicit reviewed 97 paths staged |
| Initial `node m1-hosted-publication.mjs staged` | **Exit 1**; underlying staged whitespace check exit **2**, existing Markdown hard breaks; staging preserved |
| `git diff --cached --check` | **Exit 2**, exactly 47 classified existing Markdown hard breaks; no other warning accepted |
| Corrected session-only `node m1-hosted-publication.mjs staged` and staged stat | **Exit 0**; exact modes/blobs/raw hashes/content pass; 97 files / 10,927 insertions |
| Initial `git commit` with approved per-command identity and required message/trailer | **Exit 0**; SHA recorded above, signing settings preserved |
| `node m1-hosted-publication.mjs committed` | **Exit 0**; exact 97-blob root tree, approved identity/trailer, sole root commit and clean worktree |
| `git remote add origin https://github.com/sifat26/workdesk.git` and URL verification | **Exit 0**; no prior remote; only approved origin added |
| Noninteractive `git ls-remote origin` immediately before push | **Exit 0**, no refs; private/owner/name also verified by GitHub metadata |
| `git push --set-upstream origin main` | **Exit 0**, executed once; new main/upstream |
| Post-push `git ls-remote origin refs/heads/main`, local SHA and status verification | **Exit 0**; exact local/remote SHA, clean main tracking origin/main |
| Authenticated GitHub commit/workflow/run reads | Published SHA independently confirmed; CI active; zero runs, no job/log evidence |
| Authenticated native Actions observation | Account-disabled banner confirmed; read-only observation after user opened the page |
| Session-only `node m1-hosted-handoff.mjs` | **Exit 0**; independent baseline/raw hashes, exact published tree, append-only decisions, six-document readback/local links and local Git-state verification pass |

No automated repository creation succeeded before the user's manual target creation/reuse approval. No force push/history rewrite, branch protection/visibility change by this task after private verification, extra remote, secret creation or deployment occurred. The one-push authorization is consumed.

## Validation categories and evidence limits

No application, harness, workflow, dependency, lockfile, toolchain, compiler or SQL content was changed during this publication task. New repository edits are Markdown handoff records only; no application validation was rerun. The accepted Windows report is preserved as historical evidence.

| Category | Current publication / hosted result | Accepted 2026-12-06 Windows result, not rerun |
| --- | --- | --- |
| `pnpm install --frozen-lockfile --ignore-scripts` | **NOT RUN** | PASS, exit 0, existing workspace; not clean installation |
| `pnpm format:check` | **NOT RUN** | PASS, exit 0; configured command excludes Markdown |
| `pnpm lint` | **NOT RUN** | PASS, exit 0 |
| `pnpm typecheck` | **NOT RUN** | PASS, exit 0; 2/3 workspace tasks cached |
| `pnpm build` | **NOT RUN** | PASS, exit 0; 1/2 tasks cached |
| `pnpm exec turbo run test --force` | **NOT RUN** | PASS, exit 0; configuration **4**, API **44 registered / 41 pass / 3 Linux-only skips**, four tasks / zero cached |
| `pnpm test:db:local` | **NOT RUN** | PASS, exit 0; **28/28 = 12 pg + 8 synthetic migration + 8 product**; compilation/tests/harness uncached, prerequisite builds 2/2 cached |
| Four cleanup modes / five owned projects | **NOT RUN** | PASS; verified child/backend/socket closure and final **0 containers / 0 networks / 0 volumes** owned by those runs |
| Actual Linux cases / hosted quality/database | **BLOCKED / NOT RUN** | Windows-only applicability does not prove Linux behavior |
| Documentation readback/local links/preservation | **PASS, exit 0**; 107 local links / 4 heading fragments across six documents; independent preservation and Git checks below | Historical Windows document checks are not this task's result |

This task created no database/container/network/volume, test child or long-lived helper. It makes no fresh Docker inventory or hosted zero-resource claim. Prior Windows cleanup evidence remains in [the accepted report](2026-12-06-m1-4b-portable-harness-ci.md). Actual hosted commands, exits, counts, cache and cleanup remain unavailable.

## Complete later local file inventory

These edits were made **after** the published SHA, are **unstaged/unpushed**, and are not CI-tested. The remote commit retains the original 97-file reviewed state, including its historical publication-pending wording.

Modified (**5**):

1. [Current status](../../docs/CURRENT_STATUS.md): record private publication/account gate and distinguish current from historical Windows results.
2. [Decision log](../../docs/DECISIONS.md): append ADR-018; preserve all previous bytes/decisions.
3. [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md): publication checkbox complete; Linux/hosted checkboxes remain open and blocked.
4. [Roadmap](../../docs/IMPLEMENTATION_ROADMAP.md): publication outcome and remaining execution gate; M1 remains open.
5. [Latest session](../latest-session.md): replace the rolling handoff with current publication/blocker evidence; the earlier dated report remains intact.

Created (**1**): [this dated execution report](2026-12-07-m1-4b-private-publication.md). Deleted (**0**). No source/configuration/workflow/dependency/SQL or historical dated report edits. Session-only snapshots/helpers/evidence are excluded from the repository and are not additional publication paths.

## Required continuation after account restoration

1. The owner must resolve the account restriction through [GitHub Support](https://support.github.com/contact?tags=dotcom-actions). No support contact or account-setting action is authorized/performed by the agent.
2. Reinspect [Actions](https://github.com/sifat26/workdesk/actions) for an automatic run whose head SHA is exactly **5b462263326ad50f54c37ecc8fc1057a9510d309**. Do not duplicate an existing queued/running run. If none exists after restoration, obtain explicit approval for **one manual dispatch of CI at unchanged main/SHA**; do not create a new commit or push to trigger it implicitly.
3. Follow **quality** (`Quality checks`, ubuntu-latest), then **database** (`Disposable PostgreSQL acceptance`, `ubuntu-24.04`, 20-minute limit). Record run URL/ID/exact SHA, actual job conclusions, commands/exits and cache. Preserve SHA-pinned actions, read-only permissions, disabled persisted checkout credentials, Node **24.16.0**, pnpm **11.7.0**, frozen scripts-disabled install, actual builds and forced tests.
4. On the actual **Ubuntu24.04/x64** database runner, prove selected **default** Docker context and exact **unix:///var/run/docker.sock**, offline overrides/metadata before contact, Linux amd64 daemon and the approved immutable PostgreSQL image index/platform/config. No substituted endpoint/image, socket exposure/permission/context change, dependency installation workaround or skipped prerequisite.
5. Forced ordinary tests must execute all three Linux cases: ignored graceful termination escalates with actual group disappearance; surviving descendants after leader exit are detected/closed; a separately detached pipe holder refuses cleanup. Report configuration and API separately, with platform-only skips. **4 configuration / API44 with 42 pass and 2 Windows-only skips** is an expected target, not observed evidence.
6. Run actual `pnpm test:db:local`: require all **28** PostgreSQL tests, **four cleanup modes across five projects**, generated child-only credentials, deadlines, ownership/backend/session/socket/process/group/pipe closure before exact teardown, and final **zero owned containers/networks/volumes/helpers**. Capture sanitized failure evidence and distinguish environment/workflow/application/ownership failure. Do not weaken acceptance to obtain green CI.
7. Scoped M1.4b corrections may be prepared/validated locally if a real failure appears, but require review before any additional commit/push. Later local documentation/corrective edits must remain distinct from the tested SHA. M1.4b and overall M1 close only after every actual acceptance criterion passes; M2 needs separate approval.

## Final local evidence

Final session-only verification exits **0** against the independent pre-publication snapshot: **92 unchanged originals / 5 intended Markdown modifications / 1 created report / 0 deletions**, **98 nonignored project files**. All source/tests, workflow, SQL, manifests/lockfile/compiler settings and historical dated reports retain their original raw hashes. The original **33,920 decision-log bytes** are an exact prefix; ADR-018 is appended once. Readback covers all six changed documents; **107 relative local links and 4 heading fragments** resolve. Current status/plan/roadmap retain unchecked M1.4b acceptance and the explicit account blocker.

The sole root commit's **97 paths/modes/blobs** still match the independent accepted baseline. `HEAD` and `origin/main` remain **5b462263326ad50f54c37ecc8fc1057a9510d309**; main tracks origin/main with no ahead/behind, origin fetch/push URLs remain exact, and the staging index is empty. Final local state is exactly **five unstaged modified files and one untracked report**, as listed above. No second commit/push or manual dispatch occurred. These documentation edits are persistent locally, outside the published/CI-tested boundary; there is still **no CI-tested SHA**. Verification does not alter the account gate or substitute for hosted acceptance.
