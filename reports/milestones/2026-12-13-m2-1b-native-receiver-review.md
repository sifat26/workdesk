# M2.1b native receiver and dependency review (2026-12-13)

**The static review is complete. Integration remains blocked.** The five reconstructed outputs match the pinned proof. Six reflection sites have matching public instance methods on the intended types. The review found a stale ownership check, two gaps in the v22 dependency map and confirmed the MV3 handshake blockers. No candidate source or retained fixture changed.

## Findings

1. **The generated ownership verifier uses an earlier observation.** [Preflight-Browser104-v21.ps1](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Preflight-Browser104-v21.ps1) lines 18-24 replace the verifier's per-denial query with a snapshot taken before `Session.Probe`. The reconstructed text takes that snapshot at line 38 and filters it after a denial. Its other CIM query at line 51 looks for root references. It cannot refresh the creation identity for the denied lookup. [ADR-032](../../docs/DECISIONS.md#adr-032---fresh-ownership-fallback-pid-8140-denial-stays-unresolved) records a [fresh per-denial lookup in the v12 adapter](2026-12-09-m2-1b-pid8140-ownership.md). The exact r3 path lacks that correction. Exit or PID reuse between observations remains possible. No live lookup was performed. Ownership clearance stays blocked.
2. **The platform inventory omits `advapi32.dll`.** The [job source](evidence/2026-12-08-m2-1b-next-attempt/runner-0af24d4f-aa30-4657-bfc1-134a9784efbf/Job.error5-diagnostic-v1.cs) calls `QueryOwnedImage` at line 181, declares `OpenProcessToken` at line 300 and calls it at line 309. The import survives the generated combination. The [v22 evaluation](evidence/2026-12-08-m2-1b-next-attempt/integration-closure-20261211-v22-a1/Evaluation-v22.json) omits this library from both the job's platform entry at line 38 and the general platform list at line 47. The source file itself is pinned.
3. **One conditional compilation path lacks a typed edge.** [WriterRuntime-v21.ps1](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/WriterRuntime-v21.ps1) lines 3-5 can compile the unmodified integrated broker with accounting, callback and capture sources when `WorkDeskBrokerV5` is absent. The normal r3 ordering defines the transformed broker first. The map records the other writer fallback at `WriterBindings-v21.ps1` line 5. It has no compilation or C# fallback edge from `WriterRuntime-v21.ps1` for those four inputs. All four files remain in the 114-source set. The existing 33 edge checks still pass.
4. **The MV3 faults cannot complete the required handshake through the selected UI.** The candidate starts a new bridge for each variant. Both fault pages lack the handshake action. Normal readiness still sends from `/controller104-v11.html` to a worker expecting `/mv3.html`. The [previous browser source review](2026-12-13-m2-1b-js-worker-wasm-review.md) documents the client URL checks.

## Receiver map

The [guarded candidate](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Browser104-v21.pending.txt) creates one callback holder and passes `StopOwned()` into the broker at lines 135-138. It attaches the job at line 148 and passes the broker into both pipes at line 150. The bridge constructor at line 68 receives the job and two write delegates.

| Caller | Intended receiver and signature | Static evidence |
| --- | --- | --- |
| [NativeBindings-v5.cs](evidence/2026-12-08-m2-1b-next-attempt/NativeBindings-v5.cs) lines 5-16 | `WorkDeskRepairJob.Force()` | The delegate reads the attached object when called. Before attachment it reports `NO RUNTIME STARTED`. After requesting shutdown it returns `FAILED`. The supervisor verifies cleanup separately. |
| Same file, lines 18-20 | `WorkDeskBrokerV5.Write(string, byte[])` | `ResultWriter` stores a `MethodInfo` for the broker and invokes it for result output. |
| [CapturePipe-v5.cs](evidence/2026-12-08-m2-1b-next-attempt/CapturePipe-v5.cs) lines 19-22, 54 and 62 | `Write(string, byte[])` and `Stop(string)` | The pipe retains the writer as `object`, looks up `Write` on submission and calls `Stop` on failure. |
| [ControlRouting-v21.ps1](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/ControlRouting-v21.ps1) lines 4-15 | `WriteControl(string, byte[])` and `Stop(string)` | The generated pipe prefixes the control name, sets the 2,048-byte bound and retains the failure callback. Its two allowed names are `request.json` and `completed.json`. |

Each target has one public instance declaration returning `void` in its expected sealed class. The [integrated broker](evidence/2026-12-08-m2-1b-next-attempt/OutputBroker-integrated-v6.cs) defines the methods at lines 108, 153 and 174. The job defines `Force` at line 394. `ControlWriter` at broker lines 171-173 directly binds `WriteControl` for acknowledgments. The deadline bridge binds `ownedJob.Force` directly. The operator also holds a typed job. These direct calls are separate from the six reflected calls.

The reflection sites use `GetType().GetMethod(name)` without a parameter signature or assembly check. The earlier `OutputBroker-v5.cs` has the same class name and three reflected method signatures. Method shape alone cannot identify the implementation. [Runtime104-v21.ps1](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Runtime104-v21.ps1) line 3 rejects an existing broker type. Control initialization and the two verifier helpers skip compilation if their named types already exist. Runtime receiver identity, PowerShell binding, exception propagation and actual cleanup remain unverified. In particular, the broker's `Stop` can itself throw while saving the emergency receipt. The inherited catch paths at lines 130, 151 and 169 call it before rethrowing. The standalone v33 tests provide no proof of primary error preservation on these paths.

## Native dependencies

The PowerShell syntax trees contain eight `Add-Type` sites in the selected preparation sources, including conditional paths. The review excluded the build and test tools from this count.

| Source and lines | Inputs | Reference names |
| --- | --- | --- |
| `Runtime104-v21.ps1` 8, 9 | Transformed broker, then raw accounting, callbacks and capture pipe | `System`, `System.Core` for both. Broker also uses `System.Web.Extensions`. |
| `ControlRouting-v21.ps1` 10 | Generated control pipe | `System`, `System.Core` |
| `Browser104-v21.pending.txt` 111 | Combined job, deadline, operator and socket source | `System`, `System.Core`, `System.Web.Extensions`, `System.Windows.Forms`, `System.Drawing` |
| `Verify-Workspace-v21.pending.txt` 14, 15 | Conditional `ReadOnlyProcess.cs` and `NoFollow.cs` | Compiler defaults |
| `WriterRuntime-v21.ps1` 4 and `WriterBindings-v21.ps1` 5 | Conditional integrated and older broker sources | `System`, `System.Core`, `System.Web.Extensions` |

For a local comparison, `AssemblyName.GetAssemblyName` read the five explicit names plus `mscorlib` from the installed .NET Framework v4.8 reference pack. All six report version `4.0.0.0` and neutral culture. `System`, `System.Core`, `System.Windows.Forms` and `mscorlib` have public key token `b77a5c561934e089`. `System.Web.Extensions` has `31bf3856ad364e35`. `System.Drawing` has `b03f5f7f11d50a3a`. The candidate passes filenames or uses compiler defaults. Its choice of reference files, runtime assemblies and actual Windows library images remains unknown.

| Original source | Declared DLLs and counts |
| --- | --- |
| `Job.error5-diagnostic-v1.cs` | `kernel32.dll` 21, `ntdll.dll` 2, `shell32.dll` 1, `advapi32.dll` 1 |
| `SocketOwnership.cs` | `iphlpapi.dll` 1 |
| `ReadOnlyProcess.cs` | `kernel32.dll` 4 |
| `NoFollow.cs` | `kernel32.dll` 4 |

Roslyn found **34 declarations across five DLLs**, with 28 distinct pairs of DLL and declared method name. The combined text preserves the 26 job and socket declarations in order. The eight verifier declarations remain in separate sources. The v22 platform edge names only the job as a producer. The general list includes `iphlpapi.dll`. The review did not resolve native entry points, inspect live processes or execute any import.

## Handshake sequence

`Start-Bridge` at candidate lines 61-74 checks the previous bridge, creates a fresh instance and prearms sequence 1. [Deadline.integrated-v5.cs](evidence/2026-12-08-m2-1b-next-attempt/Deadline.integrated-v5.cs) line 18 creates a separate event list per instance. Prearming calls `Publish` directly at lines 201-219. A readiness completion records its own case ID. The [inserted gate](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/Deadline104-v21.ps1) checks for a completed `bridge-handshake` before arming a different new request. Evidence transfer, bridge changes and finish also check the current bridge's events.

| Page | Sequence 1 | Next action and consequence |
| --- | --- | --- |
| Ordinary site | Candidate completes `host-initial-ready` at lines 186-188 | The site has a handshake button. Runtime success remains untested. |
| Normal extension | The controller tries `mv3-initial-ready` by messaging the worker | The worker's exact client check rejects the selected path under the expected client URL semantics. The controller requires readiness to settle before using its handshake button. |
| Both fault extensions | The initial controller action checks registration absence | The only buttons are grant, initial readiness, registration error and export. The error operation needs the current bridge's successful handshake. The native operator offers no handshake action. Earlier bridge events cannot satisfy the check. |

The fault scope starts before manual loading and lasts 15 seconds. Initial readiness has a 10-second deadline. A handshake operation has a 5-second deadline within the same scope. A later fixture correction needs evidence that the whole sequence fits the existing deadlines. Timing and browser APIs remain untested.

## Verification

- `git --no-optional-locks log -5 --format="%H %s"` and `git --no-optional-locks status --porcelain=v1` established HEAD `5b462263326ad50f54c37ecc8fc1057a9510d309` and 467 status entries. `Get-FileHash` verified the previous report, checker, index and original documents. The hash-checked v33 `Tree33` and `Measure33` functions reproduced 100,182,241 measured bytes. The preceding 17,639-byte checker brings the starting conservative raw total to 100,199,880. The carried charge is 1,783,014 of 2,150,000 bytes.
- `& 'C:\Users\sifat\AppData\Local\Temp\kilo\workdesk-native-review-20261213.ps1'` checked the independent recipe, ordered source list, evaluation, manifest, proof and **114/114** source pins, including the selected fixture files. All 33 declared edge strings matched. PowerShell parsed 30 original inputs plus the generated verifier. Roslyn parsed 11 original C# files and four generated texts with zero syntax diagnostics.
- Initial synthetic parser probes encountered assembly version mismatches. The first checker loaded Roslyn in PowerShell. It passed twice, then a repeat run terminated with a stack overflow. The final checker sends the reviewed texts as data to `workdesk-native-syntax-20261213.csx` under the installed Visual Studio 2022 `csi.exe` host. After removing two unsupported command flags, Roslyn 4.14 reproduced the syntax, signature and import counts. Only the checker ran. No candidate assembly was compiled, loaded or invoked. The handshake checks used source order and the selected button lists.
- The two temporary tools live outside the measured trees. The PowerShell script is 14,235 bytes with SHA-256 `d496e09ad9867f56e03f86be9ddc04675528e0c83b19a16ec11d7a0266325405`. The C# script is 4,031 bytes with SHA-256 `d0d2435d0d01c9ea5c94bb43e8cba641804fee01905bd84d37608173d744aa4b`.

The checker reconstructed each output from pinned inputs without running the build recipe. The lengths and SHA-256 hashes agree with [the original proof](evidence/2026-12-08-m2-1b-next-attempt/integration-preparation-20261211-v21-6a93f2c8-r3/integration-v21-sources.json).

| Output | Bytes | SHA-256 |
| --- | ---: | --- |
| Broker | 12,801 | `54b076836e863f7223e0992b5af69d0d3e5b0df06ad6638ca16c7a2e22ea9f43` |
| Control pipe | 4,363 | `55d6ef83ed2bde1405fb5060a2952f6c9b331f8b91ea35edefd2907e6370b407` |
| Deadline | 15,188 | `6b03eb1265f950199f49b595feb9ef2f9a81638c416c878b46632d2ec65dc591` |
| Combined source | 58,733 | `87cdb018c88127958febd9ec4b3511972e3ae1d3bf682aa18cea369f6d52be7e` |
| Preflight | 8,556 | `d1ab83b3771e9fa3f090f8d36d22b50e4fadd9a54634c51855b24397e5203dbd` |

Product unit and integration tests **NOT RUN**. Lint **NOT RUN**. Formatter **NOT RUN**. Typecheck **NOT RUN**. Build **NOT RUN**. Database tests **NOT RUN**. Historical suites **NOT RERUN**. Candidate Run/Verify, host, Node, browser, crypto, native workload, process/CIM inspection, listeners and network **NOT RUN**.

## Status

The original status and session document prefixes and the complete decision log retained their SHA-256 hashes. All 16 report links and both incoming links resolved. `git --no-optional-locks rev-parse HEAD` and the index hash matched the baseline. The original 467 status entries matched exactly after excluding this report. `git --no-optional-locks diff --check` passed with the same three line-ending warnings. The untracked report passed a separate whitespace check.

The report uses 15,160 bytes. The two appends add 695 and 662 bytes. Measured growth totals 16,517 bytes, bringing measured raw usage to 100,198,758. Including all three external checker files once adds 35,905 bytes for a conservative raw total of 100,234,663. The task charge reaches 1,817,797 bytes with 332,203 remaining. Protected headroom is 790,101 bytes after the 5,242,880 reserve and 2,784,260 candidate envelope under the 109,051,904 cap. The envelope includes the 4,096-byte receipt once. The 16,384-byte emergency slot remains unchanged. These sequential measurements cover retained bytes and provide no guarantee about future filesystem changes.

Created this report and appended `docs/CURRENT_STATUS.md` and `reports/latest-session.md`. No deletions, product changes, API or schema changes, dependency installation, decision, checkbox or Git publication changes. Both execution guards remain intact and the selection denies runtime. All 15 obligations remain `REJECT_UNPROVED`. `fullSourceAttestation`, `allDiagnosticSinksBounded`, `runtimeAuthorized` and `runnableCandidate` remain false. M2.1b stays partial with **0/84 normal and 0/9 failure** browser cases. The historical v20 throw remains unknown and the cause for PID 15348 remains unresolved.

The next recommended task is a static review of mutable runtime and provider inputs, starting with the ownership snapshot and how the verifier uses it. Future remediation needs explicit coverage of all DLL and fallback dependencies, agreement on client identity and a working per-variant handshake. Diagnostic privacy, allocation and cleanup still require evidence. No later milestone started.
