# WorkDesk — Project Overview

## Product vision

WorkDesk is a personal-first, modular digital workspace for developers and power users. It brings together secure information storage, knowledge capture, browser utilities, productivity tools, and optional AI assistance.

**Positioning:** Personal Digital Workspace for Developers and Power Users  
**Tagline:** Capture anything. Store securely. Find instantly. Use anywhere.

## Product principles

1. Personal-first; potential public release later.
2. Privacy and security by design.
3. Local-first experience with optional encrypted cloud synchronization.
4. AI is optional and uses user-provided API credentials or optional local models.
5. Modular architecture: features can be built and released gradually.
6. Start with a lightweight Chrome extension and web application.
7. Do not over-engineer early: modular monolith first.

## Confirmed product choices

- Initial browser support: Google Chrome only.
- Initial domain: none. Develop using localhost and VPS testing; acquire domain/subdomain later.
- Sync approach: hybrid local storage plus encrypted cloud sync.
- Storage approach: hybrid local PC, VPS, and optional Google Drive.
- AI: optional, user-controlled provider/API key; local AI may be considered.
- Audience: personal-first, with possible public release later.
- VPS: user has an Azure Student Pack VPS. CPU, RAM, disk, and OS still need confirmation before deployment sizing.
- The user is a developer familiar with Next.js, React, TypeScript, Angular, Node/Express, MongoDB/MySQL, Azure VPS, VS Code, Copilot, Codex, and AI coding tools.

## Platforms

### Initial
- Web application
- Chrome extension
- Backend API and worker

### Future
- Tauri desktop companion for OS-wide functionality such as desktop-wide recording
- Flutter mobile app

## Non-goals for the first release

Do not initially build:
- Public sharing and collaborative editing
- Real-time team collaboration
- Autonomous AI agent with broad access
- Desktop-wide recording inside the browser extension
- Flutter mobile client
- Team/enterprise management
- Microservices or Kubernetes
- Elasticsearch or a separate search cluster
- Advanced OCR or semantic search unless justified later

## Product success criteria

- A user can capture, organize, search, and retrieve useful information.
- Sensitive vault content is encrypted client-side before cloud storage.
- Users can work offline and synchronize later.
- Device enrollment and revocation are understandable and secure.
- Extension remains lightweight and event-driven.
- AI access is explicit, optional, and isolated from vault secrets.
- Backups can be restored and restore is tested.
