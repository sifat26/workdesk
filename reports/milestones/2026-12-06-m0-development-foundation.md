# M0 — Development Foundation

**Date:** 2026-12-06  
**Status:** Complete for the approved local tooling scope; hosted CI and VPS details remain unverified.  
**Scope:** Approved tooling and project foundation only. Application features, authentication, database migrations, encryption, cloud provisioning, and deployment are excluded.

## Starting repository and environment
- The repository contained planning documentation only. It had no Git metadata, package manifests, application code, test suites, or CI workflows.
- Windows 11 Pro for Workstations (64-bit), PowerShell 5.1, Git 2.56.0.windows.4, Node.js 24.16.0, npm 12.0.1, pnpm 11.7.0, Corepack 0.35.0, VS Code 1.149.0, and Chrome 158.0.8127.108 were detected.
- The Azure Student Pack VPS was not accessed; its CPU, RAM, disk, OS, and networking are unknown.

## M0.1 — Scope and environment baseline
- **Status:** Complete for the approved local M0 scope. The previously unspecified VPS details are explicitly unresolved and were not invented.
- **Changes:** Updated `docs/CURRENT_STATUS.md` and `reports/latest-session.md` with the approved scope, verified workstation facts, and current progress.
- **Commands:** Read-only PowerShell inventory/tool-version queries and Git status checks were run. Git status confirmed the project was not yet a Git repository (exit code 128).
- **Validation:** Application tests, lint, typecheck, and build are NOT RUN; the project has no application code or configured checks yet.

## M0.2 — Git hygiene
- **Status:** Complete.
- **Changes:** Added root `.gitignore`, `.gitattributes`, and `.editorconfig`. Initialized Git locally on branch `main`. Original project guidance and product decisions were preserved; progress documents were updated.
- **Commands:** `git init --initial-branch=main`; `git check-ignore -v -- .env .env.local .npmrc node_modules/example`; `git check-ignore -- .env.example`; `git check-attr text eol -- .gitignore .editorconfig`; `git status --short --branch`; `git diff --cached --quiet`.
- **Results:** Initialization succeeded; expected local secret/config/dependency paths are ignored; `.env.example` is trackable; text uses LF; `.env.example` was verified with expected exit code 1 (not ignored); index empty; no commit or remote. No secrets were read.

## M0.3 — Workspace bootstrap
- **Status:** Complete.
- **Changes:** Added root private `package.json`, `.node-version`, `pnpm-workspace.yaml`, generated `pnpm-lock.yaml`, `turbo.json`, and private `packages/config/package.json`. Added local setup instructions to `README.md`. No application packages were scaffolded.
- **Versions:** Node.js 24.16.0, pnpm 11.7.0, Turborepo 2.11.13. Shared config export implementations follow in M0.4.
- **Commands/results:** `pnpm install --lockfile-only --ignore-scripts` and the first `pnpm install --frozen-lockfile --ignore-scripts` passed; `pnpm -r list --depth -1` discovered both workspace projects; `pnpm exec turbo --version` returned 2.11.13; `pnpm exec turbo run build --dry=json` parsed the pipeline and reported `<NONEXISTENT>` for the config package's build command. This is not a passing application build.
- **Compatibility:** typescript-eslint 8.74.0 declares TypeScript `>=4.8.4 <6.1.0`; latest observed TypeScript 7.0.2 is incompatible. TypeScript 6.0.3 resolved successfully instead. No forced peer flags were used.
- **Validation:** Application tests, lint, typecheck, and build remain NOT RUN until relevant commands/targets exist.

## M0.4 — Quality conventions
- **Status:** Complete.
- **Changes:** Added shared strict TypeScript, ESLint flat, and Prettier configurations; root quality scripts; four integration tests using Node's built-in runner; and consumer documentation. No application source/package was added.
- **Validation:** Final `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and `pnpm test` passed. Four integration tests passed: valid strict TS fixture, rejected strictness violations, ESLint accepted/rejected fixtures, and stable Prettier formatting. An earlier run failed due to a test fixture lint rule, missing explicit Node URL import, and formatting; all were corrected before the final passing run.
- **Build status:** No application code or build target exists. The root Turbo dry-run showed the config package had no build command; `pnpm build` is not claimed as a successful application build and is not CI acceptance evidence.

## M0.5 — GitHub Actions CI
- **Status:** Complete locally; hosted workflow remains unverified.
- **Changes:** Added `.github/workflows/ci.yml` for push, pull request, and manual dispatch. Checkout, setup-node, and pnpm actions are pinned to full SHAs; repository permission is read-only; checkout credentials are not persisted; dependencies install from the frozen lockfile with lifecycle scripts disabled; CI runs format/lint/typecheck/config tests. No deployment, external credentials, or empty app-build check is included.
- **Action verification:** Full SHA commits were retrieved for all three actions; checkout/setup-node/pnpm action metadata was inspected. Their pinned release commits identify the expected actions.
- **Validation:** `pnpm exec prettier --check .github/workflows/ci.yml` parsed and validated the YAML successfully. `actionlint` is not installed. Hosted CI is NOT RUN; repository has no GitHub remote and no push was authorized.

## M0.6 — Final verification and handoff
- **Status:** Complete for the approved local tooling scope.
- **Formatting:** `pnpm format:check` passed. The check includes `.github/workflows/ci.yml`, so Prettier parsed the YAML; this does not count as a hosted workflow run.
- **Lint:** `pnpm lint` passed.
- **Typecheck:** `pnpm typecheck` passed.
- **Tests:** `pnpm test` succeeded but Turbo replayed cached test output. To verify actual execution, `pnpm --filter @workdesk/config exec node --test` ran directly: 4 passed, 0 failed. These tests exercise shared configuration, not an application.
- **Fresh installation:** In a unique isolated copy of the workspace manifests and config package manifest, `pnpm install --frozen-lockfile --ignore-scripts` installed 103 packages successfully. The copied lockfile SHA-256 remained unchanged. The exact temporary directory was removed and its absence verified; the main workspace node_modules and lockfile were not removed or regenerated.
- **Workspace:** `pnpm -r list --depth -1` discovered the root and `@workdesk/config`.
- **Application build:** NOT RUN — no application exists. There is no application build target; the earlier Turbo dry-run is not build evidence.
- **Hosted CI:** NOT RUN. There is no configured remote and no push was authorized. `actionlint` is not installed; no actionlint result is claimed.
- **Git:** `main`, no commits/HEAD, no remotes, empty staging index. Repository files are untracked because no baseline commit exists. No files were staged, committed, or pushed.
- **Outcome:** All approved local tooling tasks M0.1-M0.6 are complete. VPS specifications remain unverified. No product or architecture decision changed. The roadmap's VPS-inspection checkbox remains unchecked; local M0 acceptance is complete.

## Risks and unresolved decisions
- The Azure VPS specifications are unknown; local toolchain setup does not require them.
- Database/hosting, authentication, cryptographic protocols, AI provider, and production deployment are not selected by this milestone.
- Application/security behavior cannot be validated until the relevant later milestones exist.

## Next recommended task
Prepare a bounded M1 — Backend and database foundation plan for user review. Do not implement M1 automatically.
