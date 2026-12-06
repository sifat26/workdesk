# WorkDesk — Copilot Implementation Workflow

## Initial handoff
1. Open the WorkDesk repository in VS Code.
2. Put this kit at the repository root (merge files carefully if a project already exists).
3. Open Copilot Agent Mode.
4. Paste `COPILOT_START_PROMPT.md`.
5. Review the audit and M0 plan. Approve or revise it.

## Every new session
Use this short prompt:

> Read AGENTS.md and docs/CURRENT_STATUS.md first. Inspect Git status and the latest milestone report. Tell me the current verified project state and the single next approved task. Do not code until I approve.

## Every implementation task
Use:

> Implement only the approved task. Follow AGENTS.md. Preserve existing changes. Run relevant validation. Update CURRENT_STATUS.md, reports/latest-session.md, and a dated milestone report with verified results. Do not begin the next task automatically.

## Before ending a session
Use:

> Prepare a handoff report. Include changed files, commands run, test/lint/typecheck/build results, known issues, incomplete work, and next recommended task. Update the project status files. Do not mark anything complete without evidence.

## Git practice
- Use feature branches for substantial work.
- Review `git diff` before committing.
- Keep commits small and descriptive.
- Do not commit `.env`, credentials, generated secrets, private user data, or unencrypted vault exports.
- Never force-push or discard user changes without explicit approval.
