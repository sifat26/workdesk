# WorkDesk — Initial API Contract

Base prefix: `/api/v1`. Exact schemas and response shapes must be designed before implementation and kept in shared validation packages.

## Implemented local health contracts (M1.1 and M1.2a, 2026-12-06)

The user approved only these anonymous loopback-local exceptions to the future product authentication rule:

| Method and path | Success | Contract |
| --- | --- | --- |
| `GET /api/v1/health/live` | HTTP 200, `application/json` content type | Exact JSON body `{"status":"ok"}`; no additional fields. |
| `GET /api/v1/health/ready` | HTTP 200, `application/json` content type | Exact JSON body `{"status":"ready"}` after a real bounded PostgreSQL query. |
| Same readiness route on database failure | HTTP 503, `application/json` content type | Exact JSON body `{"status":"not_ready"}`; no additional fields or exception envelope. |

Response types and JSON Schema-compatible definitions live in [the shared health contract](../packages/shared-schemas/src/health.ts). Real Nest DI/HTTP, compiled-entry and PostgreSQL tests verify these contracts. Liveness indicates process availability only and does not query the database.

Binding accepts validated numeric IPv4 loopback (`127/8`) or exact `::1` only, defaulting to `127.0.0.1`. No CORS or proxy trust is enabled. Responses expose no environment, database names/URLs, versions, hostnames, uptime, SQL errors, stack traces or credentials. See [the API environment/setup guide](../apps/api/README.md) for required `NODE_ENV`/local `DATABASE_URL`, validation, explicit environment loading, sanitized startup failures and precedence.

Unversioned, unknown and product routes remain absent. The separately approved M1.4a documentation routes below are registered only by explicit development opt-in; health approval grants no broader anonymous product access.

## Implemented local OpenAPI contract (M1.4a, 2026-12-06)

[ADR-016](DECISIONS.md) records the initial partial P5 approval and accepted local OpenAPI M1.4a. Subsequent [ADR-017](DECISIONS.md) approves M1.4b portable harness/CI configuration, preserving this HTTP/exposure contract. Implementation and Windows validation pass; actual Linux/hosted acceptance is NOT RUN and overall M1 remains incomplete.

Documentation is conditionally registered only when **`NODE_ENV=development` AND `DOCS_ENABLED=true`**. The flag defaults to false. A true flag in test/production fails configuration validation before listening, with key names only. Registration uses an explicit branch, not Nest guards; Swagger routes are outside the controller guard pipeline. Binding remains validated loopback-only, with unchanged CORS/proxy-trust settings.

| Route | Enabled-development behavior |
| --- | --- |
| `GET /api/v1/docs` | Locally served Swagger UI and its local assets. |
| `GET /api/v1/openapi.json` | OpenAPI **3.0.0**, containing only the two implemented health GET paths above, with `/api/v1` exactly once. |

The UI loads the explicit same-origin JSON URL. Raw YAML and default aliases such as `/api/v1/docs-json`, `/api/v1/docs-yaml`, `/docs` and `/openapi.json` are absent even when enabled. When disabled, UI, static assets, JSON, YAML and default aliases all return 404 because no Swagger route or static middleware is registered. There is no CDN, external specification, online validator, analytics, authorization persistence or query-string specification override.

The live 200 schema permits only `{ "status": "ok" }`; ready 200 only `{ "status": "ready" }`; ready 503 only `{ "status": "not_ready" }`, each requiring `status` and forbidding additional properties. Explicit decorators derive from the authoritative [shared health definitions](../packages/shared-schemas/src/health.ts), without a compiler plugin, DTO framework or invented identity/authentication operation. [The document builder](../apps/api/src/openapi.ts) includes only the health module. Imports, generation and documentation requests do not connect to PostgreSQL or run migrations; only requesting readiness performs its existing bounded query. Setup failures close the constructed application, and the emitted entry reports a generic startup failure without raw diagnostics.

See [local operation](../apps/api/README.md), [accepted M1.4a evidence](../reports/milestones/2026-12-06-m1-4a-local-openapi.md) and [the current M1.4b execution boundary](../reports/milestones/2026-12-06-m1-4b-portable-harness-ci.md). Ordinary OpenAPI/HTTP tests use synthetic configuration and require no running database.

## M1.2a readiness timing and availability

The approved total bound is **three seconds including pool acquisition**. The implementation uses a 2800ms internal deadline with 2000ms acquisition/query/statement limits. Historical M1.2a combined-contention/query acceptance measured **2813ms**, revised M1.2 **2809ms**, M1.3/M1.4a **2808ms**, and current Windows M1.4b **2815ms**. Valid local database configuration with an unavailable database permits application startup/liveness and returns bounded 503 readiness without indefinite retries. Invalid/missing runtime configuration fails before listening.

Readiness establishes connectivity only, not migration state, authentication or production readiness. [M1.2a acceptance](../reports/milestones/2026-12-06-m1-2a-driver-readiness.md) remains intact. [ADR-014](DECISIONS.md) accepts separate pg/SQL migration tooling without changing either HTTP contract. [ADR-015](DECISIONS.md) and [M1.3 evidence](../reports/milestones/2026-12-06-m1-3-identity-metadata.md) record the approved identity/device metadata SQL; this adds no HTTP route, authentication, authorization, enrollment or trust behavior. Drizzle/Kit require separately approved future integration. M1.4a documents the unchanged health contracts; overall M1 remains incomplete pending real Linux/hosted M1.4b acceptance. API startup never runs the migration command or requires its URL.

## Conceptual future product routes - not implemented

The route groups below preserve the initial product direction. They are not registered, field-level contracts, approval of an authentication method, or evidence of working features.

## Auth
- POST `/auth/register`
- POST `/auth/login`
- POST `/auth/logout`
- POST `/auth/refresh`
- POST `/auth/verify-email`
- POST `/auth/passkeys/register`
- POST `/auth/passkeys/authenticate`
- POST `/auth/recovery/verify`
- GET `/auth/sessions`

## Devices
- GET `/devices`
- POST `/devices/enroll`
- POST `/devices/:id/revoke`

## Vault
- CRUD `/vault/items`
- GET `/vault/items/:id/versions`
- POST `/vault/items/:id/restore`

## Knowledge
- CRUD `/documents`
- GET `/documents/:id/versions`
- POST `/documents/:id/restore`
- CRUD `/tags`

## Bookmarks
- CRUD `/bookmarks`
- CRUD `/collections`

## Activity
- POST `/activity/sessions/batch`
- GET `/activity/sessions`
- GET `/activity/summary/daily`
- GET `/activity/summary/weekly`
- GET `/activity/summary/monthly`
- CRUD `/activity/domains`
- POST `/activity/pause`
- POST `/activity/resume`
- DELETE `/activity/history`

## Tasks
- CRUD `/projects`
- CRUD `/tasks`
- CRUD `/reminders`

## Autofill
- CRUD `/profiles`
- CRUD `/profiles/:id/fields`
- CRUD `/field-mappings`

## Search
- POST `/search/query`
- GET `/search/suggestions`
- POST `/search/reindex` (local/private indexing must remain client-side)

## AI
- CRUD `/ai/providers`
- POST `/ai/chat`
- POST `/ai/summarize`
- POST `/ai/translate`
- POST `/ai/explain-code`

AI routes must not accept vault secrets. Document permission and data-flow behavior for every AI endpoint.

## Sync
- POST `/sync/push`
- GET `/sync/pull`
- GET `/sync/status`
- POST `/sync/resolve-conflict`

## Files, settings, backup
- File metadata/upload/download endpoints as required.
- GET/PATCH `/settings`
- POST `/backup/export`
- POST `/backup/restore`

## API rules
- Authenticate and authorize future product requests. The implemented exceptions are the approved loopback-local liveness/readiness routes and development-only opt-in documentation above; they grant no broader anonymous product access.
- Validate request and response schemas.
- Treat payloads as untrusted.
- Store private content as ciphertext.
- Use idempotency keys for sync and batch operations.
- Define pagination, rate limits, error codes, and versioning.
- Do not expose internal stack traces or secrets.
- Keep the implemented OpenAPI document synchronized with the shared health contracts. Future product documentation/exposure requires its own approved implementation; M1.4b changes only harness/CI configuration and awaits actual Linux/hosted acceptance.
