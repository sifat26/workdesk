# Phase 16 - Mail Studio, MailKit SMTP and Managed Shares

Date: 2026-12-18. Baseline: `d50459d phase 15 implrmrnted`. Outcome: implementation and required automated checks complete; review/live validation pending. No commit, push, deployment or next milestone.

## Behavior

Mail Studio at `/mail` adds a CodeMirror HTML composer, six templates (Welcome, Product Update, Newsletter, Release Notes, Invoice/Receipt, Minimal), five cursor snippets, desktop600/mobile375 preview widths, dark simulation, browser Prettier formatting, preheader editing, email lint and compiled HTML copy. The browser compiler inlines supported tag/class/id/attribute selectors with specificity/inline/important precedence, preserves media/at-rules, adds email meta/base/MSO scaffolding and missing image alt attributes, and strips scripts/handlers/unsafe URLs from ordinary markup. External CSS is not fetched; complex selectors/rules and actual email-client rendering have limitations. Gmail clipping lint uses102KiB serialized body threshold.

Preview-specific inert parsing/resource stripping, DOMPurify, explicit forbidden-content removal, empty iframe sandbox, first-position restrictive CSP and no-referrer suppress external resources and navigation. Sent/copied HTML retains intended email resource URLs. Browser enforcement and Outlook/Gmail rendering require live validation.

Drafts, SMTP profiles and sent history use existing encrypted sync secret records with kinds `mail_draft`, `smtp_profile`, `mail_history`. Profile lists expose no password; credentials decrypt for explicit send/edit preservation. Secure Vault ignores these records. Lock/signout/account switch/destroy clears vault-loaded compose/profile state, invalidates late results and authenticated send retries, and clears owned byte buffers. Unsaved offline compose remains available; already dispatched sends/queued ciphertext writes cannot be recalled. Test Send addresses only the account email, omits compose Cc/Bcc and adds `[TEST]` once.

Mail API provides authenticated `GET /api/v1/mail/status` and `POST /api/v1/mail/send`. Status contains configuration/authorization/limits without credentials. Server SMTP requires configured host/from and user email in AllowedSenders or matching Username. Custom SMTP respects AllowCustomSmtp, accepts only25/465/587/2525, rejects unsafe host syntax/local/private/reserved/mapped/transition addresses and mixed safe/unsafe DNS results, and pins the selected public IP in a connected socket while MailKit validates the original TLS hostname. Defaults use STARTTLS; explicit flags can select SSL or plaintext transport. Validation covers at least one To,20 total recipients, strict addresses, header controls and default512KiB UTF-8 HTML size. Sliding per-user minute quota defaults10; operation limits DNS5s, SMTP30s, client I/O10s, disconnect3s. MailKit5.1.1 is the sole dependency addition; no new npm package. Errors redact credentials. All test delivery/DNS clients are doubles.

Managed shares add authenticated POST/GET `/api/v1/shares`, PUT/DELETE `/api/v1/shares/{slug}`, and anonymous GET of ciphertext at the same slug route. Responses use existing ApiResponse envelopes; missing/revoked/expired public records return404; non-owner writes return403. Create/list/update return operational metadata without ciphertext. Public responses are no-store/no-cache and exclude owner/label. Update accepts paired ciphertext+iv, optional protection/algorithm/label, relative expiry1..8760h, absolute future expiry within a year, or clearExpiry; conflicting expiry fields fail. Create/reactivation checks100 active shares; concurrent requests can exceed this application count guard. Slugs use9 random bytes/12 URL-safe characters, unique index and collision retry.

Migration `20261218060000_Phase16ManagedShares` creates `shares.shared_documents` with UUID id/owner, unique slug, ciphertext(max1048576chars), iv(max64), algorithm/default AES-256-GCM, passcode flag, label/default Encrypted document, expiry/creation/update times and revocation. Owner FK cascades. Tests generate migration SQL, inspect schema/index/FK metadata and assert no pending model/snapshot changes. PostgreSQL execution is NOT RUN; no live data was changed.

Share dialog retains Phase15 offline `#v1`/`#v1e` links and adds managed cloud links `/s/:slug#k=<key>`, expiry/passcode controls, copy/QR/download, list/revoke and Sync Latest. Current-session fragment key is reused for updates; protected updates verify the existing passcode and preserve protection/expiry. Passcodes clear after success and on lifecycle boundaries. Existing server metadata cannot recover lost keys. The public reader fetches encrypted content only, parses keys locally, prompts for passcodes, renders sanitized Markdown or escaped code, and supports copy/download/encrypted Save Copy when authenticated/unlocked. Route/hash/lock/destroy races discard stale results.

## Share Cryptography And Exposure

The browser validates `{title, filename, markdown, language}`, serializes UTF-8 JSON and zlib-compresses using existing fflate. Full serialized/decompressed limit4MiB; streaming inflate checks output between1KiB input chunks. Ciphertext additionally faces the server's1MiB-character limit. AES-GCM uses a random32-byte key, fresh12-byte IV and128-bit authentication tag via WebCrypto. The URL fragment contains the base64url random key. Unprotected shares use it directly. Protected shares require a minimum12-code-point passcode; PBKDF2-SHA256310000 derives32bytes with random16-byte salt; WebCrypto HKDF-SHA256 combines random link key as input key material, PBKDF2 output as salt and UTF-8 context `WorkDesk managed share v1`, deriving nonextractable AES-GCM256. Stored protected ciphertext prepends the16-byte salt to authenticated ciphertext/tag; IV is a separate field. Shared payloads/keys/passcodes are never plaintext request fields; the UI omits optional label so the server uses its generic default.

This replaces the incomplete unshipped XOR-combination format; partial protected links from that implementation will not decrypt. No compatibility fallback is added. Phase15 offline protocol is unchanged. Tests use real WebCrypto and fflate for round-trips, incorrect secrets, tampering, same-key fresh-IV updates and authenticated decompression bombs. This is not an independent cryptographic audit, delivery integrity guarantee against a malicious web client/server, rollback prevention or general zero-knowledge certification. Server metadata and encrypted content remain visible; browser compromise/history/clipboard and weak passcodes remain limitations. Expiry/revocation cannot erase copies. SMTP sends explicitly disclose message and credentials to API/provider and have a separate trust boundary.

## Verification

| Command actually run | Final result |
| --- | --- |
| `pnpm format:check` | PASS, all matched files formatted |
| `pnpm lint` | PASS, zero warnings |
| `pnpm typecheck` | PASS8/8 tasks,5 cached on final run |
| `pnpm build` | PASS6/6 tasks,2 cached; fresh web/API build |
| `pnpm exec turbo run test --force` | PASS12/12 tasks,0 cached,4m43.156s; fresh production build also passed |
| `dotnet test apps/api/WorkDesk.sln` | PASS138 unit +17 integration; final standalone run after Turbo |
| `pnpm --filter @workdesk/api-client generate` | PASS, live local API OpenAPI -> schema.d.ts |
| `pnpm --filter @workdesk/api-client build` | PASS |
| `pnpm --filter @workdesk/api-client test` | PASS11/11; later forced full run covers final expiry fixture |
| `pnpm --filter @workdesk/web typecheck` | Initial stale dist/spec errors corrected; final full check PASS |
| Focused `ng test --watch=false --include=...` | Mail45, managed-share28, compiler16 PASS |
| Scoped ESLint/Prettier/tsc and `git diff --check` | PASS |

Final totals: config4, api-client11, crypto27, extension117, web358 across38 files, API138 unit +17 integration =672 passing tests. Added90 web tests and65 API tests relative to Phase15; API client added3. API build zero warnings/errors. Existing Turbo API build output-mapping warning remains. HappyDOM logs disabled about:blank iframe loads while tests pass; these are not live browser/network validation.

Initial complete API run found a share integration fixture missing required deviceName on login; corrected fixture. New mock transport test imports/local pattern names needed compilation fixes; final tests pass. Initial web source check needed rebuilt client dist; spec typing, local lint and formatting defects were corrected. Initial format/lint120s commands timed out; later complete commands pass. Initial root build lacked dotnet on PATH and failed before API build; rerun with `C:\Program Files\dotnet` prepended passes. Other .NET-root commands used that PATH. Worker provider/connection failures interrupted partial work; parent inspected/recovered files and completed SMTP tests directly.

Actual OpenAPI was served temporarily on loopback127.0.0.1:49123 using Development/docs-enabled API, synthetic connection/JWT placeholders, `dotnet run --no-build --no-launch-profile --project apps/api/src/WorkDesk.Api`; `curl.exe --fail --silent --show-error` captured `/api/v1/openapi.json`; temporary process stopped. No database migration or SMTP operation was invoked. Git status/log/diff and scoped searches were used for inspection; no custom harness/receipt/SHA inventory created.

## Files

Created files (paths grouped by existing parent directory):

- `apps/api/src/WorkDesk.Api/Contracts/`: `MailContracts.cs`, `ShareContracts.cs`.
- `apps/api/src/WorkDesk.Api/Controllers/`: `MailController.cs`, `SharesController.cs`.
- `apps/api/src/WorkDesk.Core/Entities/SharedDocument.cs`.
- `apps/api/src/WorkDesk.Data/Configurations/SharedDocumentConfiguration.cs`.
- `apps/api/src/WorkDesk.Data/Migrations/`: `20261218060000_Phase16ManagedShares.cs`, `20261218060000_Phase16ManagedShares.Designer.cs`.
- `apps/api/src/WorkDesk.Services/Mail/`: `IDnsResolver.cs`, `IMailSenderService.cs`, `ISmtpTransport.cs`, `MailDependencyInjection.cs`, `MailExceptions.cs`, `MailKitSmtpTransport.cs`, `MailRateLimiter.cs`, `MailService.cs`, `MailSettings.cs`, `MailValidation.cs`.
- `apps/api/src/WorkDesk.Services/Shares/`: `SharesDependencyInjection.cs`, `SharesService.cs`.
- `apps/api/tests/WorkDesk.UnitTests/`: `MailServiceTests.cs`, `SharesServiceTests.cs`.
- `apps/api/tests/WorkDesk.IntegrationTests/`: `MailIntegrationTests.cs`, `SharesIntegrationTests.cs`.
- `apps/web/src/app/core/`: `email-compiler.ts`, `email-compiler.spec.ts`, `mail-vault.service.ts`, `mail-vault.service.spec.ts`, `managed-share.ts`, `managed-share.spec.ts`.
- `apps/web/src/app/pages/mail/`: `mail.ts`, `mail.html`, `mail.spec.ts`.
- `apps/web/src/app/pages/managed-share/`: `managed-share.ts`, `managed-share.html`, `managed-share.spec.ts`.
- `apps/web/src/app/shared/snapshot-share-dialog.spec.ts`.
- `reports/milestones/2026-12-18-mail-studio-managed-shares-phase16.md` (this report).

Modified files:

- `apps/api/src/WorkDesk.Api/`: `GlobalExceptionHandler.cs`, `Program.cs`, `appsettings.json`.
- `apps/api/src/WorkDesk.Core/`: `Entities/User.cs`, `Exceptions/DomainException.cs`.
- `apps/api/src/WorkDesk.Data/`: `WorkDeskDbContext.cs`, `Migrations/WorkDeskDbContextModelSnapshot.cs`.
- `apps/api/src/WorkDesk.Services/WorkDesk.Services.csproj`.
- `apps/api/tests/WorkDesk.IntegrationTests/`: `OpenApiExposureTests.cs`, `WorkDeskApiFactory.cs`.
- `apps/web/src/app/`: `app.routes.ts`, `core/navigation.ts`, `core/vault-secrets.service.ts`, `core/vault-secrets.service.spec.ts`, `shared/nav-icon.ts`, `shared/snapshot-share-dialog.ts`, `shared/snapshot-share-dialog.html`.
- `packages/api-client/`: `openapi/v1.json`, `src/client.ts`, `src/index.ts`, `src/schema.d.ts`, `src/types.ts`, `test/client.test.ts`.
- `docs/CURRENT_STATUS.md`, `reports/latest-session.md`.

Deleted files: none. Total60 source/contract/test files plus3 status/report files. No tracked extension/crypto/infrastructure source or npm manifests/lockfile changes. `infrastructure/vps/.env.example` is absent; no optional env comments added. `Mail__*` configuration can use existing environment binding; checked-in appsettings contains no credentials. Broader historical architecture/security docs remain unchanged under the task's three-file documentation scope.

## Remaining Validation

NOT RUN: live desktop/mobile browser E2E, clipboard/QR scanning, real iframe/CSP/network enforcement, actual email-client rendering, real SMTP/TLS delivery, PostgreSQL migration application and independent security audit. Mail rate limiting is per-process and resets on restart; it is not a distributed quota. Application active-share counts can race. Server labels/owner/timestamps/protection and sizes are metadata, not encrypted document fields. JS immutable strings and browser-managed URL/clipboard copies cannot promise zeroization. Format compiler is deliberately limited and does not fetch external CSS.

Next recommended task: independent Phase16 code review and live browser QA, followed by separately approved SMTP/migration validation. Work stops for review with changes uncommitted.
