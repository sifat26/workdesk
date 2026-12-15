# WorkDesk web shell

This is the bounded M3 Next.js App Router shell, not full M3 acceptance.

- `/` is Overview; `/sample` is the read-only Sample workspace.
- Unknown routes have a matching recovery page.
- All authored examples are synthetic PUBLIC content. Nothing is saved.
- No authentication, vault, capture, editing, API client, sync, browser extension, or private storage is implemented.
- Fonts, SVG artwork, styles, and examples are local. The application has no analytics or remote assets.

## Toolchain and commands

Exact direct dependencies: Next.js **16.5.1**, React and React DOM **19.3.1**.
Exact development dependencies: TypeScript **6.0.3**, Node types **24.19.4**,
React types **19.3.3**, React DOM types **19.3.0**, and the existing workspace configuration.
The repository pins pnpm **11.7.0** and Node **24.16.0**, with an engine range of `>=24.16.0 <25`.
Registry engine/peer declarations were checked before installation; no canary or preview release is used.

From the repository root in PowerShell:

```powershell
$env:NEXT_TELEMETRY_DISABLED='1'
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter @workdesk/web lint
pnpm --filter @workdesk/web typecheck
pnpm --filter @workdesk/web build
pnpm --filter @workdesk/web test
```

Keep `NEXT_TELEMETRY_DISABLED=1` set for all Next/Turbo commands. Turbo forwards it explicitly.
No credentials or application environment variables are required; no new secret configuration is introduced.
The test command expects an existing production build. It compiles tests without deleting existing output,
then uses the Node test runner for server-rendered behavior, content escaping, navigation semantics,
and production route artifacts. It starts no HTTP listener and needs no browser.

For separately permitted interactive development, package-local `dev` and `start` commands bind to
`127.0.0.1`; they are not needed by static validation. `start` requires a production build.

## Implementation boundary

Pages and the shared shell render on the server. Only active navigation uses a client boundary.
Strict shared TypeScript checks remain enabled, including library declaration checking.
The web package enables ES2024 library declarations for Next.js Promise types, supported by Node 24.
Explicit relative TypeScript imports resolve in Next.js; TypeScript rewrites their extensions when
emitting the Node test build.
Next generates the ignored `next-env.d.ts`; it is not hand-authored.
CSS has a local declaration for strict side-effect imports.

The layout uses an always-visible navigation bar on narrow screens and a sidebar on larger screens,
with flexible grids, wrapping, visible focus indicators, a skip link, semantic headings, and local system fonts.
There are no animations, editable controls, or actions implying unavailable functionality.
Browser keyboard operation, viewport rendering, visual review, and accessibility acceptance still require
separate validation; source inspection and server-render tests cannot establish those outcomes.
The production route-artifact test checks prerendered pages and recovery content, not live HTTP status codes.

Root API/configuration suites include listeners, temporary directories and cleanup. When those operations
are excluded, use the permitted API environment/target subset and compiler checks; do not treat a subset
as complete API regression or database acceptance. Existing M1/M2 gates remain independent.
