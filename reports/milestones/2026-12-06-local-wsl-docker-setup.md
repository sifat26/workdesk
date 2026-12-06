# Approved Local WSL 2 / Per-user Docker Desktop Setup

**Date:** 2026-12-06 (initial observation 04:16:57; earlier resumption approximately 04:27; full-restart continuation 06:10 onward, UTC+06:00)  
**Task status:** COMPLETE for bounded installation/client/local Linux-server metadata checks after a verified full Windows restart. Active WSL/workload operation remains unverified while Desktop displays Resource Saver mode; the failed optional running-state guard is recorded below.  
**Milestone:** M0/M1.1 accepted complete; M1.2 NOT STARTED; M1 incomplete. P3/P4/P5 unapproved.

## Approval, starting state and preservation

The user approved modern WSL 2/no-distribution installation or update, necessary documented prerequisites, normal UAC/admin assistance, per-user Docker Desktop with the WSL 2 Linux backend, local engine startup and bounded verification. Automatic Windows restart and automatic Docker terms acceptance were explicitly excluded. No application/database implementation, images, containers/volumes, schema/migrations, deployment or VPS access was approved.

Read [AGENTS](../../AGENTS.md), overview/status/decisions, relevant requirements, root manifest, [latest session](../latest-session.md) and the [completed prerequisite report](2026-12-06-m1-2-prerequisites.md). The accepted [M1.1 implementation](2026-12-06-m1-1-api-foundation.md) was preserved; its unchanged checks were not rerun. Git started unborn main, no commits/remotes/staged files; all untracked files were treated as existing work. The shell token was not elevated. Before changes, captured a SHA-256 aggregate for all 59 repository files outside the four authorized status/decision/report paths.

Previously observed Virtual Machine Platform was already enabled. No modern WSL runtime was available, confirmed in this task by actual version/status queries rather than absence of a command alone. Official Microsoft/Docker requirements and options were rechecked. Reviewed Docker Desktop **4.101.0** (released 2026-11-30) remains available; no release substitution was proposed or performed. WSL's official stable release API succeeded this time and identified **3.0.5**, published 2026-11-03, not draft/prerelease. The earlier prerequisite report's API 403 remains historical, not the current result.

## Executed procedure and actual outcomes

Sections 1-4 preserve the initial installation segment. The two later resumptions are recorded separately below; neither repeated successful WSL installation. Historical restart blockers/planned actions are superseded by the full-restart continuation, not silently rewritten as earlier successes.

### 1. Safe WSL checks and interrupted no-distribution attempt

- Inbox `wsl --version`: exit **1**, not installed.
- Inbox `wsl --status`: exit **50**, not installed.
- Inbox `wsl --help`: exit **1**, returned installation help. The full no-distribution option was independently verified in Microsoft's official command reference.
- Inbox launcher Authenticode: **Valid**, signer `CN=Microsoft Windows, O=Microsoft Corporation`.
- Requested normal UAC using `Start-Process -Verb RunAs` for an administrator PowerShell running only `wsl --install --no-distribution`, with task-owned output/exit evidence. No restart command, WSL1 option or default distribution was requested.
- Output reached `Downloading: Windows Subsystem for Linux 3.0.5`. The elevated shell exited **-1073741510 / 0xC000013A**, before a native installer exit could be recorded. This was an interrupted attempt, not a successful installation.
- Rechecked version/status: still exit 1/50, not installed. No wsl/wslservice/msiexec process, standard modern runtime or WslService was found at that point. Both checked restart markers remained absent.
- Stopped before retrying and asked whether the interruption was intentional. The user selected **unexpected - continue the approved setup**. No cancellation was overridden and no administrator password was requested.

### 2. Verified official WSL MSI alternative

Used the official stable x64 MSI alternative described in Docker's WSL setup instructions and distributed by Microsoft, rather than blindly repeating the interrupted download. No claim is made that Microsoft Store policy was blocked. HTTPS certificate checks stayed enabled, redirects were restricted to HTTPS, and signature verification was not bypassed.

| Installer verification | Actual value/result |
| --- | --- |
| Source | `https://github.com/microsoft/WSL/releases/download/3.0.5/wsl.3.0.5.0.x64.msi` |
| Release metadata | `https://api.github.com/repos/microsoft/WSL/releases/latest`, tag 3.0.5, draft=false, prerelease=false |
| Size | 367,788,032 bytes; matches official asset size |
| Published asset SHA-256 | `2313efc5873e3f8552f42e77f950fabd913c0289078fa89d2100f3421a525eaa` |
| Downloaded SHA-256 | Same; **MATCH** |
| Authenticode before execution | **Valid**, `CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US` |
| Signer thumbprint | `860D040A5BB8B0A3816FECEC24B3333DE7012EB6` |
| Native Windows Installer signature | Valid/Microsoft Corporation before normal-UAC execution |

Executed HTTPS-only `curl.exe --fail --location --proto =https --proto-redir =https --tlsv1.2 --connect-timeout 20 --max-time 600 --output <owned-MSI> <official-URL>`. Validated with `Get-FileHash -Algorithm SHA256` and `Get-AuthenticodeSignature`, including an execution-time recheck. No installation occurred until the expected digest/size and Valid Microsoft signer matched.

Executed through normal UAC:

```powershell
msiexec.exe /i "<verified-wsl.3.0.5.0.x64.msi>" /passive /norestart /L*v "<task-owned-log>"
```

**Result: exit 0.** Narrow MSI-log selectors confirmed `Installation completed successfully` and `MainEngineThread is returning 0`. No Linux distribution was installed. No automatic restart was permitted or issued. Temporary installer/log files were cleaned after recording the verified results; installed Windows Installer/cache files were not removed.

### 3. Post-install WSL and Windows state

| Actual command/check | Result |
| --- | --- |
| `wsl --version` | Exit 0: WSL 3.0.5.0; kernel 6.18.58.1-1; WSLg 1.0.79; MSRDC 1.2.7391; Direct3D 1.611.1-81528511; DXCore 10.0.26100.1-240331-1435.ge-release; Windows 10.0.26300.10075. |
| `wsl --status` | Exit 0: Default Version 2. Reports WSL1 unavailable and suggests its optional component only for WSL1; no WSL1 enablement was requested. |
| Installed `C:\Program Files\WSL\wsl.exe` signature | Valid/Microsoft Corporation. |
| WslService | Running after installation; no unrelated service was manually started/stopped. |
| Current-user Lxss registrations | Zero distribution keys; no separate user distribution installed or launched. |
| Selected optional features | VirtualMachinePlatform=1 (enabled); HypervisorPlatform, legacy Microsoft-Windows-Subsystem-Linux and Microsoft-Hyper-V-All=2 (disabled). States match the prerequisite baseline. |
| CBS RebootPending | Absent before setup, **present after installation**. |
| Windows Update RebootRequired | Absent before/after. |

**Restart boundary:** The MSI returned 0, not 3010, but Windows Component Based Servicing now has a pending restart. This is the observed reason for stopping; no specific optional-feature change or explicit MSI reboot request is invented. On a shared workstation the marker alone does not identify every pending servicing operation. The user must restart Windows manually and resume before Docker installation/engine verification. No reboot, BIOS, boot, firewall, security-protection, unrelated-feature or existing-database operation was performed.

The installed runtime and default WSL2 setting do **not** prove operational VM/nested virtualization or Docker readiness. No distribution or VM execution test was performed. Historical contradictory CPU/HypervisorPresent readings are not resolved by version output alone.

### 4. Docker verification deferred, not completed

- Rechecked official release notes and extracted exact x64 4.101.0 installer/checksum links. Installer source: `https://desktop.docker.com/win/main/amd64/247714/Docker%20Desktop%20Installer.exe`.
- Retrieved the official `https://desktop.docker.com/win/main/amd64/247714/checksums.txt`: `a0b3689ecab384bd17db0d34c1ae4c9ff84e3923a309473d42e1d4c7b930a492 *Docker Desktop Installer.exe`.
- This is **published release metadata only**. Docker's installer was not downloaded, hashed, signature-checked or executed because of the restart boundary. No installed Docker/Engine/Compose version is claimed.
- Post-WSL `Get-Command docker` still resolves no application; standard per-user/all-user Desktop executable paths remain absent. `docker --version` and `docker compose version`: **NOT RUN - not installed**.
- Docker context/overrides/effective endpoint: **UNKNOWN / deferred**. No context was switched and no engine was contacted. Linux-container engine: **NOT RUN**.
- Manual Docker terms acceptance: **not yet presented/completed**; no automatic acceptance flag or subscription purchase. Kubernetes, Windows containers, cloud/offload and additional integrations were not enabled or used.
- No image pull, hello-world, PostgreSQL, container, volume or database connection occurred.

## Historical planned procedure at the initial restart boundary

These were **planned, NOT executed at that boundary**. Their later execution and limitations are recorded in the full-restart continuation below. Existing setup authorization remained valid.

1. Recheck `wsl --version`, `wsl --status`, restart indicators and existing setup state. Do not repeat WSL installation if it remains installed. If another restart is pending or operational prerequisites fail, report the exact blocker; do not change BIOS/boot/security settings or silently choose another backend.
2. Reverify official Docker Desktop 4.101.0 availability/requirements/checksum. Download only the official pinned installer, compare published SHA-256, require a Valid Docker Authenticode signer, and verify version before execution. If unsuitable/unavailable, explain a proposed replacement before installation.
3. Use documented per-user options `install --user --backend=wsl-2`, with the documented Windows-container exclusion where applicable. Keep the default user-local install path and bundled CLI/Compose. No automatic license-acceptance flag, privileged helper, extra Linux distribution, Docker VMM, Kubernetes, Windows containers, remote daemon, cloud/offload or additional integration.
4. Start Desktop under the existing approval; pause for the user to review/accept terms manually. Never accept or purchase on the user's behalf. Respect normal UAC/native prompts if any arise.
5. Record actual `docker --version` and `docker compose version`. Inspect selected context and relevant overrides offline without reading auth/credential contents. Prove the effective endpoint is the intended **local Windows named pipe**. If remote/ambiguous, stop without engine contact or implicit context switching.
6. Only after locality is established, query minimal Docker server version/OSType and require Linux. No pulls, images, containers, volumes or database commands, including hello-world. Finish the setup handoff and stop for review and separate bounded P3/M1.2 approval.

## Other checks actually performed

- Read-only Git status/branch/staged changes/remotes/HEAD inspection; no staging, commit, push or remote configuration.
- SHA-256 aggregate baseline and final comparison for all 59 protected repository files: `592BC1A08F411CE1DBCA24BF8B15F37F632EC8E44F01936A0F224D06DF2B8668`, unchanged.
- Bounded relevant Get-Process/Get-Service, optional-feature CIM queries, current-user registration count, exact Docker paths, restart-marker existence and installer-log selectors. No unrelated environment or Docker auth file inspected; no process terminated.
- Post-write document read-back, approval/status review and relative-link validation. Earlier milestone reports, M1 plan, source/configuration/dependencies/lockfile/CI/schema/migrations remain unchanged.

## Validation in the initial installation segment

| Category | Result |
| --- | --- |
| WSL official digest/signature / MSI install | PASS / PASS (exit 0). |
| WSL version / status | PASS / PASS; operational VM/backend acceptance still pending. |
| Docker installation / CLI / Compose | NOT RUN / NOT RUN / NOT RUN. |
| Effective local endpoint / Linux engine | UNKNOWN / NOT RUN. |
| Dependency install / frozen / clean install | NOT RUN / NOT RUN / NOT RUN. |
| Formatting | NOT RUN; documentation-only repository changes. |
| Lint | NOT RUN. |
| Tooling/application/shared typecheck | NOT RUN. |
| Configuration / API tests | NOT RUN; zero tests executed, no cache result. |
| Application/shared build / compiled-entry smoke | NOT RUN / NOT RUN. |
| PostgreSQL / database integration / migrations | NOT RUN / NOT RUN / NOT RUN. |
| Hosted CI | NOT RUN. |

Historical M0/M1.1 validation is preserved, not repeated or relabeled as database/system acceptance. The sole existing API remains local liveness; no database, readiness, OpenAPI, authentication or encryption functionality was added.

## Files, Git and handoff at the initial restart boundary

Modified [current status](../../docs/CURRENT_STATUS.md), appended setup-only ADR-010 to [decisions](../../docs/DECISIONS.md), and updated [latest session](../latest-session.md). Created this dated setup report. Deleted repository files: none. No application/dependency/lockfile/CI/schema/migration edit. Git remains unborn main, empty index, no commits/remotes; project files remain untracked existing work. All 59 protected files retain the starting aggregate SHA-256. No installed-file/data deletion, VPS access or deployment.

**Next bounded action:** The user manually restarts Windows and resumes the remaining approved Docker setup/verification above. Stop for that restart now. Only after the setup handoff is accepted should bounded P3/M1.2 implementation/resources/readiness be reviewed for separate approval. P4/P5, hosting, authentication, cryptographic and VPS decisions remain unresolved.

## Resumed prerequisite check (2026-12-06, approximately 04:27 UTC+06:00)

The user initially reported a completed Windows restart and requested completion under the existing approval. Read the required durable context, current manifests/tests/CI and Git state without rerunning unchanged application checks. Captured the same 59-file preservation aggregate and a separate hash of the decision log before edits. No application, dependency, lockfile, CI, schema or migration change was authorized or made.

### Actual boot/prerequisite evidence

| Read-only check actually executed | Actual result |
| --- | --- |
| `Get-CimInstance Win32_OperatingSystem` | LastBootUpTime **2026-12-05T22:26:58.500+06:00**, before the WSL installation; observed current time approximately 2026-12-06 04:27 UTC+06:00. |
| `Get-CimInstance Win32_PerfFormattedData_PerfOS_System` | SystemUpTime **21,636 seconds**; independently derived boot agrees with the OS timestamp. `[System.Environment]::TickCount` was 21,637,562 milliseconds. |
| `Get-WinEvent`, latest Kernel-General event 12 / EventLog event 6005 | **2026-12-05T22:26:58.921+06:00 / 2026-12-05T22:27:18.826+06:00**; only timestamps/provider/IDs selected, no broad event contents. |
| `Test-Path`, CBS markers | `RebootPending` **present**; `RebootInProgress` and `PackagesPending` absent. |
| `Test-Path`, Windows Update marker | `RebootRequired` absent. |
| `C:\Program Files\WSL\wsl.exe --version` | Exit **0**: WSL **3.0.5.0**, kernel **6.18.58.1-1**, WSLg 1.0.79, MSRDC 1.2.7391, Direct3D 1.611.1-81528511, DXCore 10.0.26100.1-240331-1435.ge-release, Windows 10.0.26300.10075. |
| `C:\Program Files\WSL\wsl.exe --status` | Exit **0**: **Default Version: 2**, same WSL1-only warning. Both WSL commands used closed stdin and a 30-second wait limit; no distribution launch. |
| `Get-AuthenticodeSignature`, installed WSL | **Valid / Microsoft Corporation**. No installer download/digest/install was repeated. |
| Selected service/feature/registration checks | WslService Running; VirtualMachinePlatform InstallState 1 (enabled); LanmanServer Running/Auto; zero current-user distributions. |
| Exact standard Desktop executable paths | Per-user and all-user paths absent. No broad filesystem/software audit repeated. |

The apparent restart claim conflicted with boot/uptime/servicing evidence. The user was asked to clarify, not to reapprove installation, and selected **only VS Code/WSL restarted**. Thus a full Windows restart has not yet occurred. There is no newly observed WSL installation failure to repair and no basis for another reinstall or unrelated feature/security change. No automatic/repeated restart was attempted. Stop at this prerequisite boundary; a real Windows Restart must precede installation.

### Vendor rechecks and deferred operation

- Re-fetched Docker's official Windows installation/options, WSL backend and release-note pages. **4.101.0**, released 2026-11-30, build **247714**, remains the reviewed available release; no version substitution.
- Official x64 installer remains `https://desktop.docker.com/win/main/amd64/247714/Docker%20Desktop%20Installer.exe`; the official checksum endpoint still publishes SHA-256 `a0b3689ecab384bd17db0d34c1ae4c9ff84e3923a309473d42e1d4c7b930a492`.
- Reconfirmed documented per-user `install --user --backend=wsl-2` and `--no-windows-containers` options. Do not use the automatic-license-acceptance flag. No separate user distribution or privileged Docker helper is required for the selected path.
- These are remote metadata/options checks only. **No Docker installer download, local installer hash/signature check, installation, startup, terms acceptance, subscription purchase, CLI/Compose execution, context inspection/switch, engine contact, image/container/volume or database operation occurred.** Effective endpoint UNKNOWN; Linux engine NOT RUN.
- No WSL installation/update, system setting/feature/service change, process termination or temporary download/log file was performed/created in this resumed segment. The initial successful WSL installation and its cleanup evidence remain historical facts above.

### Resumed validation and handoff

WSL version/status and installed signature checks passed. The full post-install Windows restart is **NOT COMPLETED**. Docker installation, `docker --version`, `docker compose version`, effective-endpoint proof and Linux-server verification are **NOT RUN/deferred**. Application/configuration tests, formatting, lint, typecheck, build, dependency installation, smoke tests, PostgreSQL, migrations and hosted CI are **NOT RUN**; zero tests executed.

Modified current status, latest-session and this existing dated evidence only. No files created/deleted; prior installation evidence and ADR history are retained. Final preservation checks **passed**: all 59 protected files match aggregate SHA-256 `592BC1A08F411CE1DBCA24BF8B15F37F632EC8E44F01936A0F224D06DF2B8668`; the unchanged decision log matches `48633B4B5C070A8E46A7654B12462A28E87C48042AAF8D59DB5BE93B256D69C6`. Read back the three modified documents and validated **23 relative links, zero broken**. Final read-only Git inspection: unborn `main`, zero staged files, no commits/remotes, 63 untracked project files, no other worktree statuses. Nothing staged, committed or pushed.

**Next:** Manually use Windows Restart, not only restart VS Code/WSL, then resume the already-approved setup procedure above. Do not reinstall working WSL or request the same installation approval again. Pause for manual Docker terms acceptance when presented; prove endpoint locality before any minimal Linux-engine query. M1.2 remains incomplete and P3/P4/P5 unapproved. No staging, commit, push, VPS access or deployment.

## Continuation after full Windows restart (2026-12-06, 06:10 onward UTC+06:00)

This section supersedes the earlier restart/setup blockers while retaining their actual results. Reloaded required project context and verified Git/protected-file hashes before edits. No application checks or successful WSL installation were repeated. A preliminary read-only prerequisite command was rejected before execution by tool validation of its conditional process-termination branch; reissued the prerequisite checks without that branch. No process was terminated and no prerequisite/system mutation resulted from that rejected request.

### Post-restart prerequisite evidence

| Check | Actual result |
| --- | --- |
| LastBootUpTime | **2026-12-06T06:04:53.500+06:00**, observed at **06:10:09.594+06:00**; uptime **315 seconds**. This is the required new full Windows boot. |
| Restart markers | CBS RebootPending, RebootInProgress, PackagesPending and Windows Update RebootRequired all absent before installation; all four absent after installation. |
| Installed WSL | `wsl --version` exit 0: **3.0.5.0**, kernel **6.18.58.1-1**; `wsl --status` exit 0: **Default Version 2**. Valid Microsoft signature; WslService Running and VirtualMachinePlatform enabled. |
| Changes avoided | No WSL reinstall/update, additional user distribution, feature/security change, BIOS/boot/firewall change or automatic restart. No restart remains requested by the checked markers. |

### Authenticated Docker installation

Rechecked the official Windows/WSL requirements, release notes, documented per-user options and published checksum. Reviewed stable **4.101.0** (2026-11-30/build **247714**) remained available and suitable; no substitute version. Downloaded only `https://desktop.docker.com/win/main/amd64/247714/Docker%20Desktop%20Installer.exe` with HTTPS-only redirects, normal certificate checks, a 20-second connection limit and 600-second total download limit.

| Local installer evidence | Actual result |
| --- | --- |
| Size / version | **603,889,584 bytes** / **4.101.0.247714**; ProductName Docker Desktop Installer. |
| Published and downloaded SHA-256 | **`a0b3689ecab384bd17db0d34c1ae4c9ff84e3923a309473d42e1d4c7b930a492`**, MATCH. |
| Authenticode | **Valid / Docker Inc**, thumbprint **`B6BD29272B07AD4D0F1322A739499D67CA3BAC3F`**; digest/signature rechecked immediately before execution. |
| Exact installer arguments | `install --user --backend=wsl-2 --no-windows-containers --quiet`; no automatic-license flag. Non-elevated per-user execution. |
| Process observations | PID **4620**, started **06:14:49.670**, completed by **06:15:56.386**. PowerShell returned a **null exit code**; two redirected captures were zero bytes. The verification shell exited 1 instead of falsely treating null as native success. |
| Independent completion evidence | Exact vendor install-log selectors report **Running per user installation**, **Selected backend mode: wsl-2**, completed validation/cleanup and **Installation succeeded** at 00:15:54.806Z. InstallerCli reports **Prepare completed successfully**. |
| Installed-file/registration evidence | Desktop **4.101.0.247714** and bundled CLI **29.10.1** have Valid Docker signatures. HKCU Docker Desktop uninstall registration identifies **4.101.0**, Docker Inc, expected user-local path. No all-user Desktop or privileged `com.docker.service`. |

Null exit capture is not reported as native exit 0 or a proven installation failure. The capture cause was not established. No installer retry/reinstall was used to recover an exit code; independent vendor completion and installed artifacts establish the installed result.

Actual per-user changes: Desktop/bundled CLI/Compose under `%LOCALAPPDATA%\Programs\DockerDesktop`, Start-menu/Desktop shortcuts, user PATH entry, autostart entry and uninstall registration. Desktop/backend processes started under existing setup authorization after a separate desktop-control confirmation for opening newly installed software. The app was launched once through the supported UI tool; no repeated launch. Startup registered Docker's own `docker-desktop` WSL 2 distribution, not a separate user Linux distribution. Installer/vendor cache/data were retained.

The user was explicitly handed manual terms review, initially reported not seeing Docker, then approved opening the verified installed Desktop. After it opened, the user reported **no terms prompt**. Do not infer independent manual agreement acceptance from that response. No automatic terms flag/click, sign-in, subscription purchase, project attachment, cloud/offload or additional integration action was performed by the agent. Any future legal prompt remains the user's manual action.

### Client, local endpoint and Linux-server evidence

| Executed bounded command/check | Actual result |
| --- | --- |
| `docker --version` | Exit **0**: **29.10.1**, build **c48360f**. |
| `docker compose version` | Exit **0**: **v5.8.1**. |
| Relevant override presence, process/user/machine | `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_CONFIG`, `DOCKER_TLS`, `DOCKER_TLS_VERIFY`, `DOCKER_CERT_PATH`, `DOCKER_API_VERSION`, `DOCKER_CUSTOM_HEADERS`, `DOCKER_AUTH_CONFIG`: **all absent**. No sensitive values/config/auths printed. |
| Offline `docker context show` | Exit **0**: **desktop-linux**. |
| Offline `docker context inspect desktop-linux --format '{{json .Endpoints.docker.Host}}'` | Exit **0**: **`npipe:////./pipe/dockerDesktopLinuxEngine`**, verified local Windows named pipe. No context switch. |
| After locality gate, `docker --context desktop-linux info --format ...` | Exit **0** at **06:34:25.007**: server **29.10.1**, **OSType linux**, **Docker Desktop**, kernel **6.18.58.1-microsoft-standard-WSL2**. Only these fields requested. |
| Endpoint-gated server rechecks | Exit **0/linux** at **06:35:30.832** and **06:36:29.603**. Explicit context equals the already-selected verified context; no persisted selection was changed. |
| `wsl --list --verbose` | Exit **0**, only Docker's row reported: **docker-desktop Stopped 2**. Unrelated rows withheld. |
| Desktop idle/live check | UI reports **Resource Saver mode**. One Resume action completed; no Running distribution was observed afterward. A further verification guard therefore exited **1**, while the minimal Linux-server query still exited 0. |

Commands used the verified full installed CLI path because the existing IDE process does not inherit a later user PATH edit. The installer-added user PATH entry was verified; a fresh IDE process will inherit it. No extra PATH/system change or Windows reboot was performed/requested to refresh the current host process.

**Limitation:** Linux-mode server metadata and local connectivity are verified. An active WSL backend or executable workload is not independently verified. Official [Resource Saver documentation](https://docs.docker.com/desktop/use-desktop/resource-saver/) notes that metadata commands need not wake the backend; it does not prove the exact cause of this Stopped WSL observation. A narrow backend-log check found an empty log, and Desktop-log selectors found backend launch without a matching failure. No specific engine error was established. No repeated Resume/restart/reinstall, resource-saver/security-setting change or unauthorized workload was used to force a stronger result. Verify actual execution separately before relying on PostgreSQL integration under approved P3.

No image pull, hello-world, container, volume, database connection or migration command was executed. Kubernetes, Windows containers, remote daemon exposure, cloud/offload and additional integrations were not enabled by the agent. No credentials, database URLs or real environment secrets were inspected. Desktop/backend processes are intentionally retained as the authorized installed application, not test-owned API processes.

### Validation, preservation and handoff

| Category | Result in this continuation |
| --- | --- |
| Full Windows restart / four selected markers | VERIFIED / CLEAR. |
| WSL signature / version / status | PASS / PASS / PASS; no reinstall. |
| Docker download digest / signature / installed per-user version | PASS / PASS / PASS. |
| Installer completion | Vendor-log success verified; native exit unavailable/null. |
| CLI / Compose | PASS / PASS. |
| Offline effective endpoint / Linux-server metadata | PASS / PASS; selected local pipe, no remote contact. |
| Active WSL backend after one Resume | NOT VERIFIED; additional running-state guard exit 1. |
| Manual legal acceptance | NOT ESTABLISHED; user reports no prompt. No automated acceptance. |
| Dependency installation / frozen / clean install | NOT RUN / NOT RUN / NOT RUN. |
| Formatting / lint | NOT RUN / NOT RUN. |
| Tooling/application/shared typecheck | NOT RUN. |
| Configuration / API tests | NOT RUN; zero tests executed, no new cache evidence. |
| Application/shared build / compiled-entry smoke | NOT RUN / NOT RUN. |
| PostgreSQL / database integration / migrations | NOT RUN / NOT RUN / NOT RUN. |
| Hosted CI | NOT RUN. |

Changed current status, latest-session and this existing dated report only; no repository file created/deleted. The exact authenticated task-owned Docker download and two empty capture logs were removed and absence verified. Installed files, vendor logs, Windows caches and Docker data were not deleted. ADR-010 remains the original historical setup choice, not rewritten execution history; no new decision was made.

Final preservation checks **passed**: all **59 protected files** match aggregate SHA-256 **`592BC1A08F411CE1DBCA24BF8B15F37F632EC8E44F01936A0F224D06DF2B8668`**; the unchanged decision log matches **`48633B4B5C070A8E46A7654B12462A28E87C48042AAF8D59DB5BE93B256D69C6`**. Read back changed content and checked **25 relative links, zero broken**. Final Git inspection: unborn **main**, **zero staged files**, **zero remotes**, expected HEAD-verification exit **1**, **63 untracked project files** and **zero other status rows**. No source/test/configuration/dependency/lockfile/CI/schema/migration/prior-report change. No temporary verification process was left running; Desktop/backend are the intentionally retained authorized application.

**Current next action:** Review this bounded setup handoff and P3 in [the M1 plan](../../docs/M1_IMPLEMENTATION_PLAN.md), including exact database/disposable-resource/readiness scope and actual execution requirements. Obtain separate P3 approval before M1.2 implementation or resource creation. Idle/live-backend and future manual-terms limitations remain explicit. M0/M1.1 stay accepted complete, M1.2 unchecked, P3/P4/P5 unapproved. No staging, commit, push, remote configuration, VPS access or deployment.

## Official sources rechecked

- [Microsoft WSL installation](https://learn.microsoft.com/en-us/windows/wsl/install) and [command reference/no-distribution/WSL1 distinction](https://learn.microsoft.com/en-us/windows/wsl/basic-commands).
- [Microsoft stable WSL 3.0.5 release](https://github.com/microsoft/WSL/releases/tag/3.0.5) and [public release metadata including asset digests](https://api.github.com/repos/microsoft/WSL/releases/latest).
- [Docker Windows requirements, per-user installer options and official WSL MSI alternative](https://docs.docker.com/desktop/setup/install/windows-install/).
- [Docker WSL 2 backend/no separate distribution](https://docs.docker.com/desktop/features/wsl/).
- [Docker 4.101.0 release notes](https://docs.docker.com/desktop/release-notes/) and [official release checksum](https://desktop.docker.com/win/main/amd64/247714/checksums.txt).
- [Docker CLI context/environment precedence](https://docs.docker.com/reference/cli/docker/) and [Resource Saver behavior](https://docs.docker.com/desktop/use-desktop/resource-saver/).

## Subsequent P3 attempt - workload still unverified (2026-12-06)

The user subsequently approved M1.2 only, including the exact official image after registry confirmation, disposable owned resources and loopback readiness. This supersedes the earlier next-action/P3-unapproved statements without changing their historical setup evidence. See [the M1.2 compatibility report](2026-12-06-m1-2-database-foundation.md) and appended ADR-011 in [the decision log](../../docs/DECISIONS.md).

Offline relevant-override/context checks again established selected `desktop-linux` at `npipe:////./pipe/dockerDesktopLinuxEngine` before engine contact. Narrow server metadata returned 29.10.1, Linux/x86_64; an earlier P3 query also returned kernel 6.18.58.1-microsoft-standard-WSL2. Official Hub/registry metadata confirmed approved index `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35` for `postgres:18.7-bookworm`, with linux/amd64 child `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763`.

The approved stable ORM installed but failed unchanged strict compilation, reproduced with a PostgreSQL-adapter-only import. Application/dependency changes were removed and M1.1 restored. **No image pull, container/network/volume creation, PostgreSQL startup/query or readiness acceptance followed.** The active-workload/Resource Saver uncertainty therefore remains unresolved, not a proven engine failure. Final endpoint-gated read-only checks found zero resources with the proposed `io.workdesk.test-run` label; none was created or deleted. Working WSL/Docker, settings, Resource Saver and legal terms were not changed/reinstalled/reaccepted. No restart requested or performed.

P3 scope is approved, M1.2 remains unchecked/BLOCKED, P4/P5 remain unapproved. The next review concerns an exact strict-compatible dependency solution, not another setup approval or schema/migration work. Historical setup checks above remain their original task's results; restored-application validation belongs to the separate M1.2 report.

## Approved M1.2a continuation - actual workload verified (2026-12-06)

The user subsequently approved a pg-only driver/pool/disposable-workload/readiness split, deferring Drizzle/Kit without weakening checking or changing ORM architecture. This continuation supersedes the earlier workload-untested statements only; installation/manual-step evidence and ADR-010/011 remain historical and unchanged. See [ADR-012](../../docs/DECISIONS.md) and [the full M1.2a report](2026-12-06-m1-2a-driver-readiness.md).

- Reused the installed per-user CLI, **29.10.1**, Compose **v5.8.1**, without WSL/Docker reinstall, restart, system PATH, Resource Saver/security or backend changes. Existing IDE PATH remains stale; the harness uses the installed CLI path and a restricted child PATH containing its bundled credential helper. No legal prompt appeared in CLI execution; none was accepted automatically. WSL version/status and installer checks were **NOT RUN again** for M1.2a.
- Before engine contact, presence-only checks found all relevant Docker overrides absent in process/user/machine scopes; offline context metadata confirmed selected `desktop-linux` and exact local `npipe:////./pipe/dockerDesktopLinuxEngine`. Narrow server information then returned **Linux / x86_64 / 29.10.1**. No context was switched and no remote engine was used.
- Before pulling, official registry response/computed content digests confirmed approved `postgres:18.7-bookworm@sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`, linux/amd64 child `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763`, config `sha256:b13c09fd6715320d084ad6f6f91373d07129f4678d3776b63291f1354a838be3`. Local pulled-image/descriptor identity was checked; no substitution. The image remains cached intentionally.
- Actual bounded PostgreSQL startup and real queries passed. Server **18.7 (Debian 18.7-1.pgdg12+5)**, numeric version **180007**. Real HTTP readiness success/failure, independent liveness and lifecycle/timeout tests passed. **The active-workload uncertainty is resolved by execution**, without relying on idle WSL distribution state; this does not diagnose the earlier Stopped observation or change Resource Saver policy.
- Final root harness run: **12/12 real database tests**, no failures/skips, and **3/3 cleanup scenarios**. Success project `workdesk-m1-test-d6f6b93bcf564896f48a18e9` published only inspected `127.0.0.1:32770`; deliberate failed-test project `workdesk-m1-test-2c53cd3a9f825dfd1ed8ab7c` used `127.0.0.1:32771`; partial-start project `workdesk-m1-test-f3718e27511148784682524b` was created but unstarted. All three closed owned test children/clients, verified ownership and removed exact owned container/network/volume resources, each ending at **0/0/0**. Final independent endpoint-gated checks again found zero labeled containers/networks/volumes and zero matching API/test processes or M1.2a temporary directories. Desktop/backend remain intentionally installed/running, not test-owned resources.
- First root harness attempt failed before resources because its restricted child PATH omitted the bundled credential helper. The next passed the pull but failed before resources on an image-store identity assertion; Docker 29 exposed index/child-manifest identities, not an assumed config ID. Both defects were fixed narrowly and the direct and final root runs passed. Earlier failures are retained in the M1.2a report.

Application evidence belongs to M1.2a, not a retroactive setup check: scripts-disabled install/frozen install, formatting, lint, typecheck, build and forced **4 configuration + 17 API** tests pass; final real database command passes separately. Clean installation, hosted CI and migrations: **NOT RUN**. M1.2a acceptance is complete; **overall M1.2 remains incomplete** for deferred Drizzle integration. P4/P5 stay unapproved. No staging, commit, push, remote configuration, VPS access or deployment.
