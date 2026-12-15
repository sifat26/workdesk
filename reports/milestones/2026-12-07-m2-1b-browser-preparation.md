# M2.1b - Read-only browser preparation and execution proposal

**Local date:** 2026-12-07 (UTC+06:00)  
**Outcome:** **Preparation COMPLETE; execution UNAPPROVED / NOT RUN.** The user accepted [M2.1a](2026-12-07-m2-1a-node-crypto-evaluation.md) and authorized read-only preparation with documentation-only repository outputs. No prospective tooling artifact was downloaded or installed, browser launched/attached, extension fixture created/loaded or cryptography executed in this task. [ADR-021](../../docs/DECISIONS.md) records this scope. This document proposes one bounded execution route; it does not adopt a candidate, implement a product extension or approve a production KDF/security claim.

M1/M1.4b remain **incomplete**. CI resumption point: [private sifat26/workdesk](https://github.com/sifat26/workdesk), published M1 SHA **5b462263326ad50f54c37ecc8fc1057a9510d309**. [The publication report](2026-12-07-m1-4b-private-publication.md) records the account restriction and zero Actions runs. Linux/hosted acceptance remains **NOT RUN**; no account/workflow action, staging, commit or push occurred here.

## 1. Inspection, preservation and actual findings

Read AGENTS and mandatory project/security/architecture/API/schema documents, the complete M2 plan, extension architecture, planning/publication reports and complete M2.1a report/evidence. Inspected actual manifests, workspace graph, shared/compiler configuration, existing tests and Git. The actual graph remains root, API, configuration and shared schemas; there is no web/extension/crypto app, bundler, browser driver or browser API types package. Existing Node probes were not repeated.

Before edits, captured an independent restorable snapshot of **101 current files / 922,506 bytes**, including all **8 inherited tracked modifications / 4 untracked documents**. This preserves current bytes rather than relying on HEAD. Snapshot and SHA-256 inventory remain in task session storage, outside the repository. Baseline JSON SHA-256: **1c17ad8c26314338a62c8ce342e4985201f7a3425b61173a8e789d6cd2d17942**. The index was empty, main/origin/main matched the published SHA, one commit existed, and origin/upstream were unchanged. No secret values or private environment/profile data were read.

Read-only Chrome discovery inspected bounded standard installation locations, HKLM/HKCU App Paths and executable/version/PE/signature metadata. It found one deduplicated candidate:

| Property | Observed metadata, not an executed runtime |
| --- | --- |
| Distribution/vendor | Google Chrome / Google LLC; installed branded Chrome, not a verified Chrome for Testing installation |
| Executable | `C:\Program Files\Google\Chrome\Application\chrome.exe` |
| Product/file version | **158.0.8127.108** |
| PE architecture | **0x8664 / x64** |
| Authenticode | **Valid**, Google LLC signer |
| SHA-256 | `B0E30C8A3B531DEE8F5688DA8DAC56C8D3BEEF311D45AD4F304830F47DFC6CE7` |
| Unverified | Actual launched version, channel/release policy, fixture compatibility and all browser execution |

No personal profiles, history, cookies, credentials, installed-extension inventory or existing browser windows were inspected. This is a shared environment, not a dedicated sandbox. Executable metadata does not establish that other Chrome variants can never exist outside the bounded search.

## 2. Recommended browser route and required manual interaction

Use the **existing signed Chrome 158.0.8127.108 x64**, a new uniquely owned disposable profile and **manual Load unpacked**. No browser driver, Chrome for Testing download, remote-debugging port/pipe or browser installation is proposed. Recheck executable identity before future launch; if it changed through automatic update, report the new metadata and obtain approval for the changed target instead of silently substituting it. The fixture's proposed minimum is **Chrome 158**; execution on this one build would not certify every Chrome 158+ release.

Official requirements verified during preparation:

- The supported manual path is `chrome://extensions` -> Developer mode -> Load unpacked. The user must perform those actions **inside the owned disposable profile** and select only the recorded fixture paths. If organizational policy prevents loading, stop; do not change policy or switch distributions.
- Branded Chrome removed `--load-extension` in **137**; Chromium/Chrome for Testing retain different support. Do not use that flag for this target or infer support from Chromium automation examples.
- Since Chrome **136**, remote debugging needs a nonstandard user-data directory; Chrome recommends Chrome for Testing for automation. This proposal needs neither a debugging endpoint nor an automation package. DevTools opened manually in the owned profile is a separate lifecycle observer, not a remote attachment.
- A nonstandard `--user-data-dir` creates an independent profile. Do not sign in, import a profile, enable sync, accept unrelated account prompts or open personal pages. Manual Developer mode/unpacked registration is confined to that disposable profile; no personal/global policy or security-setting change is approved.
- MV3 registers its worker using `background.service_worker` in the manifest. Static ES module imports require `type: "module"`; dynamic `import()` and import assertions are unsupported there. Never substitute website `navigator.serviceWorker.register()` for this registration.
- Default MV3 CSP disallows WASM. The self-only minimum permits `'wasm-unsafe-eval'`; general `'unsafe-eval'`, remote executable assets, sandbox bypasses and disabled browser security are excluded.
- Service-worker globals are lost on shutdown. Idle termination is normally around **30 seconds**; events/API calls and DevTools can keep it alive. A worker inspected in DevTools is not natural-idle evidence.

Manual loading, a displayed extension ID, real worker registration and direct context observations must be retained before any MV3 result is credited. No claim of browser readiness follows from metadata or these official requirements alone.

## 3. Exact proposed isolated package graph

Keep existing Node **24.16.0**, pnpm **11.7.0**, TypeScript **6.0.3** and Node types **24.19.4**. Reuse the existing executables; do not upgrade or install them globally. The disposable probe would have these **five exact direct packages** and **one required exact transitive**, outside the workspace graph:

| Package | Proposed role and engine/platform constraints | Required dependencies / installation lifecycle |
| --- | --- | --- |
| libsodium-wrappers-sumo **0.8.4** | Evaluated candidate, ISC; no declared engines | Sole range `libsodium-sumo ^0.8.0`; pin the physical wrapper-owned resolution to **0.8.4**; no declared lifecycle scripts/peers |
| libsodium-sumo **0.8.4** | Evaluated C/WASM candidate, ISC; no declared engines | No declared dependencies/peers/lifecycle scripts |
| typescript **6.0.3** | Existing pinned compiler, Apache-2.0; Node `>=14.17` | No runtime dependencies or install hooks; published build/test/development scripts are not run or installed as dependencies |
| @types/node **24.19.4** | Existing pinned host-runner typing, MIT; TS minimum **5.6**, no declared Node engines | `undici-types >=7.24.0 <7.24.7`; no installation scripts/peers |
| **@esbuild/win32-x64 0.28.2** | **Only newly proposed tool**: native Windows x64 CLI, MIT, Node `>=18`, `os: win32`, `cpu: x64` | No declared dependencies/peers/scripts; invoke its explicit `esbuild.exe` path, not a nonexistent package-manager bin alias |
| undici-types **7.24.6** | Required transitive of Node types, MIT; no declared engines | No declared dependencies/peers/install hooks; fix the exact resolution in the private lock/override |

No Chrome API types, browser driver, test framework, bundler JS wrapper, polyfill or other direct/transitive dependency is proposed. The published `esbuild 0.28.2` JS wrapper has a postinstall installer and **26** optional platform packages. The chosen native package avoids that installer and service process. Official esbuild documentation lists native downloads; its Unix `curl | tar` recipe is not a Windows instruction. Use pnpm's scripts-disabled extraction and a verified absolute `.exe`, without WSL or hand-running an installer. Direct native packaging is intentionally version/platform specific and cannot use esbuild plugins; CLI compatibility is an execution gate.

Exact new-tool registry facts: gitHead **609683d892977362a0f99026cb74b96263d728a9**, archive **3 files / 11,695,109 unpacked bytes**, SHA-1 **b21affb804cc167c133d95f45b3a1dc1323b9a87**, SRI **sha512-5ebpxr3nWMzrL/rnUI755Jkuee0bHL/Gq0WTF9lvcpv73wAp5eu8MfBUgWK9bhWvZjj7yX8etf/8tI8Ney695g==**. The matching published esbuild platform metadata records expected native SHA-256 **c7bee37877d0aa6a046e52783fa0a2cf1a9ce5579d68bb3083bda99d4bff18ef**. These are read metadata, not a locally verified downloaded binary. Registry signatures/provenance are advertised; no local attestation verification or esbuild security audit is claimed.

**Future verification gate:** requery all six exact-version metadata records and relevant advisories before downloading/executing anything; compare licenses, engines, dependency graph, tarball SRI/SHA-1, safe archive paths and per-file hashes against retained evidence. Compare lockfile integrities, exact physical resolutions and esbuild binary SHA-256; record `esbuild.exe --version` only after checks. Record any provenance verification separately from advertised metadata. Stop on mismatch, undeclared package/script, engine/peer failure or incompatibility; no alternate pin or optional installation workaround.

Use unique private pnpm store/cache/config/home/temp paths. Reject inherited `NODE_OPTIONS`, `NODE_PATH`, `ESBUILD_BINARY_PATH` and conflicting package/config/proxy overrides without printing their values; restricted child environment/PATH contains only the approved local tools and required Windows facilities. Do not read personal npm/Git/browser credentials. Scripts disabled, strict peers/engines and store integrity checking remain mandatory. Generate the private lock using metadata, verify it, then perform fresh and repeat frozen scripts-disabled installs. No workspace install or shared store deletion.

The historical C **1.0.12/1.0.13** audit does not cover the complete current **C 1.0.22 / npm 0.8.4 / WASM / browser / MV3 / WorkDesk** stack. M2.1a OSV/npm queries returned no entries; GitHub advisory API returned **HTTP 403/unavailable**. No fresh advisory clearance was obtained here. Future unavailable coverage must be recorded and surfaced; never relabel it a clean scan or an audited stack. The accepted gap is evaluation-only.

## 4. Prospective files, strict typing and packaging

**All paths in this section are PROPOSED / NOT CREATED.** One absolute unique root such as `%TEMP%\workdesk-m2-1b-<run-id>` would contain `ownership.json`, `probe`, `profile`, `store`, `cache`, `config`, `tmp` and `evidence`. Resolve the actual root once, reject preexistence/reparse escapes and retain its identity. No fixture goes in `apps`, workspace packages or the repository.

Prospective `probe` inventory:

- `package.json`, `pnpm-lock.yaml`, isolated pnpm configuration; `tsconfig.base.json`, `tsconfig.page.json`, `tsconfig.worker.json`, `tsconfig.mv3.json`, `tsconfig.host.json`.
- `src/shared/vectors.ts`, `cases.ts`, `protocol.ts`; `src/page/page.ts`, `mv3-controller.ts`, `fault-observer.ts`; `src/worker/worker.ts`; `src/mv3/service-worker.ts`; static fault-entry/bootstrap modules for missing RNG and post-ready provider failure.
- `fixtures/vectors.json`, pinned upstream C/expected outputs and ISC license copied byte-identically from M2.1a; local `page.html`, `mv3.html`, `fault.html`, self-hosted stylesheet and three explicit manifest variants.
- Typed host `src/host/runner.ts` and `server.ts`, plus `host/browser-job.ps1` using built-in Windows/.NET facilities for owned processes; no native/package download for that helper.
- Generated `dist-page`, `dist-worker`, `dist-mv3`, `dist-host`; packaged `site`, `extension-normal`, `extension-no-rng`, `extension-no-wasm`; per-entry metafiles, asset hashes, sanitized results and observer records under evidence. Every generated file must have a recorded source/generator identity.

Copy all applicable current shared strict options, checking effective configs against the actual [base](../../packages/config/tsconfig.base.json): ES2023 target, NodeNext module/resolution, strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, noImplicitOverride, noFallthroughCasesInSwitch, noUncheckedSideEffectImports, noUnusedLocals/Parameters, forceConsistentCasingInFileNames, isolatedModules and verbatimModuleSyntax. Explicit **skipLibCheck:false / noEmitOnError:true**, ESM package type, bounded rootDir/outDir and separate no-emit/emission commands. No suppression, stub, declaration/loader patch or compiler downgrade.

Page config uses `lib: ["ES2023", "DOM", "DOM.Iterable"]`, `types: []`; dedicated-worker and MV3 configs separately use `lib: ["ES2023", "WebWorker"]`, `types: []`. Only the host config uses `lib: ["ES2023"]`, `types: ["node"]`. Do not merge DOM/WebWorker globals, leak Node globals into browser code or change shared/API compiler settings. Use actual platform constructors/guards to narrow dedicated/service-worker globals and validate unknown messages; no handwritten ambient Chrome API declaration or unsafe global cast. This exact proposed fixture has **not compiled**; declaration/global compatibility must pass during execution.

Use standard **ServiceWorkerGlobal.message + MessageChannel** for the disposable MV3 controller, avoiding Chrome API calls and their extra type graph. Chrome officially supports this alongside extension messaging and recommends extension messaging normally; the fixture-specific reason is a narrow standards-only page/worker feasibility probe without an API types dependency. This is not a product messaging decision. The controller must discover the **manifest-created** registration using `navigator.serviceWorker.getRegistration()` and inspect its active script URL, scope and extension ID. It must never call `register()` or fall back to a website/mock/Chrome runtime handler. **Discovery, message wake and restart support for this exact target are UNVERIFIED acceptance gates**; stop if they fail rather than silently adding typings or another route.

Register the worker message listener synchronously at top level; await readiness inside a bounded handler using `event.waitUntil`. Validate a finite action allowlist, request ID, lengths, one response port and a real same-extension client whose full URL matches the expected `chrome-extension://<loaded-id>/mv3.html` protocol/host/path (do not rely on opaque-origin string equality). Close every port after response/timeout. No persistent port, heartbeat, storage, content script or arbitrary decrypt/key-transfer request. Messages carry public test selectors/results and key-presence booleans only.

After real `tsc` emission, package the emitted ESM entrypoints using native esbuild with browser platform/Chrome158 target, no splitting, no plugins, minification or transforms that alter crypto behavior. Use only `--external:crypto` to retain the raw package's existing **Node-only `require("crypto")` branch**; no Node shim, `define`, `inject`, replacement crypto, `global`/Buffer polyfill or patched loader. Ordinary browser CSPRNG must satisfy the real dependency. The preserved branch is a known source exception, not permission for a runtime bare import; scan/review each bundle and metafile for only that unreachable Node require, no external ES imports/dynamic imports/eval/remote executable URLs. Browser invocation of that branch or a request for `crypto` fails the gate. If esbuild cannot preserve the public loading path without other changes, stop.

The exact upstream ESM embeds WASM; there is no separately approved `.wasm` download. Serve/package complete local bundles and local vector modules; no import maps, JSON import assertions, CDN, data/blob executable URLs or remote assets. `vectors.ts` is generated from the verified public JSON without calculating new expected values. Typechecking and actual `tsc` emission precede bundling because esbuild does not typecheck.

## 5. Exact normal manifest, assets and page policy

**Proposed / NOT CREATED / NOT LOADED:**

```json
{
  "manifest_version": 3,
  "name": "WorkDesk M2.1b disposable feasibility probe",
  "version": "0.0.1",
  "minimum_chrome_version": "158",
  "background": {
    "service_worker": "service-worker.js",
    "type": "module"
  },
  "content_security_policy": {
    "extension_pages": "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; object-src 'self'; worker-src 'self'; connect-src 'none'; style-src 'self'; img-src 'none'; frame-src 'self'; base-uri 'none'; form-action 'none';"
  }
}
```

No `permissions`, `host_permissions`, `optional_permissions`, content scripts, externally_connectable, web_accessible_resources, storage, alarm, debugger, offscreen or persistent-background entries. `mv3.html` and local scripts are opened manually by the recorded extension ID; no popup or permissions are needed. Assets are manifest, local HTML/CSS, page/controller/observer bundles, dedicated-worker bundle and service-worker bundle, with embedded WASM/public vectors and license notices. The two failure-only extension directories have distinct names and the same layout; `extension-no-rng` changes only the worker entry to its ordered local entropy-fault bootstrap; `extension-no-wasm` removes **only** `'wasm-unsafe-eval'`. Load/unload one variant at a time. These are dependency failure tests, not a relaxed normal policy.

The separate **ordinary browser page** uses a bounded built-in Node HTTP helper on dynamically allocated **127.0.0.1 only**, with exact Host checking, route/file allowlists, GET/HEAD only, no listing/proxy/POST/redirects, traversal/reparse rejection, max 4 simultaneous requests, 2 MiB per static response, 5-second request and 30-minute lifetime limits. CSP mirrors the self-only policy above, with `object-src 'none'`; the no-WASM route omits the WASM allowance. `Cache-Control: no-store`, explicit MIME and `nosniff` prevent accidental cache/MIME substitutions. Public vectors are embedded locally, so `connect-src 'none'` is sufficient. No extension host permission for loopback is requested; page/worker testing and the extension controller are independent contexts.

## 6. Planned commands and manual sequence

**Every command/action below is PLANNED / NOT RUN. No listed future script exists yet.** `$ProbePath` is the future `probe` child of the verified owned root, never the repository; `$Node` and `$Pnpm` are the existing explicit pinned executables. The host runner must record actual full argument vectors, deadlines, exit codes and hashes, not shell-success-shaped placeholders.

```powershell
$Node = 'C:\nvm4w\nodejs\node.exe'
$Pnpm = 'C:\nvm4w\nodejs\node_modules\pnpm\bin\pnpm.cjs'
Set-Location -LiteralPath $ProbePath
& $Node $Pnpm install --lockfile-only --ignore-scripts --strict-peer-dependencies --config.engine-strict=true
# Verify the six-package lock, artifact integrity and private config before installation.
& $Node $Pnpm install --frozen-lockfile --ignore-scripts --strict-peer-dependencies --config.engine-strict=true
& $Node $Pnpm install --frozen-lockfile --ignore-scripts --strict-peer-dependencies --config.engine-strict=true
& '.\node_modules\@esbuild\win32-x64\esbuild.exe' --version
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.page.json --noEmit
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.worker.json --noEmit
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.mv3.json --noEmit
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.host.json --noEmit
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.page.json
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.worker.json
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.mv3.json
& $Node '.\node_modules\typescript\bin\tsc' -p tsconfig.host.json
& '.\node_modules\@esbuild\win32-x64\esbuild.exe' '.\dist-mv3\mv3\service-worker.js' --bundle --platform=browser --format=esm --target=chrome158 --conditions=browser --external:crypto --outfile=extension-normal\service-worker.js --metafile=evidence\service-worker.meta.json
& $Node '.\dist-host\host\runner.js' package-and-verify
& '.\host\browser-job.ps1' -ProbePath $ProbePath -ChromePath 'C:\Program Files\Google\Chrome\Application\chrome.exe'
& $Node '.\dist-host\host\runner.js' verify-results
& $Node '.\dist-host\host\runner.js' retain-and-clean
```

Stop immediately on any nonzero result; do not run subsequent commands after a failed gate. `package-and-verify` would apply the displayed esbuild options to the other explicit page/dedicated-worker/controller/fault entries and both failure variants, inventory outputs and reject unexpected packages/assets/imports. The shown MV3 command is the concrete packaging pattern, not a claim that one bundle covers every context. The supervisor runs the HTTP helper and Chrome, waits for actual helper readiness and stops both before result verification/cleanup. No `pnpm test:mv3` placeholder or Node simulation is credited as a browser test.

The intended Chrome argument vector, supplied by the owned-process supervisor rather than a shell launch, is:

```text
chrome.exe --user-data-dir=<exact-owned-profile> --no-first-run --no-default-browser-check chrome://extensions/ http://127.0.0.1:<inspected-dynamic-port>/page.html
```

No `--load-extension`, `--no-sandbox`, security/CSP disabling, debugging endpoint, personal profile or background extension install. If Chrome requires unrelated terms/system changes, stop. During the approved future run the user would:

1. Verify the new profile/owned process identity; view `chrome://version` only in it to record actual version and owned profile path. Before loading any extension variant, run the ordinary page and dedicated-worker normal/fault groups one at a time; terminate each worker and close/destroy each test context before the next. Save only their public/sanitized results.
2. Enable Developer mode in the owned profile and load `extension-normal` manually. Record ID, path, manifest, registration/worker URL and permissions display. Open `chrome-extension://<recorded-id>/mv3.html` and run the actual MV3 group via standard messaging. A controller timeout is a failure, never a pass.
3. Collect only fixture-origin results/Network/CSP observations. Run the explicit lifecycle controls below, with all worker DevTools closed for the natural-idle attempt.
4. Unload normal; sequentially load only the recorded failure variants to exercise the real MV3 initialization failures. Ordinary page/dedicated-worker fault contexts are similarly isolated. Capture sanitized dependency/CSP errors before removing each variant.
5. Copy/download only the allowlisted synthetic/public result JSON to the exact owned evidence directory; no automatic writes outside it. Close the owned browser when prompted, then let the supervisor verify complete closure and teardown. The observer marks missing/manual steps NOT RUN.

## 7. Public vectors, context separation and failure criteria

Reuse accepted public fixture SHA-256 **f9865f2565ef3d4041117f84c833e84df36c3db3de8d5323105697d96aef6d83** and upstream C commit **33cc75ab1565d9dcbe808354191bd572ad6b64d0**, preserving attribution/license and exact inputs/expected outputs. Reverify source hashes before use; do not regenerate expected bytes through the candidate.

| Known answers, separately in each actual context | Exact mapping |
| --- | --- |
| XChaCha20-Poly1305 with/without AAD, **2 cases** | Public default object's encrypt/decrypt APIs; 32-byte key `80..9f`, 24-byte nonce `07000000404142434445464748494a4b4c4d4e4f50515253`, 12-byte AAD `50515253c0c1c2c3c4c5c6c7` or null, 114 ASCII bytes, 130-byte combined ciphertext/tag; compare exact expected bytes |
| Argon2id high-level pwhash, **3 cases** | 127-byte binary public password; first 16 decoded salt bytes `5541fbc995d5c197ba290346d2c559de`; 155-byte output; algorithm **2**, v1.3/version19, p=1, no secret/AAD; `tv[0]` ops5/mem7,256,678 expected line1, `tv2[0]` ops4/mem397,645 line9, `tv2[1]` ops3/mem397,645 line10 |

These fixed public costs are conformance inputs, **not production profiles**. Do not claim RFC 9106's p=4/secret/AAD vector runs unchanged through this narrower API. Ordinary page, `DedicatedWorkerGlobalScope` and manifest-created `ServiceWorkerGlobalScope` each identify their actual context, secure context, platform/version, default readiness, C version **1.0.22**, constants **32/24/16/16**, algorithm **2**, real secure RNG and WASM availability. A label in a Node result is not a context observation.

Plan **28 normal checks per context / 84 total**: three browser-specific context/readiness/constants/RNG/owned-buffer-clearing compatibility checks, five known answers and the same 20 bounded M2.1a misuse/round-trip cases. Cases include altered key/AAD/nonce/ciphertext/tag; ciphertext lengths0/15/129; key31/33, nonce23/25, salt15/17; operations0, memory0, algorithm99, output1; wrong password/salt cannot open ciphertext; empty/binary round trips use fresh 24-byte CSPRNG nonces. Compare bytes in memory; output case IDs, counts, durations and sanitized categories, never generated keys/plaintext. Final executed counts/skips/failures must be reported separately by context, not inferred from this planned total.

Plan **three genuine dependency-failure checks per context / nine total**, outside normal positive groups:

- **Missing secure RNG before import:** fresh page/worker/MV3 entry imports a local test-only bootstrap before the unmodified public dependency. Remove the configurable global crypto provider using a checked standard property operation, then observe the dependency's real import/readiness failure. If the property cannot be changed or ordering is not verified, mark BLOCKED; an observer's own throw is not the expected failure. Static imports remain static; no unsupported MV3 dynamic import or upstream loader patch.
- **Provider fails after ready:** in a fresh context, await real readiness, replace only its configurable `getRandomValues` with a test fault provider, then call the actual `randombytes_buf(32)`. Require a counted provider invocation, propagated failure and no returned bytes/unlocked state. Restore only where that context survives, then destroy it. This is API-boundary fault injection, not a crypto implementation/fallback.
- **WASM/CSP initialization fails:** new page/worker responses and the separate MV3 no-WASM manifest omit only the WASM permission. Require the actual browser CSP/WASM rejection from the packaged dependency and absence of success/output. MV3 registration failure is expected for this negative variant; capture the real registration/CSP error. A timeout, generic unrelated throw, missing file or mock WebAssembly error is insufficient evidence.

Fault contexts are disposable and cannot contaminate normal tests. Confirm normal CSP/entropy again when returning to normal. No invalid operation may produce partial plaintext, a passed result or synthetic unlocked state. Node failure tests are historical evidence only and are not repeated or substituted here.

## 8. Worker restart and natural lifecycle evidence

No production key lifecycle is implemented. The normal worker has only a **synthetic 32-byte volatile canary key**, a nonsecret per-start ID and an initially locked state. A user-triggered command can populate that canary in worker memory; responses disclose presence/locked booleans and start ID only. Nothing is persisted or transferred to the page. Explicit lock clears owned mutable arrays best-effort; termination tests demonstrate loss of accessible state, not guaranteed memory erasure in GC/WASM/OS copies.

Require three distinctly reported observations:

1. **Debugger keepalive control:** open the actual worker DevTools, populate canary and observe unchanged start ID/key presence after 45 seconds. This documents instrumentation effects; it does not satisfy idle acceptance.
2. **Explicit stop/restart:** record the pre-stop start ID/canary. Use the owned profile's extension-page DevTools Application -> Service Workers Stop control, capture stopped state and close DevTools. A single standard message from the already-open controller must wake the **manifest** worker with a changed start ID, locked state and absent canary; a follow-up public known answer verifies usable readiness. If this Chrome panel/registration route is unavailable, record a blocker rather than using a mock or claiming a reload is the same test.
3. **Natural idle:** repopulate canary, close all relevant DevTools, close every message port, finish all pending waitUntil work and stop fixture timers/messages/fetch/API activity. Observe the extension page's worker **inactive** status without inspecting it, after at least 45 seconds and within a **90-second** observation window. Record before/after timestamps and inactive UI. Then send one message from the already-open controller; require a new start ID, locked/absent canary and a subsequent public known answer. Merely waiting or clicking Inspect (which wakes/keeps alive) is not termination proof. If no natural inactivity is observed, this gate is BLOCKED/NOT DEMONSTRATED, even if explicit Stop works.

Also terminate a dedicated worker explicitly and create a new real worker; verify a fresh locked/absent-canary state and closed ports. Do not equate this explicit operation with MV3 natural suspension. Never keep keys alive with timers, ports, alarms, debugger APIs, offscreen documents or session storage. No encrypted recovery/protocol security claim follows from losing a disposable canary.

## 9. Resource limits, executable provenance and result evidence

Future execution is serial: **one crypto operation and one active crypto test context at a time**. Maximum public pwhash allocation parameter **7,256,678 bytes**, operations **5**, output **155 bytes**; synthetic misuse KDF requests are at most **8,192 bytes / one operation**. No production-cost profiling, max-memory stress or real user data. Per operation **5 seconds**, readiness **10 seconds**, normal crypto case group **60 seconds**, each fault context **15 seconds**; the supervisor must enforce wall deadlines when a blocked main thread cannot honor a JavaScript timer. Normal context UI wrappers must yield between cases and record monotonic timings. The separately identified lifecycle observations have their own **45-second debugger control / 90-second natural-idle window**, within the total session deadline; they do not extend a crypto operation's bound. A timeout kills the owned run and fails acceptance; it does not turn a slow KDF into a passing negative test.

Propose a **30-minute** total owned runtime window including manual loading, **32** active process limit and **1 GiB total Job Object private-commit limit**, enforced before Chrome resumes. Record actual peak job commit, PID set, time/exit/limit events and lower-bound module/WASM observations. A Windows commit limit is not a bound on all machine/GPU/shared memory or a measured WASM heap. Any additional unavailable metric is NOT MEASURED; do not call process memory exact KDF/WASM usage. Exceeding a limit blocks this run; do not loosen limits automatically or disable Chrome sandboxing to make it fit. Cap stdout/stderr **1 MiB each**, result JSON **256 KiB/context**, retained evidence **32 MiB**.

Inspect esbuild metafiles and every executable asset hash. Record only local `http://127.0.0.1:<port>/...` or `chrome-extension://<owned-id>/...` executable URLs, full static asset inventory, requested URLs/MIME/CSP/violations and actual module/WASM success/failure. Own HTTP helper logs must match the allowlist. Capture DevTools Network for the tested page/dedicated worker and an instrumented MV3 diagnostic pass; close it before idle acceptance. Runtime crypto has no database/storage/network call and CSP denies connect; do not claim this is a hard network sandbox or that Chrome's unrelated background services made zero outbound requests. A fresh profile/no sign-in minimizes exposure; no global firewall/browser setting is changed.

Retain source/config/private lock and dependency/artifact identities, generated/public vectors, manifests/CSP, exact command records and output/exit codes, context/case counts, browser metadata plus executed version, registration/worker evidence, public result IDs, durations/peak job commit, sanitized error categories, natural/explicit/debugger observer evidence, ownership/closure/cleanup checks. Strip generated canary/key bytes, passwords, plaintext user data and unrelated browser diagnostics. Public expected vector bytes can remain with their source/license; generated random key/nonce material stays in memory. Record actual cache/store reuse and repeated module loads honestly; no Node/Turbo cache pass is browser evidence.

## 10. Owned-process isolation and exact cleanup proposal

Use a future built-in PowerShell/.NET Win32 helper, not a downloaded driver. Create an unnamed/uniquely owned Windows **Job Object**, configure kill-on-job-close, finite limits and **no breakaway flags**, create the exact Chrome/HTTP children **suspended**, assign them to that owned job and verify membership **before resuming**. Preserve native handles/PIDs/creation times; confirm actual profile path/root and helper listener identity. Stop if assignment/nested-job/Chrome startup fails or a fixture process is outside verified ownership. Do not fall back to attaching an existing browser or process-name killing.

The supervisor retains the job handle independently of the browser. Existing personal Chrome/other users' processes are never members and are not terminated. Before fixture runtime, focused helper checks must prove descendant membership, forced closure and visible cleanup-failure reporting using only tiny uniquely owned test children; do not credit a terminate request or root PID exit as closure.

Finally: close fixture ports/contexts, request helper shutdown and ask the user to close owned browser windows; allow **10 seconds** graceful closure. If needed, terminate **only the verified owned job handle**, allow **5 seconds** forced closure, then **5 seconds** to query active-process/PID membership, wait native child handles and close captured streams/helper sockets. Require job active count **0**, creation-aware owned process absence, helper listener closed and no open owned output/child handles before directory removal. A failed query, timeout/race or nonzero result is a cleanup failure: retain exact remaining paths and evidence, report BLOCKED and do not broaden termination or delete files still in use.

Retain allowlisted reproducible evidence in the session directory outside the repository and hash/verify the retained copy before removing its scratch original. Remove only the exact ownership-verified `probe`, `profile`, `store`, `cache`, `config`, `tmp` and scratch `evidence` children, then the recorded `ownership.json` file after its identity is retained. Reject reparse points, unexpected children and shared paths. Delete the uniquely owned scratch parent only after every recorded child is absent and it is empty; verify absence independently. No broad/temp-root deletion, shared cache cleanup, personal profile removal, browser uninstall or system-setting change. The retained evidence is not a profile dump; disposable browsing data is removed rather than archived. No fixture/profile/process/helper exists now, so no browser cleanup was performed in this preparation.

## 11. Pass/fail gates and approval boundary

M2.1b can complete only after actual approved execution proves **all** of: exact artifact/physical resolutions and strict installs; four strict target checks and emitted builds; reviewed local packaging/CSP; real page, dedicated worker and manifest MV3 vectors/misuse; genuine dependency failures; secure RNG/readiness; local executable provenance; finite measured resources; dedicated-worker reset; debugger control, explicit stop and observed natural MV3 restart locked without the canary; verified owned process/socket/handle closure and exact cleanup. Record actual counts/exits; no skip/mock/ordinary page/Node result substitutes for a missing MV3 criterion. Preparation can complete while every one of those execution gates remains NOT RUN.

If target typing, native packaging, standard manifest-worker messaging, failure injection, manual UI, natural idle, limits or ownership mechanisms fail, stop at that precise gate. Do not add a driver/types package, use an alternative browser, patch declarations/loader or relax compiler/CSP/process checks without another reviewed approval. M2.1b success would still not adopt the candidates or authorize M2.2/product cryptography, recovery, authentication, production KDFs, publication or deployment.

**Precise proposed approval:** Approve bounded M2.1b execution using installed signed Chrome 158.0.8127.108 x64 with an owned disposable profile and manual unpacked loading, exact libsodium wrapper/core 0.8.4 and native @esbuild/win32-x64 0.28.2 with the existing pinned Node/pnpm/TypeScript/Node types, the six-package isolated graph, strict page/worker/MV3 fixtures, public-vector/failure/lifecycle evidence and finite owned-process cleanup specified in this report, without adoption or main dependency/source/schema/CI or Git publication changes.

## 12. Documentation inventory and actual validation

Modified seven existing documents: [M2 plan](../../docs/M2_IMPLEMENTATION_PLAN.md), [extension architecture](../../docs/EXTENSION_ARCHITECTURE.md), [security](../../docs/SECURITY.md), [roadmap](../../docs/IMPLEMENTATION_ROADMAP.md), [current status](../../docs/CURRENT_STATUS.md), appended [decision log](../../docs/DECISIONS.md) and [latest session](../latest-session.md). Created this dated report. **No deletion.** Earlier dated reports and inherited non-target edits remain preserved; no application, main manifest/lockfile, shared/API compiler, source, schema or workflow change.

Actual operations/checks in this preparation:

| Operation | Actual result |
| --- | --- |
| Git/status/index/HEAD/remotes and mandatory repository/evidence reads | Read-only; initial main/origin/main/sole commit unchanged, zero staged |
| Bounded executable metadata discovery | PowerShell exit **0**; one Chrome candidate above; no browser launch |
| Independent preservation capture | Pinned Node helper `m2-1b-preparation-preservation.mjs capture`, exit **0**, 101 files / 922,506 bytes |
| Official docs/metadata/source research | Public browser/Windows/esbuild/package records read statically; prospective tooling artifacts not downloaded |
| Retained public-loader snippet inspection | Initial `node -e` shell quoting error, exit **1**, before any file/module/candidate execution; corrected here-string static-reader command exit **0**; no cryptography |
| Documentation readback/local links | Pinned Node `m2-1b-preparation-documentation-check.mjs`, exit **0**; **235 local links / 10 heading fragments across 13 documents / 0 invalid**, fatal UTF-8/newline/conflict checks pass; 128 external references recorded, not revalidated |
| Independent final preservation | Pinned Node `m2-1b-preparation-preservation.mjs verify`, exit **0**; **94 unchanged originals / 7 modified / 1 created / 0 deleted / 102 total**; all **43,031** earlier decision bytes, index/sole commit/main/origin/upstream preserved |
| Editor diagnostics | No errors reported in all **8** changed documents |
| Prospective isolated install / no-emit / emitted build / packaging | **NOT RUN / NOT RUN / NOT RUN / NOT RUN** |
| Actual page / dedicated worker / MV3 / lifecycle / crypto failures | **NOT RUN / NOT RUN / NOT RUN / NOT RUN / NOT RUN** |
| Main format / lint / typecheck / build | **NOT RUN / NOT RUN / NOT RUN / NOT RUN**, unchanged application |
| Main configuration / API / PostgreSQL / completed Node probe | **NOT RUN / NOT RUN / NOT RUN / NOT REPEATED** |
| Actual Linux / hosted CI | **NOT RUN / BLOCKED**, independent M1 gate |

Validation helpers and their hashed JSON records are retained in task session storage; invoke them with the explicit existing `C:\nvm4w\nodejs\node.exe`. `capture` ran once before edits; `verify` and the documentation helper were rerun after final result edits. Final Git: **8 tracked modifications / 5 untracked documents / 0 staged**, sole HEAD/origin/main **5b462263326ad50f54c37ecc8fc1057a9510d309**, same origin/upstream; none of the later documents is published or CI-tested. Only M2.1a is checked complete; all five future phase boxes and overall M1/M2 remain unchecked.

One exploratory file read used a nonexistent nested compiler path; the actual existing `packages/config/tsconfig.base.json` was then found and read. No missing mandatory document was inferred or fabricated. Main suites were not rerun solely for Markdown changes. No browser/fixture/helper/service was started by this task; only task read/check command processes ran to closure. Preparation limitations and next task are the execution gates above. Keep M2.1b unchecked and stop before execution.

## 13. Official sources and scope

Sources read 2026-12-07; living documentation can change. Public source reads are research, not executed compatibility or complete security review. No workspace/private code or user data was sent to public sources.

- Chrome [manual loading](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world), [official Chrome137 load-extension notice](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/1-g8EFx2BBY/m/S0ET5wPjCAAJ), [Chrome136 remote-debugging change](https://developer.chrome.com/blog/remote-debugging-port), [independent user-data directories](https://www.chromium.org/developers/creating-and-using-profiles/).
- Chrome [MV3 CSP/WASM](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy), [worker registration/static modules](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/basics), [standard/extension message distinction](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/events), [worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle), [manual debugging](https://developer.chrome.com/docs/extensions/get-started/tutorial/debug) and [inactive/DevTools observations](https://developer.chrome.com/docs/extensions/get-started/tutorial/service-worker-events).
- Exact [native esbuild metadata](https://registry.npmjs.org/@esbuild%2fwin32-x64/0.28.2), [unselected JS wrapper metadata](https://registry.npmjs.org/esbuild/0.28.2), [official native/install limitations](https://esbuild.github.io/getting-started/), [CLI/API](https://esbuild.github.io/api/), [pinned installer/platform source](https://github.com/evanw/esbuild/blob/609683d892977362a0f99026cb74b96263d728a9/lib/npm/node-platform.ts) and [pinned release history](https://github.com/evanw/esbuild/blob/609683d892977362a0f99026cb74b96263d728a9/CHANGELOG.md).
- Exact [TS6.0.3](https://registry.npmjs.org/typescript/6.0.3), [Node types24.19.4](https://registry.npmjs.org/@types%2fnode/24.19.4), [undici-types7.24.6](https://registry.npmjs.org/undici-types/7.24.6) metadata; [pinned worker library source](https://github.com/microsoft/TypeScript/blob/v6.0.3/src/lib/webworker.generated.d.ts). Node-only M2.1a strict success is retained historical evidence, not browser declaration proof.
- Unselected [official chrome-types0.1.468](https://registry.npmjs.org/chrome-types/0.1.468) was considered: no declared dependencies/install hooks, but generated current declarations reference DOM types and do not establish strict WebWorker-only compatibility. [@types/chrome0.3.10](https://registry.npmjs.org/@types%2fchrome/0.3.10) adds a ranged @types/har-format dependency. Neither package is proposed or approved; no artifact was installed/downloaded. Standard messaging avoids needing either in this fixture.
- Windows [Job Objects, ownership, nested jobs and limits](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects) and [owned child/pipe handling](https://learn.microsoft.com/en-us/windows/win32/procthread/creating-a-child-process-with-redirected-input-and-output). Official API support does not prove Chrome's nested-job execution in this environment; that remains a fail-closed execution prerequisite.
- Candidate exact metadata, public artifact/vector hashes, source mappings, historical assessment and limited advisory results are preserved in [M2.1a](2026-12-07-m2-1a-node-crypto-evaluation.md) and [the M2 plan's sources](../../docs/M2_IMPLEMENTATION_PLAN.md#11-research-sources-and-scope); they were read, not re-executed here.
