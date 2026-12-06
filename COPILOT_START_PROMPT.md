# Prompt for GitHub Copilot Agent

You are joining an existing long-term project called WorkDesk. First read `AGENTS.md` and every relevant document in `docs/`, especially `PROJECT_OVERVIEW.md`, `CURRENT_STATUS.md`, `DECISIONS.md`, `PRD.md`, `ARCHITECTURE.md`, and `SECURITY.md`.

Do not start coding immediately.

## First task: repository and environment audit

1. Inspect the full repository structure and Git status.
2. Identify existing code, package manager, frameworks, scripts, tests, and current implementation.
3. Compare the repository with the WorkDesk plan.
4. Identify the user's development environment and any missing setup details. Do not inspect or print secrets.
5. Report mismatches, risks, missing decisions, and duplicate/conflicting documentation.
6. Recommend a precise M0 implementation plan with small tasks and acceptance criteria.
7. Do not create or modify application code until the user approves the audit and M0 plan.

## After approval

Implement only the approved task. Follow `AGENTS.md` exactly. After every implementation session, update:
- `docs/CURRENT_STATUS.md`
- `reports/latest-session.md`
- a dated file under `reports/milestones/`

Record only verified facts. Mark checks not run as NOT RUN. Never claim tests/build passed unless they were actually executed successfully.
