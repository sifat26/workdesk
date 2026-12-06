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
