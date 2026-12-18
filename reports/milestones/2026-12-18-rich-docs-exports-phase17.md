# Phase 17 - Rich Markdown, Browser Exports & DOCX Import

Date: 2026-12-18. Baseline: `18ec590 phase 16 implemented`. Outcome: implementation and required automated checks complete; review/live validation pending. No commit, push, deployment or next milestone.

## Behavior

**Rich Markdown:** `core/markdown.ts` now exposes `renderRichMarkdown(markdown, theme)`, `sanitizeRichHtml`, and `getRichMarkdownStyles`, while preserving synchronous `renderMarkdownPreview`. KaTeX is dynamically imported only when math expressions are detected; `renderToString` uses `throwOnError: false`, `trust: false`, `strict: 'warn'`, `maxExpand: 1000`, and `maxSize: 20`. Inline `$...$` and block `$$...$$` parsing avoids literal currency (`$10 and $20`), escaped dollars, and code spans/fences. KaTeX CSS is built as a named non-injected Angular style bundle and linked lazily on first math render. Render failures leave readable `$...$` source with an inline notice.

Mermaid is dynamically imported only for fenced `mermaid` code blocks. Rendering uses `securityLevel: 'strict'`, `startOnLoad: false`, light/dark theme sync, and serialized global initialization/render operations. Source is bounded and rejects unsafe directives/external references. Generated SVG is sanitized (scripts, events, foreignObject, external images/links and unsafe CSS removed), with theme styling and source preserved in `data-mermaid-source`. Syntax/render failures show a clean inline error while keeping the original fenced source.

`shared/markdown-viewer.ts` renders sanitized Markdown immediately, then enriches asynchronously with generation and destroy guards; all four pages (`/studio`, `/knowledge`, `/share`, `/s/:slug`) use it. Existing DOMPurify sanitization remains intact. Because fragment sanitization in the test DOM dropped leading roots and mixed SVG/MathML siblings, the implementation sanitizes inert nodes per top-level element and applies a second cleanup pass for scripts, event handlers, unsafe protocols, active SVG elements and external CSS. Generated KaTeX MathML/HTML and sanitized SVG are preserved.

**Exports:** `core/document-export.ts` provides Markdown/source export, standalone sanitized HTML with CSP and local KaTeX stylesheet serialization, DOCX generation, and a print session. `docx` is dynamically imported; the model preserves H1–H6, paragraphs, bold/italic/code/strikethrough/links, bullet/ordered/nested/task lists, blockquotes, tables, code blocks and Mermaid diagrams. Diagrams are serialized SVG → blob URL → `Image` → offscreen `<canvas>` → PNG `Uint8Array` and embedded in Word; failures add a friendly notice and fallback text without failing the export. Math is included as readable TeX source in Word with disclosure. Print-to-PDF creates an isolated sandboxed iframe synchronously in the click gesture, injects sanitized rich HTML plus print CSS, waits for local fonts/images, supports cancellation/cleanup, and uses `break-inside: avoid` for code, tables, figures and diagrams. No server-side conversion or Chrome backend is used.

`shared/document-export-menu.ts` adds the Export dropdown (`Download .md`, `Download .html`, `Export .docx`, `Export PDF`) with busy state, stale-document invalidation, destruction cleanup and friendly notices on `/studio`, `/knowledge`, `/share` and `/s/:slug`. Studio retains raw download for non-Markdown files via the shared menu's language-aware fenced export.

**DOCX import:** `core/bulk-importer.ts` adds async `preprocessImportFiles`, `convertDocxToMarkdown`, `validateDocxArchive`, `docxHtmlToMarkdown`, and `importFileSizeLimit`. The Studio modal file picker accepts `.docx` alongside existing text/code formats, folders, ZIPs and drops. DOCX is read only after the 10 MiB compressed-size check; ZIP metadata preflight enforces 20 MiB inflated data and 2,000 entries, streamed inflation verifies actual output before lazy browser Mammoth conversion, and external access/embedded style maps are disabled. Converted HTML is inert-parsed, allowlist-sanitized (DOMPurify plus cleanup), bounded to 512 KiB UTF-8 and 30,000 DOM nodes/100 depth, then converted to Markdown. Complex Word images/objects/formatting are omitted and the modal discloses lossy conversion. Successful files enter the existing preview and encrypted `VaultItemsService` save path; close/lock/signout/destroy/new-selection guards discard late results.

## Dependencies And Scope

Added only to `apps/web/package.json`: `mermaid ^13.0.0`, `katex ^0.19.1`, `@types/katex ^0.16.8` (dev), `docx ^9.17.0`, `mammoth ^1.13.1`; `pnpm-lock.yaml` updated. Runtime imports are dynamic. Angular build initial total: 1.32 MB raw / 267.57 kB transfer; lazy chunks include mammoth-browser, katex, markdown/mermaid and docx-related chunks. No API, extension, packages or infrastructure source changes; only the three permitted documentation/report files updated.

## Verification

| Command actually run | Final result |
| --- | --- |
| `pnpm format:check` | PASS, all matched files formatted |
| `pnpm lint` | PASS, zero warnings |
| `pnpm typecheck` | PASS 8/8 tasks (7 cached on final run) |
| `pnpm build` | PASS 6/6 tasks (5 cached; fresh web production build) |
| `pnpm exec turbo run test --force` | PASS 12/12 tasks, 0 cached, 3m0.808s |
| `dotnet test apps/api/WorkDesk.sln` | PASS 138 unit + 17 integration |
| Focused Phase 17 `ng test --watch=false --include=...` | PASS 91 tests across 9 files (rich Markdown/viewer/exports/menu/pages/importer) |
| `pnpm --filter @workdesk/web typecheck` | PASS |

Final totals: web 403 across 42 files, API 155, extension 117, crypto 27, api-client 11, config 4 = **717 passing tests**. Phase 17 added 45 web tests. Angular reports a Mammoth CommonJS optimization warning (not a failure); HappyDOM logs disabled iframe/CSS diagnostics while tests pass. Initial failures in sanitizer fragment handling, print image iteration, viewer test mocking and lint/format were corrected; final runs are green. No custom PowerShell/C# harnesses, byte-budget receipts or SHA-256 inventories were created.

## Files

Created: `apps/web/src/app/core/document-export.ts`, `apps/web/src/app/core/document-export.spec.ts`, `apps/web/src/app/shared/document-export-menu.ts`, `apps/web/src/app/shared/document-export-menu.spec.ts`, `apps/web/src/app/shared/markdown-viewer.ts`, `apps/web/src/app/shared/markdown-viewer.spec.ts`, `apps/web/src/app/pages/studio/studio-import-modal.spec.ts`, `apps/web/src/mammoth-browser.d.ts`, `reports/milestones/2026-12-18-rich-docs-exports-phase17.md`.

Modified: `apps/web/package.json`, `apps/web/angular.json`, `apps/web/src/styles.css`, `apps/web/src/app/core/markdown.ts`, `apps/web/src/app/core/markdown.spec.ts`, `apps/web/src/app/core/bulk-importer.ts`, `apps/web/src/app/core/bulk-importer.spec.ts`, `apps/web/src/app/pages/studio/studio.ts`, `studio.html`, `studio.spec.ts`, `studio-import-modal.ts`, `studio-import-modal.html`, `apps/web/src/app/pages/knowledge/knowledge.ts`, `knowledge.html`, `apps/web/src/app/pages/share/share.ts`, `share.html`, `share.spec.ts`, `apps/web/src/app/pages/managed-share/managed-share.ts`, `managed-share.html`, `managed-share.spec.ts`, `pnpm-lock.yaml`, `docs/CURRENT_STATUS.md`, `reports/latest-session.md`. Deleted: none.

## Remaining Validation

NOT RUN: live desktop/mobile browser E2E, real Mermaid layout/SVG rendering, clipboard/print/PDF page fidelity, real Word opening/layout, real `.docx` import across complex documents and independent security audit. Mermaid/KaTeX are client-side and constrained; complex CSS selectors, diagrams and Word formatting can be skipped/lossy. PDF/HTML export relies on local browser fonts and print settings; downloaded/printed output is plaintext. No commit, push or deployment performed. Next recommended task: Phase 17 review and live browser QA, followed by separately approved live SMTP/migration validation.
