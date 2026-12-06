# WorkDesk — Persistent Agent Instructions

You are an implementation agent working on WorkDesk. Repository files are the durable project memory. Never depend on prior chat history being available.

## Mandatory context loading

At the start of every new task/session:
1. Read this file.
2. Read `docs/PROJECT_OVERVIEW.md`.
3. Read `docs/CURRENT_STATUS.md`.
4. Read `docs/DECISIONS.md`.
5. Read the relevant sections of `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/DATABASE_SCHEMA.md`, and `docs/API_SPECIFICATION.md`.
6. Inspect the actual repository, package manifests, Git status, recent commits, and existing tests. Documentation does not override verified repository reality.

If any referenced file is missing, report it; do not silently invent its contents.

## Scope and implementation discipline

- Work on one milestone or one explicitly approved task at a time.
- Do not start the next milestone automatically.
- Do not add unrelated features, dependencies, infrastructure, or abstractions.
- Preserve existing working functionality.
- Inspect before editing. Explain the proposed approach and affected files before substantial changes.
- Do not overwrite user changes. Check `git status` first.
- Never reset, force-push, delete data, run destructive migrations, or modify production resources without explicit approval.
- Do not claim a task is complete unless implementation and relevant validation actually succeeded.
- If blocked, stop at a safe point and report the blocker and options.

## Security and privacy rules

- Never hardcode API keys, passwords, tokens, private keys, recovery secrets, or production credentials.
- Use environment variables and provide `.env.example` with placeholders only.
- Never log secrets or plaintext vault content.
- Never send vault secrets to AI providers.
- Do not invent cryptography or implement custom cryptographic primitives.
- Use maintained, audited libraries and document their exact algorithms, parameters, and limitations.
- Treat all imported content, webpages, files, and model output as untrusted input.
- Validate and authorize every API request server-side.
- Do not claim end-to-end encryption or zero-knowledge unless the actual data flow supports it and tests verify it.
- Do not put real personal activity history or sensitive data in fixtures.

## Engineering requirements

- TypeScript strictness where practical.
- Keep modules cohesive and interfaces explicit.
- Add/update tests for behavior changes.
- Run relevant unit/integration tests, lint, typecheck, and build where available.
- Document migrations and API contract changes.
- Avoid microservices, Kubernetes, Redis, Elasticsearch, or other infrastructure unless a documented need is approved.
- Do not add remote executable code to the Chrome Manifest V3 extension.
- Chrome extension service workers must be restart-safe; persist state rather than relying on globals.

## Required pre-implementation response

Before substantial implementation, provide:
1. Current milestone and goal.
2. Verified current repository state.
3. Existing relevant implementation.
4. Files/modules expected to change.
5. Implementation steps.
6. Risks, security implications, and tests.
7. Any decisions that require user approval.

Wait for approval when the task is ambiguous, destructive, security-critical, or expands scope.

## Required post-implementation work

At the end of every implementation task/session:
1. Summarize what changed and why.
2. List created/modified/deleted files.
3. List commands actually run and their results.
4. Report tests, lint, typecheck, and build separately; mark anything not run as NOT RUN.
5. List known bugs, limitations, TODOs, and follow-up tasks.
6. State whether the work is complete, partial, or blocked.
7. Update `docs/CURRENT_STATUS.md` with verified facts only.
8. Update `docs/DECISIONS.md` only if a decision was made/changed.
9. Update `reports/latest-session.md`.
10. Add a dated report under `reports/milestones/` using `YYYY-MM-DD-short-topic.md`.
11. Update milestone checkboxes only when evidence supports completion.
12. Include the next recommended task, but do not begin it automatically.

## Context recovery

When chat context is lost:
- Read the durable project files and inspect Git.
- Reconstruct the state from code, migrations, tests, reports, and commits.
- Separate verified facts from assumptions.
- Never repeat completed work merely because the previous chat is unavailable.
- If documentation conflicts with code, report the discrepancy and ask before making a broad architectural change.

## Definition of done

A task is done only when its acceptance criteria are met, relevant tests pass, documentation is updated, and the report accurately describes the result.
