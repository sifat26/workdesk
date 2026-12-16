# M2.1b offline fixture recovery v64

2026-12-15. **PARTIAL** at `e31bf51`. The [test](evidence/2026-12-08-m2-1b-next-attempt/fixture-recovery-v64-20261215-a1/recovery.test.mjs) reconstructs inputs in memory. It leaves the missing run directory untouched.

The [preflight archive](evidence/2026-12-07-m2-1b-browser-preflight.json) and repository transformations reproduce 39/52 external paths (243,195 bytes). All 62 repository paths match after restoring seven historical newline layouts in memory. The test checks byte lengths and SHA-256 against v22. It also reproduces all nine intermediate MV3 JavaScript files against the archived v3 workspace manifest. Its bundle hashes match the 12 outstanding bundle paths (nine distinct outputs). The final bundles themselves remain unavailable.

The archived worker accepts `/mv3.html`. The selected controller preserves `/controller104-v11.html` when sending readiness. Both reconstructed fault pages lack the handshake button required for each new bridge. These are static checks of the [known blockers](2026-12-13-m2-1b-js-worker-wasm-review.md).

`git status`, `git ls-tree`, `git cat-file`, Node archive inspection, `npm cache ls`, `pnpm store path` and read-only pnpm index checks found no original ownership file or usable bundle copies. The checked caches lack libsodium-sumo and libsodium-wrappers-sumo 0.8.4. Seek a verified backup first. Never synthesize ownership or resume from a restored copy. ADR-035 remains in force.

For the linked test, `node --test` passed 3/3. `pnpm exec eslint` with `--max-warnings 0`, `pnpm exec prettier --check` and `pnpm exec tsc --ignoreConfig --noEmit --allowJs --checkJs --module nodenext --target es2023 --types node` passed after correcting CRLF matching, regex spacing and type checks. Product tests, lint, typecheck, build, candidate and Chrome were NOT RUN. Acceptance remains 0/84 normal and 0/9 failure. Added this report, test and receipt. Appended status and handoff. No deletions or new decision.
