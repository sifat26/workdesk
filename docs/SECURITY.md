# WorkDesk — Security and Privacy Requirements

## Security target
Aim for a zero-knowledge / end-to-end encrypted design for private vault and knowledge payloads. This is an architectural target, not a certification or guarantee. Do not advertise “production-grade secure” until independent security review and penetration testing are completed.

## Encryption model
- Encrypt sensitive payloads on the client before upload.
- Server stores ciphertext, not plaintext private content.
- Master password is never stored as plaintext.
- Use Argon2id for password-based key derivation via a compatible audited library/WASM implementation; do not assume it is natively available in Web Crypto.
- Use a vetted AEAD construction such as AES-256-GCM or XChaCha20-Poly1305 through maintained libraries.
- Unique nonce for every encryption operation under a given key; never reuse.
- Envelope encryption/key wrapping with versioned user data keys.
- Device key pairs and recovery keys require careful audited design.
- X25519/Ed25519 only through audited libraries and correct protocol design.
- TLS 1.3 in transit.
- Backups must remain encrypted; restore must be tested.

## Account authentication vs data encryption
These are separate systems:
- Server authentication proves account/session identity.
- Client-side key derivation/unlocking controls access to encrypted data.
- Passkeys may authenticate to the server but do not automatically decrypt data.
- If password-based server auth is used, store only a suitable password verifier (e.g. Argon2id hash) separately from the encryption key derivation flow.
- If passkeys-only auth is chosen, do not add an unused password hash field.

## Device enrollment and recovery
- New device creates its own key material.
- Enrollment must be authorized by a trusted existing device or recovery process.
- Use authenticated/signed key transfer and versioned key records.
- Server must not be able to silently hand a new device the master data key.
- Provide a recovery kit/key.
- If master password is forgotten and no recovery mechanism exists, data may be unrecoverable; explain this clearly to users.
- Device revocation must stop future sync access and be reflected in key-management design.

## Metadata leakage
Zero-knowledge encryption does not automatically hide:
- Email/account identifiers
- IP addresses and device information
- Timestamps and sync frequency
- Record sizes and counts
- Some relationship/collection metadata, depending on schema

Document metadata exposure explicitly. Consider minimizing metadata and encrypting fields where practical.

## AI isolation
- Vault secrets must never be sent to AI.
- AI provider keys must be stored securely on the client, not exposed in source control or logs.
- AI document access is per-module opt-in and requires explicit user consent.
- Show what content is being sent and to which provider.
- Do not include secrets in prompts, telemetry, error reports, or traces.

## Web/API security
- Secure session cookies/tokens and refresh-token rotation.
- MFA/passkeys.
- Rate limits and abuse protection.
- CSP and XSS defenses.
- CSRF protection where cookie auth is used.
- Server-side authorization on every resource (IDOR prevention).
- Input validation and output encoding.
- Secret redaction in logs.
- Dependency scanning, signed/reviewed releases, and extension supply-chain controls.

## Activity privacy
- Tracking OFF by default.
- Incognito excluded.
- User can pause, clear, export, and configure retention.
- Domain and full URL tracking are separate settings.
- No covert monitoring or hidden collection.

## Critical limitation
Client-side encryption does not protect against a compromised client, malicious extension update, or malware running while the vault is unlocked. Secure release/update processes, independent review, and threat modeling are required.

## Rule
Never invent cryptography. Use audited libraries, documented protocol choices, tests, and independent review.

## M2 planning status and vocabulary (2026-12-07)

[ADR-019](DECISIONS.md) permits local planning while M1 hosted/Linux acceptance remains pending. The sections above remain requirements. The threat model below refines those requirements; [the M2 plan](M2_IMPLEMENTATION_PLAN.md) contains **proposals**, open decisions and future acceptance gates. No private-data client, product cryptographic dependency, authentication, key-management or encrypted storage is implemented. The limited M3 PUBLIC web shell does not implement those security boundaries. The current server exposes local health routes and stores only the approved identity metadata. A dependency integrity hash or historical component audit is not an audit of WorkDesk.

- **Requirement:** a boundary future implementation must satisfy and test.
- **Proposal:** a reviewable design direction, not approval to adopt or implement it.
- **Open decision:** a question that blocks the dependent implementation. Authentication, exact KDF policy, device trust, recovery and storage/key residency remain explicit decisions.

## Assets and data classification

Classification applies to copies, caches, exports, logs, crash reports and backups as well as primary records. Fixture data must be synthetic. Encrypting one database column does not protect another copy.

The user-approved M3 sequencing exception permits only deliberately authored synthetic PUBLIC examples in the read-only web shell, with visible PUBLIC/no-save notices. It does not reclassify real knowledge, bookmarks, tasks or activity as public or bypass any private-data/authentication requirement. Source inspection found no storage, cookies, API calls, analytics, remote assets or executable-content rendering in the authored shell; component tests verify text escaping. These bounded findings are not a security audit, browser/network acceptance, E2EE/zero-knowledge claim or dependency-advisory clearance. [Decision and exact boundary](<DECISIONS.md#text=## ADR-033 - Limited M3 PUBLIC shell sequencing exception>); [verified results](<../reports/milestones/2026-12-10-m3-app-shell.md#text=## Security and accessibility review>).

| Class / assets | Required handling and intended visibility |
| --- | --- |
| Key material: vault/root and data keys, password-derived wrapping keys, recovery material, future device private keys | Client-only; never server, AI, telemetry or logs. No plaintext durable storage in the proposed baseline; best-effort clearing of owned mutable buffers on lock. Browser/JS memory cannot promise locked pages, complete zeroization or protection from an unlocked compromise. |
| Vault payloads: passwords, tokens, private notes and autofill profiles | Encrypt before any durable write or upload; plaintext only in an authorized unlocked client operation. Never AI input. The implemented API accepts none of these. |
| Private knowledge: documents, bookmarks including URLs/titles/tags, tasks, captures, local search index, optional activity records | Private content by default; encrypt durable copies and sync payloads. Decrypted indexing stays local. Activity is off by default, incognito excluded. Sending selected non-vault knowledge to AI is a separate explicit disclosure, not encrypted processing by that provider. |
| Server authentication material: future cookies/tokens/verifiers/public credentials | Separate from vault unlock and wrapping keys. Server must receive what its approved authentication protocol requires, over authenticated transport. No credential/session scheme is selected. A raw vault unlock password or derived vault key must not become a server credential. |
| Server-visible operational metadata | Current: user/device UUIDs, user-device relationship and creation/deletion timestamps. Future IP/device/client identifiers, sync times, ciphertext sizes/counts, routing IDs, revisions, key epochs and KDF descriptors may be visible if approved. Minimize/retain deliberately; do not imply content encryption conceals them. |
| Ciphertext, encrypted key envelopes and encrypted backups | Treat as sensitive and untrusted. They can reveal metadata and permit offline password guessing. Apply access control, retention and bounded parsing even though encrypted; authenticate all required context before accepting plaintext. |
| Public configuration and synthetic fixtures | No production/user data, secrets or real activity. A public salt, nonce or key identifier is not a secret key and still requires correct generation/association. Do not put an actual recovery kit into fixtures. |

Redact content and identifiers from errors by default. Diagnostic categories may identify a failed operation without including passwords, keys, plaintext, whole envelopes, authentication tokens or sensitive URLs. AI provider credentials are vault-class secrets and must never accompany document content except through the deliberately approved provider authorization channel; no provider integration exists now.

## Attackers, boundaries and limitations

| Attacker / boundary crossed | Required protection and residual limitation |
| --- | --- |
| Network observer or active intermediary between client and API/provider | Authenticated transport in any future hosted system, plus content AEAD. Current loopback health API is not a deployed TLS implementation. Traffic timing, destination and sizes can remain visible; AEAD does not supply transport authentication or availability. |
| Stolen server database, backup reader or honest-but-curious operator | Client-held keys and authenticated encrypted payloads/key envelopes, independent server authorization and metadata minimization. Password-wrapped copies permit offline guessing; server rate limiting cannot stop it. |
| Malicious server/operator returning substituted keys, stale records or malformed envelopes | Authenticate envelope context and recipient/device trust independently of server assertions; bound parsing/KDF costs. AEAD alone does not detect a valid old snapshot, server equivocation, deletion or withheld data. A reviewed enrollment/freshness protocol is needed. |
| Other account/tenant or untrusted API client | Future server authentication and per-request resource authorization, alongside context-bound ciphertext. Existing UUIDs/FKs and possession of ciphertext prove neither ownership nor permission. No authorization currently exists for future product routes. |
| Hostile website/content script crossing into extension privileges | Keep keys and arbitrary vault operations out of content scripts/page DOM; validate message sender, origin/document and action, with explicit user intent. Only deliberately selected autofill values may be released; a page can read fields after release. Isolated worlds do not make the shared DOM trusted. |
| Lost locked device / local storage reader | Persist ciphertext and encrypted key envelopes; start locked after restart; avoid durable plaintext indexes/keys. Weak passwords, retained decrypted exports, OS/browser compromise and previously copied keys defeat this boundary. |
| XSS, malicious web delivery, extension update, dependency compromise or malware in an unlocked client | These can read entered passwords/plaintext/keys or invoke decrypt operations. Encryption cannot compensate for executing hostile client code. Minimize dependencies/permissions, package extension code locally, apply CSP/reviewed releases and independent review. A malicious web origin can change its client on the next visit. |
| Untrusted import/file/model output / AI-provider boundary | Parse and render as hostile data; never execute it or let it authorize key access. Prompt text cannot grant data-sharing consent. An approved AI disclosure gives the provider the selected plaintext and its metadata; vault data and root keys remain excluded. |

Availability, recovery of already disclosed plaintext and defeating a fully compromised endpoint are not cryptographic guarantees. Resource caps, ciphertext backups and incident procedures limit damage but do not make these guarantees. Padding, traffic hiding, searchable encryption, hardware-backed unlock, secure enclaves, collaboration and post-quantum protocol claims are outside the proposed initial scope.

### Concrete trust boundaries

1. **User input to privileged client key owner:** password bytes, unlock lifetime and operation scope need explicit policy. Server authentication neither creates an unlock state nor proves possession of vault keys. A locked client must refuse plaintext operations.
2. **Key owner to client UI/worker/content script:** expose narrowly scoped operations, not raw keys or a general decrypt oracle. Clear UI state and invalidate in-flight work on lock. Privileged code is still within the trusted computing base.
3. **Client memory to durable local storage:** store ciphertext/encrypted envelopes and minimal nonsensitive queue metadata. Do not persist a password, unwrapped key, decrypted index or unlocked flag in IndexedDB, Web Storage or chrome.storage, including session storage, under the proposed baseline.
4. **Client to API/database:** upload only encrypted private content after local authentication succeeds. Independent future server authorization remains mandatory. Current `deleted_at` metadata is only a marker; it does not implement revocation, deletion or cryptographic erasure.
5. **Client to backup destination/new device:** authenticate the recipient and format/version/context; validate everything before replacing local data. Remote storage is not a key trust anchor. Recovery and revocation cannot erase copies already held by another device.
6. **Client to AI/telemetry/export:** require a separate authorized disclosure path with a visible selection and destination. No generic logging, crash or model tool can cross the vault boundary. Clipboard/download/print copies are explicit plaintext disclosures with limited later control.

## Security acceptance before claims

The [M2 plan](M2_IMPLEMENTATION_PLAN.md) defines compatible published vectors, strict compilation/emitted ESM, genuine browser/MV3 loading, nonce and envelope validation, lifecycle, recovery/restore and failure tests. Accepted [M2.1a](../reports/milestones/2026-12-07-m2-1a-node-crypto-evaluation.md) proves only the exact disposable Node **0.8.4** candidates' strict/emitted loading, **31/31** public-vector/misuse/failure tests and owned cleanup. No candidate is adopted or installed in the main workspace. The historical C **1.0.12/1.0.13** audit does not cover the complete current **C1.0.22/npm/WASM/browser/WorkDesk** stack; GitHub advisory queries returned **403/unavailable**, not clearance.

ADR-021/022 preserve preparation and [the original failed execution](../reports/milestones/2026-12-07-m2-1b-browser-execution.md); [ADR-023](DECISIONS.md) and [the repair report](../reports/milestones/2026-12-07-m2-1b-containment-repair.md) preserve historical containment **5/30**, approved native deadline proof **12/114 + 2/26**, recovery and strict isolated installation passes. Approved source correction under ADR-024 produces recorded **four fresh strict checks / four emissions / ten native bundles PASS**; [the continuation report](../reports/milestones/2026-12-07-m2-1b-fixture-continuation.md) records the unfinished browser prerequisites, unresolved preparation provenance and later zero-byte runner/build/closeout helpers. This source loss is a reproducibility blocker; recorded hashes/results do not replace missing executable source. Original typing/containment failures remain historical, unchanged. No browser launch/attachment, extension loading or cryptography occurred.

Current cleanup remains **NOT PERFORMED**. The earlier native-query failure's numeric cause remains unknown. Later structured recovery records establish historical inspection/reuse eligibility: **38 identities / 37 absent / one different reused PID**, zero root references, exclusive proof and zero signals/deletions. Those passes do not establish present eligibility: replacement helper sources subsequently became empty, reaching the user's explicit recurrence stop. [ADR-025](DECISIONS.md) and [the reconciliation report](../reports/milestones/2026-12-07-m2-1b-recovery-reconciliation.md) preserve this distinction and the sole approved budget adjustment to **48 MiB public/sanitized evidence**. Retain the exact marked root; do not execute empty helpers, produce further unattested runtime variants, signal saved PIDs or substitute old ownership proof. The historical cleanup's nine recorded owned pnpm junctions received explicit native no-follow identity/target proof, a documented difference from blanket reparse rejection; no general link traversal is authorized. This shared Windows environment is not a dedicated sandbox.

Signed Chrome158.0.8127.108 x64 remains a metadata target, not runtime evidence; approved native esbuild0.28.2 version/ten bundles and static local assets/CSP/manifests/metafiles have recorded passes. Packaging explicitly remains **readyForBrowserExecution: false / cryptoExecuted: false**. OSV/npm returned no advisory entries; GitHub HTTP403 remains unavailable coverage, and advertised attestations were not locally verified. Manifest-worker messaging, genuine browser RNG/CSP failures and browser memory/time limits remain unverified: **0/84 normal / 0/9 genuine failure** cases executed. Fault MV3 variants still lack an initial-prearm consumer; expected no-WASM registration failure conflicts with requiring an active worker. The approved native deadline bridge has only noncryptographic-child proof; actual browser directory grants/API support/transient filenames remain future gates. No process limit, compiler/CSP setting or browser policy was loosened; no whole-stack audit or production claim.

Browser/page/dedicated-worker/MV3, observed natural suspension/locked restart, envelope/nonce protocols, production KDF profiling, lifecycle and recovery/restore tests remain **PLANNED / NOT RUN**. A debugger-kept-alive worker, explicit Stop and natural idle must have distinct evidence; no polling/persistent key state can manufacture natural restart. A lost synthetic volatile canary demonstrates a fixture boundary, not production key erasure. Finite owned-process/helper/profile closure and exact cleanup are mandatory; this shared environment is not a dedicated sandbox. Independent review must cover exact dependencies/builds, envelope and device/recovery protocols, key lifecycle, client/server data flow and limitations before any production security claim. M2 cannot establish server authorization or encrypted sync by testing a standalone primitive; those later features require approved work and end-to-end evidence.
