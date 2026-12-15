# M2.1a - Isolated Node crypto evaluation

**Local date:** 2026-12-07 (UTC+06:00; execution records use UTC)  
**Outcome:** **COMPLETE for M2.1a evaluation only.** The exact approved wrapper/core **0.8.4** pass installation, strict declaration checking, real emitted ESM, compatible independent known answers, bounded misuse/dependency failures and exact cleanup. No candidate adoption or production-security claim. M2.1b and later implementation phases remain unapproved; overall M2 remains incomplete.

Authority: the user's explicit M2.1a-only approval of [the plan](../../docs/M2_IMPLEMENTATION_PLAN.md), recorded in appended [ADR-020](../../docs/DECISIONS.md). The historical C audit gap is accepted for this evaluation only. [Security requirements](../../docs/SECURITY.md) and [the preceding planning report](2026-12-07-m2-security-planning.md) remain preserved. Only evidence/decision/status/plan/report documents change in the repository.

**Independent M1 gate:** [private sifat26/workdesk](https://github.com/sifat26/workdesk), published SHA **5b462263326ad50f54c37ecc8fc1057a9510d309**. [The publication report](2026-12-07-m1-4b-private-publication.md) records GitHub's account-level Actions restriction. M1/M1.4b are still incomplete; actual Linux, hosted quality/database jobs and hosted cleanup are **NOT RUN**. No workflow/account action or new publication occurred here. Later local documentation is not part of the published SHA.

## Preservation and scope

Read mandatory context, the complete M2 plan/security/planning material, actual manifests/strict configuration/source/tests and Git before editing. The required pre-implementation summary described this bounded probe, approval boundaries and evidence/cleanup approach. No application encryption existed or was added.

Captured an independent, restorable current-work baseline of **100 files / 877,069 bytes**, rather than using HEAD as restoration. Baseline identity: `m2-1a-baseline.json`, SHA-256 **3b7ad4ac68498cd1ddd2d17e16e3afcd538a536b8589bc06d6ea3001dfe4b57c**. Its exact starting bytes are retained in the task snapshot outside the repository. All inherited work was included: eight modified tracked documents and three untracked documents, with empty staging, sole published commit, main tracking origin/main and the existing origin preserved.

No main dependency/lockfile, toolchain, compiler, source, schema, migration, SQL, test, workflow or product API change. No browser/MV3/bundler installation/execution, authentication, KDF policy selection, production data, generated credentials, deployment, M3, staging, commit or push. No shared process/service/resource or system/global setting was changed.

## Official artifacts, exact graph and advisories

Reverification finished at **2026-12-06T21:07:44.063Z**, before candidate execution. Downloaded only public official metadata/artifacts and upstream fixtures for research; no project code, credentials or user data was sent externally. Exact registry metadata, archive SHA-512/SHA-1, exported ESM/declarations, dependency ranges/engines/peers/scripts and public advisories were inspected.

| Package | Verified exact version / required relationship |
| --- | --- |
| libsodium-wrappers-sumo | **0.8.4**, ISC; dependency range `libsodium-sumo ^0.8.0`; no declared engines/peers/lifecycle scripts |
| libsodium-sumo | **0.8.4**, ISC; no declared dependencies/engines/peers/lifecycle scripts |
| TypeScript | **6.0.3**, existing pinned tooling |
| Node types | **24.19.4**, existing pinned tooling; requires `undici-types >=7.24.0 <7.24.7` |
| undici-types | **7.24.6**, sole required transitive; exact probe override within that range |
| Node / pnpm runtime | **24.16.0 / 11.7.0**, existing installations; not reinstalled |

Installed graph contains exactly those five packages. Both top-level dependency and probe override pin the core to **0.8.4**. Physical package manifests, lock resolutions/integrities and wrapper-owned core identity were checked. Additional actual `import.meta.resolve` checks select `dist/modules-sumo-esm/libsodium-wrappers.mjs` and `dist/modules-sumo-esm/libsodium-sumo.mjs`; wrapper resolution reaches the same physical core package **0.8.4**. Emitted tests use the public default object and await `sodium.ready`; C runtime reports **1.0.22**.

Both npm metadata gitHeads are **2830fcf2ce8cefd3fdc7e1efc9fc1cee1d2d95b7**. The reviewed upstream core is **33cc75ab1565d9dcbe808354191bd572ad6b64d0**. Integrity consistency is not local signature verification, reproduced build provenance or a present-artifact audit.

| Exact tarball | Bytes | Verified SHA-1 | Verified SHA-512 integrity |
| --- | --- | --- | --- |
| wrapper 0.8.4 | 54,891 | `6656a3e7e0551ecce08ddee4bfb501a092eac6fa` | `sha512-ql7hcgulKZ3ekfa2DGAogcCKsWU0diA/0nArz1CFzh93WQdb46/Kj18ka/Hifq6uA3Ush34Pc6vU/6HXeRwUkg==` |
| core 0.8.4 | 568,338 | `6d4687781fa0ad398af14a7df872d5c27cf8cd31` | `sha512-TMtHShQfVVsaxDygyapvUC3o7YsPgXa/hRWeIgzyFz6w5k/1hirGptCxp1U7XwW3rCskaTTYKgV10v86UiGgNw==` |

- [Official wrapper metadata](https://registry.npmjs.org/libsodium-wrappers-sumo/0.8.4) and [core metadata](https://registry.npmjs.org/libsodium-sumo/0.8.4) plus all pinned tooling identities are retained in `verified-artifacts.json` and `reverification.json` outside the repository.
- Exact wrapper/core [OSV queries](https://api.osv.dev/v1/query) each returned **zero entries**. The [npm bulk advisory endpoint](https://registry.npmjs.org/-/npm/v1/security/advisories/bulk), queried with all five exact packages, returned **{}**. Public GitHub advisory API queries for both candidates returned **403/unavailable**, recorded explicitly. No unavailable query was treated as clearance and no comprehensive vulnerability coverage is claimed.
- Reviewed official [CVE-2025-69277](https://cveawg.mitre.org/api/cve/CVE-2025-69277), [CVE-2025-15444](https://cveawg.mitre.org/api/cve/CVE-2025-15444), the maintainer's [Ed25519 advisory](https://00f.net/2025/12/30/libsodium-vulnerability/) and [pinned core ChangeLog](https://github.com/jedisct1/libsodium/blob/33cc75ab1565d9dcbe808354191bd572ad6b64d0/ChangeLog). The first concerns older Ed25519 validation; the second concerns older bundled C in Perl Crypt::Sodium::XS. The pinned ChangeLog describes the 1.0.21 fix. No successful independent fix-commit ancestry verification or whole-package assurance follows from those readings.
- The [actual 2017 C 1.0.12/1.0.13 assessment](https://www.privateinternetaccess.com/blog/libsodium-v1-0-12-and-v1-0-13-security-assessment/) does not cover current C 1.0.22 in full, npm wrapper/WASM artifacts, browser/MV3, WorkDesk or its proposed protocols. Evaluation success does not close that audit gap.

## One owned disposable probe

Exact root, now removed: `C:\Users\sifat\AppData\Local\Temp\workdesk-m2-1a-50dd26c7-72c8135d`. Owner marker: `50dd26c7-5f28-4fb3-a565-f2a5bdb6d674-72c8135d`. The root/marker/realpath were verified; no broad temp/root deletion. The private package used `type: module`, exact engines/packageManager, no workspace packages and a dedicated store/cache/state/home/temp plus explicit user/global npm configuration. No inherited npm credentials, proxy, NODE_OPTIONS or NODE_PATH. Child PATH was only the existing pinned Node directory and Windows System32; scripts, automatic peers and update notifications were disabled, strict engines/peers retained. Public registry contact was confined to research/install phases.

Fresh isolated installation: **5 resolved / 5 downloaded / 5 added / 0 reused**, child exit **0**, pnpm **11.7.0**. The frozen scripts-disabled reinstall was **already up to date**, exit **0**, no new downloads/resolution reported. This second command is an existing-probe reinstall, not a second clean installation. Lock SHA-256 stayed **048b5484edbe1b68c34d3913aa10d2806cbccf6354d58dfa002b18b13b121582**. Main-workspace installation was **NOT RUN**.

Strict configuration matches all applicable [shared compiler flags](../../packages/config/tsconfig.base.json): ES2023 target/library, NodeNext module/resolution, Node types, strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, noImplicitOverride, noFallthroughCasesInSwitch, noUncheckedSideEffectImports, noUnusedLocals/Parameters, consistent casing, isolatedModules, verbatimModuleSyntax, **skipLibCheck false / noEmitOnError true**. No DOM/worker typing addition. Base checking has noEmit true; build only changes noEmit to false and emits the five test modules under owned `dist\test`. Both final compiler commands pass with zero diagnostics. No declaration, @types, loader, compiler or dependency patch; no suppression, substituted package/version, fallback or extra test framework.

Runtime constants actually asserted: key **32**, nonce **24**, tag **16**, salt **16 bytes**; explicit `ALG_ARGON2ID13` **2**, minimum operations **1**, minimum memory **8192 bytes**, runtime/version-string **1.0.22**. RNG and owned-buffer memzero are exercised. These constants and small vector costs do not select a production KDF policy.

## Independently sourced known answers

All inputs and expected bytes come from upstream core commit **33cc75ab1565d9dcbe808354191bd572ad6b64d0**, attributed to libsodium under its retained ISC license. Expected outputs were parsed from the published `.exp` files before candidate execution, never generated by the tested package. Both fixtures and their input-to-API mappings are retained in `fixtures\vectors.json` (SHA-256 **f9865f2565ef3d4041117f84c833e84df36c3db3de8d5323105697d96aef6d83**).

| Pinned upstream file | SHA-256 |
| --- | --- |
| [XChaCha inputs](https://github.com/jedisct1/libsodium/blob/33cc75ab1565d9dcbe808354191bd572ad6b64d0/test/default/aead_xchacha20poly1305.c) | `e6c8bd9b6f598e9b3fa0878348720744c65bc6b56bcb4a02e8cf01fd7af254d7` |
| [XChaCha expected bytes](https://github.com/jedisct1/libsodium/blob/33cc75ab1565d9dcbe808354191bd572ad6b64d0/test/default/aead_xchacha20poly1305.exp) | `44e612e499dd6c89e34390b1d42b1ff3ec660d911f53c242e56be8c3ee8715a4` |
| [Argon2id inputs](https://github.com/jedisct1/libsodium/blob/33cc75ab1565d9dcbe808354191bd572ad6b64d0/test/default/pwhash_argon2id.c) | `102145b6b08e33e6ad77609ee095f294665f1f34467b0808e7333823d512d17e` |
| [Argon2id expected bytes](https://github.com/jedisct1/libsodium/blob/33cc75ab1565d9dcbe808354191bd572ad6b64d0/test/default/pwhash_argon2id.exp) | `cc71bbb6734516707d61d64944883803688857edc7383bc0d273646fa603beeb` |
| [ISC license](https://github.com/jedisct1/libsodium/blob/33cc75ab1565d9dcbe808354191bd572ad6b64d0/LICENSE) | `508a76d186356c0dd807a670ef510964f8724557024796a2c426c6c0e19ab683` |

**XChaCha mapping, two exact cases:** upstream `tv()`; key 32 bytes decoded from hex `80` through `9f`, nonce 24 bytes from `07000000404142434445464748494a4b4c4d4e4f50515253`, AAD 12 bytes from `50515253c0c1c2c3c4c5c6c7`, message the upstream **114-byte ASCII** message. Public encrypt call is `crypto_aead_xchacha20poly1305_ietf_encrypt(message, aadOrNull, null, nonce, key)` with byte/ASCII inputs; decrypt is `crypto_aead_xchacha20poly1305_ietf_decrypt(null, expectedCombinedBytes, aadOrNull, nonce, key)`. Expected combined output is **130 bytes = 114 ciphertext + 16 tag**, decoded from upstream textual hex-byte output. Case one uses the first 130 expected bytes with AAD; case two uses the next 130 without AAD (the following upstream block repeats the latter for in-place operation). Each compares every encrypt byte with independent expected bytes and decrypts the independent expectation, not merely its own encryption. **2/2 PASS**.

**Argon2id mapping, three exact cases:** high-level `crypto_pwhash(outlen, passwordBytes, saltBytes, opslimit, memlimitBytes, ALG_ARGON2ID13)`. The upstream password is **127 binary bytes** decoded from concatenated C hex, not a UTF-8 password string. Its original salt literal is 32 bytes, but upstream `sodium_hex2bin` writes to a **16-byte** salt destination; the actual salt passed is exactly `5541fbc995d5c197ba290346d2c559de`. Use explicit algorithm **2**, Argon2id v1.3 (**19**), high-level parallelism **1**, no secret or AAD parameter.

| Upstream case | Expected `.exp` line | Output bytes | Operations | Memory argument, bytes | Exact comparison |
| --- | --- | --- | --- | --- | --- |
| `tv[0]` | 1 | 155 | 5 | 7,256,678 | **PASS**, all 155 bytes |
| `tv2[0]` | 9 | 155 | 4 | 397,645 | **PASS**, all 155 bytes |
| `tv2[1]` | 10 | 155 | 3 | 397,645 | **PASS**, all 155 bytes |

Expected lines are independent 310-hex-character outputs decoded to bytes; no re-computed expectation or memory-unit conversion. These are small public conformance fixtures, not recommended KDF settings. [RFC 9106 section 5.3](https://www.rfc-editor.org/rfc/rfc9106.html#section-5.3) includes secret/AAD and parallelism 4 that this narrower high-level API cannot express: **that vector was not claimed or run unchanged**.

## Runtime and failure evidence

**31 passed / 0 failed / 0 skipped / 0 cancelled / 0 todo**, four serial emitted-ESM contexts, no task/test cache. Main context **28/28** = three compatibility/permissions/RNG/clearing tests, five independent known-answer tests and 20 bounded misuse/round-trip tests. Separate dependency failure contexts each **1/1**.

| Coverage | Actual exercise |
| --- | --- |
| AEAD rejects wrong key/AAD/nonce and altered ciphertext/tag | Five separate single-bit mutation tests; no plaintext returned |
| Truncation | Ciphertext lengths **0 / 15 / 129** instead of 130 reject |
| AEAD argument lengths | Keys **31 / 33** bytes and nonces **23 / 25** reject |
| Bounded Argon2 misuse | Salt **15 / 17** bytes, operations **0**, memory **0**, algorithm **99**, output **1 byte** reject with other limits small |
| Wrong password/salt | Derived wrong keys cannot open a synthetic ciphertext; owned derived/password buffers cleared |
| Round trips / nonce | Empty and four-byte binary payloads with real fresh in-memory 24-byte nonces; two sample nonces differ; no statistical RNG guarantee inferred |
| Missing secure RNG | Separate actual import with unavailable global crypto rejects the package's secure-RNG requirement |
| Post-ready RNG failure | Actual `randombytes_buf(32)` calls deliberately failing `webcrypto.getRandomValues`; verifies provider invocation and identical propagated error, not an unrelated thrown test error |
| Initialization failure | Separate `--jitless` context asserts WebAssembly absent, imports the actual package and awaits readiness; actual dependency rejects |

Failure injection changes only public platform conditions inside disposable test processes; no candidate declaration/module-loader/source patch. Failures do not print secrets/partial plaintext. Expected public fixtures and synthetic in-memory buffers are the only material; generated keys/nonces are never persisted or printed. Clearing a caller-owned array was tested; reliable clearing of every JS/string/GC/WASM copy is not claimed.

All successful runtime contexts preload a local test-only network guard before candidate import. It denies/counts standard net/tls/http/https/http2/UDP/DNS/connect/listen/lookup/resolve and fetch/WebSocket/EventSource/XMLHttpRequest entry points, including synchronized built-in ESM exports. Every context prints **networkAttempts 0**. Node permissions permit local probe/pinned-runtime reads but **deny filesystem writes, child processes and workers**. No runtime network/database or application-storage contact was observed. The guard is public-API instrumentation, not an OS firewall or malicious-code sandbox. The environment is shared; no system-wide sandbox/security setting was changed.

Runtime arguments bound V8 old space to **256 MiB**, WASM to **1024 pages = 64 MiB**, each test to **20 seconds**, main child to **60 seconds**, each failure child to **30 seconds**. Resolution/preflight bound **15 seconds**. This is not a hard whole-process OS memory cap, and synchronous JS could delay an in-process test timeout; independent child deadlines remain. No maximum-memory stress/production KDF profiling. Installer bounds **180/90 seconds**, compiler bounds **60 seconds**, output capped **1 MiB per stream**. No final child timeout or output overflow occurred.

## Commands actually run and results

The full executable/arguments/cwd/environment-variable names/PIDs/timestamps/output/status/closure records are retained outside the workspace in `m2-1a-evidence\execution-records.json`. Installed test execution uses emitted `.js`, not TypeScript stripping or an alternative runner. The actual pinned executables were `C:\nvm4w\nodejs\node.exe` and `C:\nvm4w\nodejs\node_modules\pnpm\bin\pnpm.cjs`. Here `$Probe` denotes the exact removed root above, `$Tsc` its `node_modules\typescript\bin\tsc`, and `$GuardUrl` the canonical file URL of its runtime guard. Shorthands describe the recorded commands; they are not instructions to reinstall or rerun without a new owned root.

Successful install commands (cwd `$Probe`):

```powershell
& 'C:\nvm4w\nodejs\node.exe' 'C:\nvm4w\nodejs\node_modules\pnpm\bin\pnpm.cjs' install --ignore-scripts
& 'C:\nvm4w\nodejs\node.exe' 'C:\nvm4w\nodejs\node_modules\pnpm\bin\pnpm.cjs' install --frozen-lockfile --ignore-scripts
```

Strict compiler commands (cwd `$Probe`), each with `--permission` and explicit read access to `$Probe`, the Node directory and its resolved pinned runtime directory; emission additionally permits writes only to precreated `$Probe\dist`:

```powershell
& $Node @ReadPermissions $Tsc -p tsconfig.json --noEmit
& $Node @ReadPermissions "--allow-fs-write=$Probe\dist" $Tsc -p tsconfig.build.json
```

Actual test suffix below follows those same read permissions and `--max-old-space-size=256 --wasm-max-mem-pages=1024 --import $GuardUrl`; cwd is `$Probe\dist\test`, with no write/child/worker permission. Four separate commands, the last adding `--jitless` immediately after the Node executable:

```powershell
& $Node @RuntimeFlags --test --test-isolation=none --test-concurrency=1 --test-timeout=20000 --test-reporter=tap compatibility.test.js known-vectors.test.js
& $Node @RuntimeFlags --test --test-isolation=none --test-concurrency=1 --test-timeout=20000 --test-reporter=tap missing-rng.test.js
& $Node @RuntimeFlags --test --test-isolation=none --test-concurrency=1 --test-timeout=20000 --test-reporter=tap failed-rng.test.js
& $Node --jitless @RuntimeFlags --test --test-isolation=none --test-concurrency=1 --test-timeout=20000 --test-reporter=tap failed-initialization.test.js
```

| Recorded command / phase | Actual exit | Evidence |
| --- | --- | --- |
| `m2-1a-preservation.mjs capture` | **0** | 100 independent originals, empty index, preserved Git |
| `m2-1a-reverify.mjs` | First **1**, resumed final **0** | Public advisory API 403 made unavailable coverage explicit; no candidate executed before final reverification |
| Fresh install with optional Node permission instrumentation | **1**, then **1** | Symlink-read denial, then pnpm path-object incompatibility; see retries below |
| Final fresh scripts-disabled install | Child **0** | 5 downloads/additions, 0 reused, 5,929 ms including observation; original supervisor exited **1** on descendant observation |
| Frozen scripts-disabled install | **0** | 2,275 ms; already up to date, unchanged lock |
| Strict no-emit | **0** | 4,005 ms; zero diagnostics |
| First emitted build | **2** | TS5033 probe write-permission setup; no acceptance claimed |
| Final emitted build | **0** | 3,577 ms; zero diagnostics |
| First guard preflight / corrected preflight | **1 / 0** | Windows preload path replaced by normal canonical file URL; corrected 2,296 ms, zero network attempts |
| First main test invocation | **1** | Absolute filename invocation rejected before tests; no candidate/test pass inferred |
| Final main emitted tests | **0** | **28/28**, TAP **441.6465 ms**, supervisor **2,071 ms** |
| Isolated missing RNG | **0** | **1/1**, TAP **184.2161 ms**, supervisor **2,008 ms** |
| Isolated post-ready failed RNG | **0** | **1/1**, TAP **250.5484 ms**, supervisor **1,900 ms** |
| Isolated initialization failure | **0** | **1/1**, TAP **247.0925 ms**, supervisor **2,078 ms** |
| Actual ESM/core resolution | **0** | 1,958 ms, exact physical identities, zero network attempts |
| `m2-1a-probe-runner.mjs archive-cleanup` | **0** | **2026-12-06T21:20:34.042Z**, 22 reproduction files retained, exact root removed |
| `m2-1a-probe-runner.mjs cleanup-verify` | **0** | Separate absence check; no owned installation/store/configuration remains |

Setup/retry details are not hidden candidate failures:

1. Optional installer Node permission mode first denied the pinned Node symlink's resolved path. After allowing that path, pnpm's `upath2` attempted to extend a permission-frozen Node path object. Run only the installer under ordinary pinned Node, retaining the restricted child environment, strict engines/peers, exact private store/config and disabled scripts. No crypto/compiler compatibility workaround. A supervisor inspection attempt also aborted before recording a child; later exact owned-path/PID checks found none live.
2. Successful fresh installer PID **18928** exited 0; initial supervisor refused its observed Windows descendant PID **6576**. Both were independently confirmed absent before proceeding. The supervisor was corrected to verify every observed identity instead of only the parent. No process-name killing or shared resource change.
3. The first compiler emission hit TS5033 because permission-scoped `dist` did not exist. Precreating only owned `dist\test` fixed instrumentation; unchanged compiler/config then passed. This did not patch or weaken declarations/noEmitOnError.
4. Raw Windows absolute `--import` was rejected as an unsupported `c:` URL. Use built-in `pathToFileURL`, with the same guard/source. Initial main test filenames were not recognized; run the explicit emitted basenames from owned `dist\test`. No test assertion, dependency or loader was changed. Unsupported optional CLI flag probes were not used as compatibility or failure-path evidence.

All **15 recorded child invocations** have closed stdout/stderr and no remaining observed identities, including setup failures. Earlier aborted supervisor/CLI exploration is distinct from those 15 recorded children; no live owned probe process remained at progression/cleanup checks. No timeout/output cap was used as a success substitute.

## Closure, retained evidence and exact cleanup

Supervisor launches explicit owned children with shell disabled, restricted environment/cwd, finite deadlines, bounded output, attached child/pipe close listeners, and creation-aware Windows CIM descendant observation. A deadline first requests direct child termination, then a forced direct-child request after 1.5 seconds if needed; no final run needed those requests. Closure requires actual child/pipe close plus absence of every observed PID; parent exit/kill request is not enough. A final query for all historically recorded child/observed IDs was empty before deletion. It would refuse occupied/ambiguous IDs rather than kill an unrelated process.

This is a bounded observed-tree check, not continuous arbitrary-descendant containment. Runtime child/worker creation is denied, install scripts are disabled, and uncertainty stops cleanup. No database, daemon, server, container, network or volume was created by the probe. Shared pre-existing resources were preserved.

Retained evidence root, outside the repository/package graph:
`C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files\m2-1a-evidence`.
It contains official metadata/tarballs/declarations/loaders/advisory responses, independently pinned public fixtures/license, exact commands/results, graph identity and cleanup evidence. The task baseline/snapshot sits alongside it. These local Copilot evidence files are **not a proposed publication set**.

Complete **22-file** reproduction inventory under its `reproduce` directory:

| Group | Retained relative identities |
| --- | --- |
| Ownership / package | `owner.json`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc` |
| Explicit probe configuration | `config\global.npmrc`, `config\user.npmrc`, `tsconfig.json`, `tsconfig.build.json` |
| Five authored TS tests | `test\compatibility.test.ts`, `test\known-vectors.test.ts`, `test\missing-rng.test.ts`, `test\failed-rng.test.ts`, `test\failed-initialization.test.ts` |
| Independent fixture / instrumentation | `fixtures\vectors.json`, `runtime-boundary.mjs`, `esm-resolution.mjs` |
| Five emitted ESM tests | `dist\test\compatibility.test.js`, `dist\test\known-vectors.test.js`, `dist\test\missing-rng.test.js`, `dist\test\failed-rng.test.js`, `dist\test\failed-initialization.test.js` |

Individual sizes/SHA-256 values are retained in `reproduction-inventory.json`. Three supervisor/reverification/preservation source copies are retained under `provenance`, with per-source hashes in `provenance-inventory.json`. No generated key/nonce/credential file exists in the retained set; fixture key/password/nonce bytes are public upstream data.

| Retained evidence identity | SHA-256 |
| --- | --- |
| `execution-records.json` | `d7d6c40651f8f41bee43b4e3923a50418b172be908cf5e3c702a519d58f48c15` |
| `resolution.json` | `c09ab69caecf20bf9a41da8065233022645253aa61ca0da43bd5244d091d85f4` |
| `reproduction-inventory.json` | `0c8efffa53c6d0bd01ce722acc4d8bae797a56d0f29a328a5675d3132dbd4771` |
| `provenance-inventory.json` | `ac0c4043be0a026619c77a3eea648dc6cb63aa1166acc485cd92e4fe3643d335` |
| `cleanup.json` | `f10377e128b680f4a8c3d57cf2ce69c7a5f18767b4e4ad279cfde583ff03c82b` |
| Supervisor source | `3c48b183775c324d26a7c06aaa5104957f09264301a94912d985fae55d878996` |
| Reverification source | `852f95a3c1b337eb24551446362c9ffc4a51cac3dc53699d4d3758fb75de27e0` |
| Preservation source | `03a1a3a23e799ec0bf986e54a0719bddbc054d8523557d3158ef268799740f68` |

Only after evidence/owner/process/stream checks, removed the exact owned root and all installation, store, home/cache/temp/state/configuration underneath it. `cleanup.json` records all PID queries empty, streams closed and 22 retained files. Separate `cleanup-verify` confirms the exact root remains absent. No broad recursive/wildcard cleanup, system cache deletion or unrelated process signal occurred.

## Repository file inventory and validation boundaries

| Action | Exact repository path / reason |
| --- | --- |
| Modified | [docs/CURRENT_STATUS.md](../../docs/CURRENT_STATUS.md): current evaluation result, independent M1 gate, next scope |
| Modified, append only | [docs/DECISIONS.md](../../docs/DECISIONS.md): ADR-020; preserve every earlier byte |
| Modified (already untracked) | [docs/M2_IMPLEMENTATION_PLAN.md](../../docs/M2_IMPLEMENTATION_PLAN.md): mark only M2.1a evaluation gate complete, replace obsolete Node NOT RUN statements, later approvals remain open |
| Modified | [reports/latest-session.md](../latest-session.md): rolling actual results and boundaries |
| Created | [reports/milestones/2026-12-07-m2-1a-node-crypto-evaluation.md](2026-12-07-m2-1a-node-crypto-evaluation.md): this durable dated evidence |
| Deleted | **None** from repository |

Inherited [architecture](../../docs/ARCHITECTURE.md), [extension architecture](../../docs/EXTENSION_ARCHITECTURE.md), [roadmap](../../docs/IMPLEMENTATION_ROADMAP.md), [M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), [security](../../docs/SECURITY.md), [publication report](2026-12-07-m1-4b-private-publication.md) and [planning report](2026-12-07-m2-security-planning.md) remain byte-identical to this task's baseline. Their original planning-only statements are historical checkpoints, with current M2.1a evidence in this report/plan/status. No broad documentation rewrite or extra repository file.

| Validation category | Status for this task |
| --- | --- |
| Probe installation | **PASS**, fresh/frozen final exits 0; exact five-package graph |
| Probe strict typecheck | **PASS**, exit 0, zero diagnostics |
| Probe emitted build | **PASS**, final exit 0, zero diagnostics |
| Runtime compatibility / known answers / bounded negatives | **PASS**, **31/31** including **5/5** known-answer cases and **3/3** isolated failures, no cache/skips |
| Closure / probe cleanup | **PASS**, actual streams/PID checks then exact removal and independent absence check, exits 0 |
| Main workspace install | **NOT RUN** |
| Main workspace formatting | **NOT RUN** |
| Main workspace lint | **NOT RUN** |
| Main workspace typecheck | **NOT RUN** |
| Main workspace build | **NOT RUN** |
| Main configuration / API / PostgreSQL tests | **NOT RUN / NOT RUN / NOT RUN**; historical 4 / 44 registered-41 pass-3 Linux skips / 28 results unchanged |
| Browser / MV3 / bundler / production KDF benchmark | **NOT RUN**, unapproved |
| Lifecycle / recovery / backup / protocol/application acceptance | **PLANNED / NOT RUN** |
| Actual Linux / hosted quality/database / hosted cleanup | **NOT RUN / BLOCKED / NOT RUN**, M1 incomplete |

No unchanged application suite was rerun solely for these documentation edits.

## Final documentation and Git verification

Read back every changed document, including the full dated report, and checked related historical context without editing it. The task-specific local documentation checker and independent preservation verifier both exit **0**:

```powershell
& 'C:\nvm4w\nodejs\node.exe' 'C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files\m2-1a-documentation-check.mjs'
& 'C:\nvm4w\nodejs\node.exe' 'C:\Users\sifat\.copilot\session-state\50dd26c7-5f28-4fb3-a565-f2a5bdb6d674\files\m2-1a-preservation.mjs' verify
```

- **193 local links / 7 heading fragments across 11 documents / 0 invalid**, valid UTF-8/final newlines and no merge-conflict markers. The external URL count is recorded, not asserted to be live revalidated. The M2 plan has exactly **one completed evaluation phase / five unchecked future phases**; overall M1/M2 remain unchecked. Historical planning roadmap boxes stay unchanged.
- **96 unchanged originals / 4 intended modifications / 1 created report / 0 deletions / 101 files total**. All **39,347** earlier decision-log bytes are an identical prefix. Main manifests/lockfile/compiler/source/schema/tests/CI and every other original file match the independent task baseline. No restoration from HEAD or inherited-work overwrite.
- HEAD and origin/main still **5b462263326ad50f54c37ecc8fc1057a9510d309**, sole commit; branch **main**, upstream **origin/main**, fetch/push origin **https://github.com/sifat26/workdesk.git**; no staged changes. Semantic index SHA-256 remains **7297abd5e1d69664fdb14a35919b8c95a588da398991f80d97cde00a36a22486**.
- Final Git status: **eight tracked modifications / four untracked documents / zero staged**. It retains the eight inherited modified documents and three inherited untracked documents, plus only this new untracked dated report. Current report/status/plan/ADR changes remain local and unpushed, separate from the published SHA. No GitHub request or additional commit/push.

Checker source/results and final preservation JSON remain in local session evidence outside the repository; they do not add repository files. Final documentation-only edits are followed by these same two checks, without rerunning successful crypto or unchanged application suites.

## Remaining limitations and next approval

No remaining Node-evaluation incompatibility was observed. This closes only the exact approved Node probe. No browser/MV3, current-stack audit, independently reviewed adapter/protocol, production KDF profile or product encryption/security property is established. Advisory coverage remains bounded with the GitHub403 limitation. V8/WASM caps and public API network instrumentation are not OS sandbox guarantees. Two random nonce samples do not prove RNG quality/collision absence. JavaScript memory clearing and offline/recovery/revocation limits remain as described in the security design. Keep the exact reproducibility evidence; reverify metadata/advisories before any future approved install.

**Next recommended task:** read-only **M2.1b preparation only**, since the exact Chrome target/minimum and local packaging toolchain have not been approved. Exact proposed approval:

> Approve read-only M2.1b preparation: inspect the available installed Chrome version and official page/worker/MV3 CSP/WASM/module requirements; propose the exact target/minimum, local packaging method, any exact candidate tooling versions, owned disposable fixture, execution evidence and cleanup plan for review. No dependency/browser installation, extension loading, browser profile/policy/security-setting change, main dependency/source/schema/CI edit or adoption. Return the concrete execution approval before running the fixture.

This request is prospective; no M2.1b work begins here. The concrete fixture/target/tooling must be approved before execution. Adoption is separately gated by M2.2. M1 hosted acceptance stays at the exact published SHA/account restriction, independent of this local evaluation. Stop before M2.1b/adoption, M3 or further Git publication.
