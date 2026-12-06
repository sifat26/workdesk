# M1.2 - Local Database Prerequisite Inspection

**Date:** 2026-12-06 (local observation 03:40:25, UTC+06:00)  
**Task:** COMPLETE - read-only inspection and documented setup proposal.  
**Milestone:** M1.2 NOT STARTED; local database prerequisites not verified ready. M1 remains incomplete.  
**Approval:** Inspection/research and three documentation files only. Installation, system changes, database execution and M1.2 implementation are not authorized. P3/P4/P5 remain unapproved.

## Starting state and preservation

The user accepted [completed M1.1](2026-12-06-m1-1-api-foundation.md). M0 remains accepted complete. Read [AGENTS](../../AGENTS.md), overview/status/decisions, [P3 and M1.2 in the plan](../../docs/M1_IMPLEMENTATION_PLAN.md), relevant PRD/architecture/security/database/API requirements, earlier reports, actual manifests/configurations/tests, and CI. The Nest API/shared contract and real application checks exist; the sole implemented endpoint remains loopback-local liveness. No database/Drizzle/Swagger dependency, readiness route, schema or migration exists.

Git: unborn main, no HEAD/commits/remotes and empty staging index. Untracked files were treated as existing work. A SHA-256 baseline covered 38 implementation/configuration/decision/plan/historical-report files. No application or system writes were performed; this task changes only current status/latest report and creates this report. [M0](2026-12-06-m0-development-foundation.md), [M1 planning](2026-12-06-m1-planning.md), and M1.1 reports remain historical evidence. ADR-006 is still proposed; this recommendation is not an accepted decision.

## Read-only checks and actual results

| Check actually executed | Result |
| --- | --- |
| Git status --short --untracked-files=all; branch --show-current; diff --cached --name-only; remote; HEAD verification | main; existing files untracked; zero staged files/remotes; no HEAD. One PowerShell wrapper stopped on expected missing-HEAD stderr (exit 1); no write occurred. Final rev-parse --verify --quiet HEAD handled expected native exit 1 explicitly; the inspection command succeeded. |
| Get-FileHash -Algorithm SHA256 | Captured and rechecked all 38 protected files; every SHA-256 value matches the starting baseline. |
| Get-Command -CommandType Application for docker, docker-compose, podman, nerdctl, rdctl, psql, postgres, pg_ctl, wsl | Only wsl resolves, to the Windows System32 client. No Docker/PostgreSQL command executed. |
| Test-Path at standard all-user/per-user Docker, Compose, Podman, Rancher, containerd, PostgreSQL and EnterpriseDB locations | No matching installation. Included Docker's current per-user path, not only the old Program Files path. |
| Filtered HKLM/HKCU uninstall inventory, including WOW6432Node | No matching Docker/Podman/Rancher/PostgreSQL/EnterpriseDB/WSL products. Did not use Win32_Product or inspect uninstall command lines. |
| Get-AppxPackage for relevant product patterns, current user only | No WSL, Docker, Podman, Rancher or PostgreSQL package found. Does not enumerate other users' packages. |
| Get-Service and Get-Process, relevant names/status only | No Docker helper/daemon, PostgreSQL service/process, Podman or Rancher process. hns/vmcompute running/Manual; LanmanServer running/Automatic. No service or process changed. |
| Exact Docker binary/plugin/pipe existence, plus 35 bounded Scoop/Chocolatey/per-user binary locations | No matching file/location/pipe. Pipes were not opened; no broad filesystem search. |
| PostgreSQL installer registry keys, existence only | HKLM, WOW6432Node and HKCU Installations keys absent. No local database probed. |
| Process-level DOCKER_HOST, DOCKER_CONTEXT, DOCKER_CONFIG presence only | All absent. Values, Docker auth/config contents, credentials and database URLs not read. Selected context remains UNKNOWN because no usable client/engine is established. |
| CIM OS/release/processor/computer-system/logical-disk/selected optional-feature properties | Host results below. Queried only C: and workspace G: space, not unrelated volumes or user data. |
| WSL standard runtime files, WSL services, selected current-user Lxss registration metadata | Inbox client exists; modern runtime/service/package and current-user registered distribution not found. No distribution started. |
| Two standard pending-restart registry markers, existence only | Both absent; not proof that no restart is needed. No reboot attempted. |
| Get-Date -Format yyyy-MM-ddTHH:mm:sszzz | Local 2026-12-06T03:40:25+06:00. |
| Official vendor pages and public PostgreSQL tag API | Retrieved current requirements, releases, permissions, terms, Windows servicing, image layout/support and candidate digests; sources below. No image download/pull/run. |
| Public GitHub WSL releases/latest API | HTTP 403. Exact current stable WSL version not established; minimum vendor requirement is verified. No authenticated workaround attempted. |
| Read-back/status review and relative Markdown link check for the three changed documents | Milestone/approval boundaries consistent; 19 relative links checked, zero broken targets. |

One proposed guarded `wsl --version` inspection was rejected before execution because its timeout branch contained process termination. It made no changes. The completed inspection used metadata only; no process termination was attempted or performed. `wsl --version`, `wsl --status`, `wsl --list --verbose`, Docker server queries and PostgreSQL connections were NOT RUN. An inbox client's presence/version must not be presented as a working modern WSL installation.

The bounded inventory establishes **no verified available local Linux-container engine or suitable PostgreSQL instance**. Arbitrary custom/portable locations, other Windows users' environments, selected Docker context and operational engine state cannot be ruled in/out universally by these checks. No remote engine was contacted and no context was changed.

## Windows/WSL prerequisites: facts and unknowns

| Item | Verified local observation | Assessment |
| --- | --- | --- |
| OS/architecture | Windows 11 Pro for Workstations 26H2, build 26300.10075; x64 processor (CIM Architecture=9), 64-bit OS | Above Docker's Windows 11 minimum. Microsoft's release table lists this build under serviced 26H2; no OS upgrade proposed. |
| Memory | 23.78 GiB physical RAM | Above Docker's 8 GB minimum; not a runtime performance benchmark. |
| Free disk | C: 34.20 GiB; G: 83.13 GiB | Observed capacity only, not a vendor disk-space certification. Docker's default WSL data lives on C:; monitor growth and retain free space. No relocation or cleanup approved. |
| Virtual Machine Platform | Enabled (InstallState=1) | Existing prerequisite; do not enable again merely for activity. |
| Legacy WSL optional component | Disabled (2) | Modern Store WSL 2 and this legacy/WSL1 component are distinct; do not enable WSL1 unnecessarily. |
| Windows Hypervisor Platform / full Hyper-V | Both disabled (2) | Do not enable either merely because it is absent. Proposed WSL 2 backend is not Docker VMM or full Hyper-V backend. |
| LanmanServer | Running, Automatic | Meets Docker's stated service requirement. |
| vmcompute / hns | Running, Manual | Existing virtualization/network services, not proof of a Docker engine. |
| Modern WSL runtime | No package, standard runtime binary or WslService/LxssManager; no current-user distribution | Not verified installed/usable. Inbox wsl.exe file version 10.0.26100.8737 is not the WSL semantic runtime version. |
| Firmware/SLAT | HypervisorPresent=true; CPU firmware virtualization, SLAT and VM-monitor booleans false | Contradictory indicators. Hardware exposure may be affected by an existing hypervisor; that is an inference, not proof of firmware state or usable nested virtualization. Operational WSL 2 verification remains required. |
| Privilege/restart | Current token not elevated; two pending-restart markers absent | Administrator availability not established. Initial WSL enablement needs admin assistance and may prompt a restart. |

[Microsoft's optional-feature reference](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-optionalfeature) defines the state codes. [Microsoft's Hyper-V requirements](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/host-hardware-requirements) explain that hardware requirement reporting differs when a hypervisor is already detected. No BIOS, boot configuration, nested-virtualization, memory-integrity or other security-setting change is justified by the mixed readings alone.

## One concrete recommended setup: WSL 2 plus per-user Docker Desktop

This is a **proposal, not an executed procedure or approval**. It matches the plan's disposable Compose direction without choosing cloud hosting or installing a second native database.

1. Arrange separate setup-only approval and administrator assistance. Recheck local WSL status/version safely before changing anything; stop if an unexpected installation or another user's resources appear. Use Microsoft's modern stable WSL installation path, proposed command `wsl --install --no-distribution` from an administrator PowerShell. This intentionally avoids the default Ubuntu installation. Approve any required prerequisite enablement and prompted restart explicitly; Virtual Machine Platform is already enabled. Require an actual WSL runtime version >=2.1.5 afterward. Do not add WSL1/full Hyper-V/Windows Hypervisor Platform or alter BIOS/security settings by assumption.
2. Download the official x64 **Docker Desktop 4.101.0** installer. Docker's November 30, 2026 release notes list this release with Engine 29.10.1 and Compose 5.8.1. Verify the downloaded installer's signature and release checksum before execution; neither installer nor checksum was downloaded in this inspection. Choose **per-user**, default user-local location, **WSL 2**, Linux containers. Docker CLI and modern `docker compose` are bundled; no separate Compose, Ubuntu, native PostgreSQL, Kubernetes, Docker VMM, Hyper-V backend or Windows-container setup is needed.
3. Per-user Docker install/update requires no administrator token once machine-level WSL prerequisites work; initial WSL enablement does. No docker-users membership change or privileged com.docker.service setup is proposed. The service's current absence alone was never definitive evidence that Docker could not be installed.
4. The user must review and manually accept Docker's Subscription Service Agreement on first launch. Do not pass automatic acceptance flags or purchase a subscription. Docker lists personal use as free, but the user must confirm the intended use/terms; no organizational entitlement is assumed. Start Desktop/local engine only under the setup approval. Leave Kubernetes, cloud/offload services and remote daemon exposure unused.
5. Verify after setup: `wsl --version`, `wsl --status`, `docker --version`, `docker compose version`. Inspect effective override presence and `docker context show`/`docker context inspect` offline; require the intended local Windows named-pipe endpoint. If it is remote or ambiguous, stop without engine contact or context switching. Only once locality is established, issue a narrowly formatted `docker info` for OSType/server version and require Linux. No `docker run hello-world`, image pull, PostgreSQL start or repository implementation during setup verification.
6. Report installed versions, effective local context, Linux engine operation, restart outcome and remaining P3 decisions, then stop. Setup approval is not P3 implementation/resource/readiness approval. If WSL cannot operate or setup needs a different backend, diagnose and return for a bounded decision rather than silently switch to Docker VMM, native PostgreSQL or remote infrastructure.

Official basis (checked 2026-12-06): [Windows requirements/install](https://docs.docker.com/desktop/setup/install/windows-install/), [per-user permissions](https://docs.docker.com/desktop/setup/install/windows-permission-requirements/), [WSL backend/no separate distribution](https://docs.docker.com/desktop/features/wsl/), [Compose bundled with Desktop](https://docs.docker.com/compose/install/), [release notes](https://docs.docker.com/desktop/release-notes/), [manual terms acceptance/license categories](https://docs.docker.com/subscription-billing/desktop-license/), [Microsoft WSL install](https://learn.microsoft.com/en-us/windows/wsl/install), [no-distribution/WSL1 distinction](https://learn.microsoft.com/en-us/windows/wsl/basic-commands), and [Windows servicing table](https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information). Exact latest WSL stable version remains unknown after the API 403; do not invent a version pin. Reverify versions/requirements at the later approved setup date.

## PostgreSQL image verification and later disposable-resource design

No resource was created. These are **P3 proposals** for later review, not implemented guarantees.

- Keep the plan's supported PostgreSQL 18 line. [PostgreSQL's versioning policy](https://www.postgresql.org/support/versioning/) lists 18.7 with support through November 14, 2030; 19.0 exists, so 18 is not claimed to be the newest major. [Docker's official postgres image](https://hub.docker.com/_/postgres) lists 18.7-bookworm.
- Public [Docker Hub tag metadata](https://hub.docker.com/v2/repositories/library/postgres/tags/18.7-bookworm), retrieved successfully during inspection, reports an active Linux/amd64 image and the following candidate digests. Tag last pushed: 2026-11-24T10:10:44.089813Z. Metadata retrieval is not a pull, signature verification or real server-version test.

| Candidate | Registry value, not yet P3-approved |
| --- | --- |
| Multi-platform OCI index | `sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35` |
| linux/amd64 manifest | `sha256:e7213419f07ddec4185ba84d357ab644cf19c52e7ef95ac59ff37cb6c8e1c763` |

- Before approved M1.2 execution, re-query official metadata and compare it with `docker buildx imagetools inspect postgres:18.7-bookworm` ([registry inspection reference](https://docs.docker.com/reference/cli/docker/buildx/imagetools/inspect/)). Review any tag/digest change; do not silently substitute. Pin the reviewed index as `postgres:18.7-bookworm@sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35`, with linux/amd64 selection for this x64 workstation. After an authorized pull, inspect RepoDigests/platform before launch, then record actual server version through the later real integration harness. Current runtime/database acceptance: NOT RUN.
- Future harness: built-in Node APIs plus Docker CLI; one unique `workdesk-m1-test-<run-id>` Compose project with matching ownership labels, unique synthetic database/role and fresh random password. Refuse collisions, inherited external resources and non-loopback targets. Keep credentials out of arguments/output/checked-in files; pass them only to owned child environments. Docker-authorized local users/admins remain a trust boundary on this shared workstation.
- Publish container TCP 5432 **only on 127.0.0.1**, using a dynamically allocated host port discovered by the harness. Reject wildcard/host networking and unexpected published interfaces. No fixed takeover of 5432, LAN listener, trust authentication, host data bind mount, existing database or pre-existing volume. [Docker port-publishing guidance](https://docs.docker.com/engine/network/port-publishing/) requires explicit localhost binding to limit publication to the host.
- PostgreSQL 18 uses PGDATA `/var/lib/postgresql/18/docker` with the image volume at `/var/lib/postgresql`; honor that layout. Use only task-owned disposable storage. Finite startup/test/shutdown timeouts; close API/pools first, then in finally tear down the exact owned Compose project and its anonymous/named task-owned volumes. [Compose down](https://docs.docker.com/reference/cli/docker/compose/down/) does not remove anonymous volumes without `--volumes`; use it only with the recorded project/config after ownership verification. Never global prune, broad process termination, remove other projects, or delete persistent user data. Treat cleanup failure as failure and report exact remaining owned resources.

P3 must approve the database stack/driver, reviewed image digest, local engine, resource creation/removal contract, loopback validation, and proposed readiness response before M1.2. No migration/schema generation in M1.2; that remains P4/M1.3. No OpenAPI before P5/M1.4. No SQLite, mock-only acceptance, cloud provider, VPS or user-data database substitution.

## Validation and file handoff

| Category | This session |
| --- | --- |
| Dependency installation / frozen / clean install | NOT RUN. |
| Formatting | NOT RUN; Markdown-only documentation changes. |
| Lint | NOT RUN. |
| Tooling / application / shared typecheck | NOT RUN. |
| Configuration / API tests | NOT RUN; 0 executed, no cache result. |
| Application/shared build / compiled-entry smoke | NOT RUN / NOT RUN. |
| Docker server / PostgreSQL / database integration | NOT RUN. |
| Migrations | NOT RUN. |
| Hosted CI | NOT RUN. |

M1.1's earlier successful local checks, including 4 uncached configuration and 13 uncached API tests, remain in its preserved dated report. They were not rerun or reclassified as prerequisite/database evidence. No SQL/migration/application quality claim follows from this environment audit.

Modified: [current status](../../docs/CURRENT_STATUS.md) and [latest session](../latest-session.md). Created: this report. Deleted: none. Application source/tests/configurations, dependencies/lockfile, CI, schema/migrations, decision log, M1 plan, and earlier milestone reports were not edited. Git remains unborn main, empty index, no remote/commits; generated outputs ignored. No staging, commit, push, remote configuration or VPS access.

Next bounded action: obtain explicit approval for WSL 2/per-user Docker Desktop setup and post-setup local-only verification, including administrator assistance and any restart; the user accepts terms manually. Then review separate P3 approval for M1.2. Stop here; no installation or implementation starts automatically.
