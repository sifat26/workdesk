# Shared tooling configuration

Private workspace-only configuration, consumed through these exports:

- `@workdesk/config/typescript`: strict TypeScript base, including unchecked-index and exact-optional checks. Defaults to ES2023/NodeNext without DOM or automatic ambient types. Consumers must select runtime libraries/types and their own input/output directories. Browser/bundler packages must explicitly override module resolution when they are introduced.
- `@workdesk/config/eslint`: ESLint flat configuration with JavaScript recommended rules and TypeScript strict/stylistic rules. These lint rules are syntax-based; TypeScript checking is a separate required command. Runtime-specific globals and framework rules belong to future consumers.
- `@workdesk/config/prettier`: two spaces, LF, single quotes, semicolons, trailing commas, and a 100-character print width.

The root `pnpm typecheck` checks the actual JavaScript tooling configurations and tests with `checkJs`. `pnpm test` runs four integration tests: a valid TypeScript consumer, rejection of strictness violations, ESLint enforcement, and stable formatting. Temporary synthetic TypeScript fixtures are removed after each test.

Node's built-in test runner avoids an additional test dependency. Later application packages must add meaningful test and build scripts for their own runtime; these tooling tests are not application coverage. There is no compilation/build step for this configuration-only package.

TypeScript is pinned to 6.0.3 because typescript-eslint 8.74.0 supports TypeScript below 6.1, not the observed latest 7.0.2. Update the compiler and lint stack together after verifying compatibility; do not bypass peer checks.
