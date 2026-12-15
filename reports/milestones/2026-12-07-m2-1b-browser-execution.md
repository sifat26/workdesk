# M2.1b - Bounded execution blocked at containment prerequisite

**Local date:** 2026-12-07 (UTC+06:00)  
**Outcome:** **BLOCKED; M2.1b incomplete.** The user approved bounded execution exactly as [the preparation report](2026-12-07-m2-1b-browser-preparation.md), including its stop-on-failed-gate and retain-on-unverified-cleanup requirements. [ADR-022](../../docs/DECISIONS.md) records that later approval without changing ADR-021 or the historical proposal. Package metadata/artifact checks completed; the required Job Object self-test failed. No installation, browser target compilation/emission, native packaging, browser launch/attachment, unpacked loading or cryptography followed. This is a supervisor prerequisite failure, not a measured incompatibility of Chrome or sodium.

M1/M1.4b remain incomplete. CI resumption point: [private sifat26/workdesk](https://github.com/sifat26/workdesk), published SHA **5b462263326ad50f54c37ecc8fc1057a9510d309**. [The publication report](2026-12-07-m1-4b-private-publication.md) still records the independent account-level Actions restriction. Linux/hosted tests and cleanup are **NOT RUN**. No workflow/account change, staging, commit, push, adoption, product implementation, authentication, production KDF selection, deployment, M2.2 or M3 occurred.

## 1. Inspection and preservation

Read AGENTS/mandatory context, complete execution proposal/M2 plan/security/extension architecture and accepted M2.1a evidence; inspected actual manifests, shared strict config, relevant source/tests and Git. The required pre-implementation summary preceded execution. Existing Node crypto probes were not repeated.

The independent current-work snapshot preserves **102 files / 982,750 bytes**, all eight inherited tracked modifications and five untracked documents. Baseline SHA-256: `5374357c163024e51c02bca8adca56ef633d6dcc1eb3e6ce98f2c491fa15807a`. It is outside the repository, preserving actual working bytes rather than HEAD. Main/origin/main/upstream/remote/sole commit and empty index match the starting state. Semantic index-entry hash: `7297abd5e1d69664fdb14a35919b8c95a588da398991f80d97cde00a36a22486`.

Repository changes are seven existing documentation files and this new dated report only. No main source/dependency/lock/schema/CI/compiler setting changed. Earlier dated reports and the full starting decision-log prefix remain preserved. The environment is shared, not a dedicated sandbox; no personal profile, cookie, credential, browsing/installed-extension inventory or unrelated process was inspected/terminated.

## 2. Browser metadata and exact package verification

Read-only identity verification, command shell397 exit **0**, matched the approved target:

| Property | Actual metadata |
| --- | --- |
| Executable | `C:\Program Files\Google\Chrome\Application\chrome.exe` |
| Distribution/version/architecture | Google Chrome **158.0.8127.108**, **0x8664 / x64** |
| Signer | **Valid**, Google LLC |
| SHA-256 | `B0E30C8A3B531DEE8F5688DA8DAC56C8D3BEEF311D45AD4F304830F47DFC6CE7` |
| Launched version/profile/extension ID | **NOT RUN / NOT CREATED BY CHROME / NONE** |

There was no browser launch or UI interaction. An empty owned directory named `profile` is not an initialized Chrome profile. Reverification before a future launch remains required; an automatically changed build requires target review.

The corrected preflight completed at **2026-12-06T22:26:13.361Z**, using Node **24.16.0**. All six exact registry metadata records and archives were verified against SHA-512 SRI and SHA-1; archive paths/modes/manifest/dependencies/peers/engines/hooks were read statically. Five artifacts match retained accepted M2.1a bytes. No package was imported/executed or installed; reading a manifest with `tar -xOf` writes no extracted installation.

| Exact artifact | Archive bytes | SHA-256 |
| --- | ---: | --- |
| libsodium-wrappers-sumo0.8.4 | 54,891 | `74f0e2d9a885fa97c8a5e3b04e4a119fa9447abf4cebbbc24240212c26bb4150` |
| libsodium-sumo0.8.4 | 568,338 | `c51e7573c7b048acd07ec7b8677640208e9c00e0ab11416d3895bf6e299e5f7e` |
| typescript6.0.3 | 4,515,854 | `33cd0ee1beaa8c9e9d15a9da836c62ddea4c34a42d7c2d349dbc80d94165d22a` |
| @types/node24.19.4 | 475,096 | `8690bfe81dcd0dd4c62284edd4ab0526be15dae1d6654a7d652c5ccaf2288a27` |
| undici-types7.24.6 | 28,510 | `2abf595a86b87dd22951218848ec4ad89c018db0e656716dc04b8b2f9290a0f4` |
| @esbuild/win32-x640.28.2 | 4,829,680 | `7286c3611b6f1f4c4d9ec90adcbc478407ff0d28ead96567f361d53e67613e19` |

SRI, SHA-1, metadata hashes, gitHead, dependency ranges and static archive lists are retained in `m2-1b-execution-evidence\reverification.json` and sibling evidence. Wrapper metadata specifies core `^0.8.0`; Node types specify undici-types `>=7.24.0 <7.24.7`. Exact intended resolutions remain **NOT VERIFIED PHYSICALLY**, because no lock/install occurred. Candidate install hooks/peers are absent; native tooling has no dependencies/install hooks and its Node>=18/win32/x64 metadata matches the proposed environment. Native executable hash/version execution is **NOT RUN**, not implied by archive integrity. No verified build attestation is claimed; undici-types/esbuild metadata advertise one but none was locally verified.

OSV exact candidate queries returned **0 entries each**; npm six-package bulk returned **`{}`**; GitHub advisory queries returned **403/unavailable**. The accepted coverage gap and historical C1.0.12/1.0.13 versus current C1.0.22/npm/WASM/browser/WorkDesk audit limitation persist. No complete clearance or stack audit follows. Public vectors and five source/license fixture hashes match accepted evidence; vector JSON SHA-256 `f9865f2565ef3d4041117f84c833e84df36c3db3de8d5323105697d96aef6d83`. No generated expectations or cryptographic operation was performed.

### Retained preflight setup failures

1. First helper exit **1**: its archive path validator rejected legitimate Node-types root `node v24.19/` as unsafe. Corrected to require that exact root for that package and `package/` for all others, retaining traversal/link/special-file/control-character checks. No extraction/candidate execution occurred.
2. Static diagnostic `tar -tf ... | Select-Object -First 8` returned **-1** after an early pipeline close; it displayed the legitimate root. This is a diagnostic command outcome, not a package failure.
3. First retained recheck exit **1**: TypeScript's archive was missing because the initial fail-fast parallel attempt exited before all downloads completed. Resumption now reuses verified retained records, downloads only missing approved artifacts and awaits all operations before surfacing errors. Corrected recheck exit **0**. The failed-attempt JSON remains retained; no real integrity/advisory failure was bypassed.

## 3. Actual containment test and precise blocker

Owned root creation exit **0**, at **2026-12-06T22:26:20.581Z**:

`C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1b-50dd26c7-079dbad8`

Marker/run ID **50dd26c7-079dbad8**; recorded root birth time **1796595980576.5881 ms**. Created recorded children `probe`, `profile`, `store`, `cache`, `config`, `tmp`, `evidence`, plus only `probe\host\job-child.mjs`. The helper uses public PIDs, spawns one noncryptographic Node child and has a 12-second fail-safe; it performs no crypto/network/browser work. No package manifest, install/store contents, local server or extension fixture was created.

Built-in PowerShell5.1 `Add-Type` compiled the authored C# P/Invoke helper and reached the test runtime. Events record:

- Job limits **32 active processes / 1,073,741,824-byte private commit / kill-on-close / no breakaway** were set and queried.
- Root PID **1764** was created suspended, assigned and membership-checked before resume.
- Additional job members **23540** and **14988** were observed through the owned job; creation FILETIME values **134410695994367455** and **134410695995133123** were retained. The helper identity file records parent1764/child14988. Executable identity of23540 was not captured; do not label it a console helper, unrelated process or Chrome without evidence.

Self-test interval **2026-12-06T22:26:39.3918741Z - 22:26:39.5415170Z**, exit **1**, outcome **BLOCKED**. It breaks its observation loop once at least two members and the identity file exist, then requires exactly two. Three observed members trigger `Owned descendant membership was not observed within 5 seconds`. This message does **not** demonstrate a five-second timeout: actual recorded interval is about **150 ms**. The assertion is an unsupported fixed-count assumption. Passing assignment events alone does not pass the entire containment gate.

Failure handling requested **only owned-job termination**, then `VerifyClosure()` failed with `Owned native handle not signaled; retain paths`. Source queries job membership until empty but then performs zero-time native handle waits rather than waiting each handle within the remaining approved deadline. This permits a closure race and does not deliver required closure evidence. The failed handle's PID and captured stdout/stderr were not retained. No OS/nested-job incompatibility, memory-limit exceedance or crypto/browser failure is established by these facts.

The result's tests array is **empty**. No containment pass is credited. The intended actual-invalid-handle query refusal case was **NOT REACHED**; native/pipe completion and explicit handle disposal were **NOT VERIFIED**. Peak job commit is **NOT MEASURED/RETAINED**; configured limit is not a measured resource peak. No assertion/limit was weakened and no self-test/browser retry followed the unexpected failed gate.

## 4. Post-failure observation, retained evidence and cleanup

Initial independent exact-PID observation (shell400 exit **0**) found **1764 / 23540 / 14988 absent**. Retention helper later repeated exact-PID checks through .NET, exit **0**, at **2026-12-06T22:29:59.563Z**. These are observations after the self-test supervisor command exited, not successful original native-handle/pipe closure tests. No unrelated process name/termination route was used.

The retention helper verified the ownership marker and exact source/copy hashes. It independently verified `profile`, `store`, `cache`, `config`, `tmp` are empty. No Chrome was initialized and no HTTP/helper listener ever started; listener closure testing therefore was not exercised. All directories remain, including the tiny source/identity/failure records. **Cleanup acceptance is BLOCKED / NOT VERIFIED; nothing was deleted.** The proposal explicitly requires retention after a timeout/race or failed closure query; later PID absence does not retroactively pass it. Do not delete the retained root until a reviewed recovery check can prove the required closure safely.

Session evidence location:

`C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files`

Retained sources: `m2-1b-execution-preservation.mjs`, `m2-1b-execution-preflight.mjs`, `m2-1b-create-owned-root.mjs`, `m2-1b-owned-job.cs`, `m2-1b-browser-job.ps1`, `m2-1b-execution-retain.mjs`, marker/pointer, baseline/snapshot and public artifact/advisory/failure evidence. `m2-1b-execution-evidence\containment` contains copied/hash-checked marker, helper source, public PID record and failed self-test JSON; `post-failure-observation.json` records narrower later absence checks. No profile archive, generated key/canary, plaintext user data or credentials are retained.

At retention, the manifest covers **140 files / 11,558,037 bytes**, plus **27,851-byte** manifest, with a further1MiB reserved for final documentation-check evidence, below the approved **33,554,432-byte (32 MiB)** cap. Manifest SHA-256: `762036af46f740831e76211ecf9b8b4885cd3e88e9664529c28f2e3bc3ac436f`. Prior accepted milestone evidence is referenced rather than recopied/profile-archived. Hash consistency is not a security audit.

## 5. Commands actually run and validation status

Pinned Node executable `C:\nvm4w\nodejs\node.exe`; PowerShell executable `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`. Helper paths below are relative to the session evidence location above; all used explicit absolute paths in execution. No package installation or downloaded binary execution occurred. Static public metadata requests use official npm/OSV/GitHub endpoints and tar manifest/list reads only.

| Operation / command | Actual result |
| --- | --- |
| Initial Git state inspection (shell396); later `git --no-pager status --short`, cached diff, `log -1` (shell402) | Exit **0**, same sole published SHA, eight inherited tracked modifications/five untracked docs, zero staged before current doc edits |
| Bounded Chrome version/hash/PE/Authenticode inspection (shell397) | Exit **0**, approved metadata above |
| `node m2-1b-execution-preservation.mjs capture` (shell398) | Exit **0**, 102 files /982,750 bytes |
| `node m2-1b-execution-preflight.mjs` | Exit **1**, checker false rejection; retained failure JSON |
| Static `tar -tf ...` piped to first8 rows (shell399) | Exit **-1**, early pipe close; no extraction |
| `node m2-1b-execution-preflight.mjs recheck-retained`, first attempt | Exit **1**, missing interrupted-download archive |
| Same corrected retained recheck (`m2-1b-preflight-final`) | Exit **0**, all six artifacts/static metadata/advisories/public-fixture checks |
| `node m2-1b-create-owned-root.mjs` (`m2-1b-create-root`) | Exit **0**, exact unique root/marker only |
| `powershell.exe -NoLogo -NoProfile -NonInteractive -File ...\m2-1b-browser-job.ps1 -Mode SelfTest` (`m2-1b-job-self-test`) | Exit **1**, containment/cleanup failure above; compiled C# reached runtime |
| Exact recorded-PID and pinned Node-link metadata inspection (shell400/401) | Exits **0 / 0**, three absent; pinned path resolves existing v24.16.0 target |
| Exact owned directory/evidence listing (shell403) | Exit **0**, retained bounded inventory; no shared resource traversal |
| `node m2-1b-execution-retain.mjs` (`m2-1b-retain-failure`) | Exit **0**, copied evidence hash match, recorded-PID absence and empty children; full cleanup still unverified |
| Final Git inspection: `git --no-pager status --short`, cached diff, `log -1`, `remote -v` (shell404) | Exit **0**, eight tracked modifications / six untracked documents / zero staged; sole HEAD/origin/main and remote unchanged |
| `node m2-1b-execution-documentation-check.mjs` (`m2-1b-execution-docs-check`) | Exit **0**, **246 local links / 10 heading fragments across 14 documents / 0 invalid**; UTF-8/newline/conflict and incomplete-phase checks pass; 129 external references recorded, not revalidated |
| `node m2-1b-execution-preservation.mjs verify` (`m2-1b-execution-preserve-check`) | Exit **0**, **95 unchanged originals / 7 modified / 1 created / 0 deleted / 103 total**; all **47,523** earlier decision bytes and Git/index/sole commit/main/origin/upstream preserved |
| Editor diagnostics for all eight changed documents | No errors reported |

| Acceptance category | Actual status |
| --- | --- |
| Exact six metadata/archive integrity/static graph | **PASS**; not physical installed resolution |
| Strict-peer/engine/scripts-disabled fresh and frozen installs / cache counts | **NOT RUN**; downloaded public archives only, no pnpm store/cache reuse claim |
| Four strict no-emit checks / four real TypeScript emissions | **NOT RUN / NOT RUN** (page, dedicated, MV3, host each0) |
| Native esbuild execution / manifest-CSP-assets-metafiles | **NOT RUN / NOT CREATED** |
| Owned containment test / complete process-handle-pipe cleanup | **FAILED / NOT VERIFIED**, root retained |
| Page28normal +3failure / dedicated28+3 / MV328+3 | **NOT RUN** each; actual **0 cases executed**, not93 passes or skips |
| Public-vector/negative crypto / secure RNG/readiness | **NOT RUN** in all browser contexts |
| Debugger keepalive / explicit MV3 stop / natural idle/new locked generation / dedicated reset | **NOT RUN** each |
| Browser asset URLs, CSP violations, network observations, timings/memory | **NOT MEASURED**, no browser/helper started |
| Main format / lint / typecheck / build | **NOT RUN / NOT RUN / NOT RUN / NOT RUN**, unchanged application |
| Main configuration / API / PostgreSQL | **NOT RUN / NOT RUN / NOT RUN** |
| Accepted M2.1a Node probes | **NOT REPEATED**, historical31/31 remains accepted |
| Actual Linux / hosted CI / hosted cleanup | **NOT RUN / BLOCKED / NOT RUN** |

## 6. Repository inventory, limitations and next task

Modified [current status](../../docs/CURRENT_STATUS.md), appended [decisions](../../docs/DECISIONS.md), updated [M2 plan](../../docs/M2_IMPLEMENTATION_PLAN.md), [security](../../docs/SECURITY.md), [extension architecture](../../docs/EXTENSION_ARCHITECTURE.md), [roadmap](../../docs/IMPLEMENTATION_ROADMAP.md) and [latest session](../latest-session.md); created this report. **No deletion.** Earlier dated reports and non-target inherited edits are unchanged. All current edits remain local/unstaged/unpushed, separate from the published SHA; no new CI-tested SHA exists.

Known blocker: incomplete ownership diagnostics and native-handle/pipe closure verification in the session-only supervisor. Every later install/build/packaging/browser/lifecycle acceptance criterion remains open. The initial static-checker issues were corrected; no candidate compatibility result is inferred from them. Main suites were not rerun solely for documentation edits. No production-security, cryptographic-adoption, memory-erasure or hard network-sandbox claim.

**Next recommended task:** review the concrete supervisor correction before retrying the failed gate. Validate root/helper identity and every additional member's executable/creation/job membership rather than assuming exactly two; retain bounded stdout/stderr and failing-PID diagnostics. Use the unchanged five-second closure verification budget to wait native handles/streams, prove actual cleanup-query failure refusal, and verify full owned closure before directory removal or subsequent browser work. Preserve the failed attempt and exact owned marker. No retry, new dependency, alternate browser, relaxed limit, main source change or M2.2 work was performed here.

Final Git: **8 tracked modifications / 6 untracked documents / 0 staged**, same sole HEAD/origin/main **5b462263326ad50f54c37ecc8fc1057a9510d309**, upstream **origin/main**, same private origin. The documentation and preservation helpers were rerun after final result edits; their sources and hashed-document JSON records remain in session storage within the reserved evidence budget. Only M2.1a is checked complete; all five future phase boxes and overall M1/M2 remain unchecked. The blocked attempt and retained scratch root remain unchanged.
