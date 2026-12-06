# WorkDesk — Product Requirements Document

## 1. Identity and Security
- Account registration/login and secure sessions.
- Device enrollment, device list, revoke device/session.
- Passkeys/MFA and recovery workflow.
- Security event history and suspicious-session notifications.
- Separate server authentication from client-side data encryption keys.

## 2. Secure Vault
Store:
- Website logins and passwords
- API keys and tokens
- Database credentials
- SSH keys and hosting/VPS credentials
- Wi-Fi credentials
- Secure notes and recovery codes
- Custom fields

Features:
- Password generator and strength/duplicate checks.
- Password history and item versioning.
- Autofill with explicit user action.
- Clipboard clearing where supported.
- Auto-lock and re-authentication for sensitive actions.
- No plaintext secret logging or AI transmission.

## 3. Knowledge Hub
Supported content:
- Markdown, PDF, TXT, HTML, CSS/SCSS
- JS/TS/JSX/TSX, Angular and React snippets
- Node controllers, SQL, JSON
- Images and diagrams

Features:
- Syntax highlighting and Markdown preview.
- File preview, tags, full-text local search.
- Version history, related docs, quick copy.
- Fast paste-first capture.

## 4. Link and Research Manager
- Save current page, selected links, or multiple tabs.
- Store title, favicon, description, URL.
- Collections, tags, read-later, favorites.
- Duplicate/broken-link checks.
- Import/export.

## 5. Smart Capture Studio
- Viewport, full-page, selected-region, and custom screenshots.
- Annotation, blur/redaction, copy.
- Tab/window/screen recording with microphone/system audio where browser APIs permit.
- Pause/resume and local export; optional Drive export.
- Browser extension cannot capture all desktop activity. A Tauri companion is needed for desktop-wide capture.

## 6. Smart Autofill
- Personal, professional, address, education, and custom profiles.
- Name, email, phone, address, DOB, company, job title, skills, etc.
- Field mapping, e.g. “Applicant Name” → Full Name.
- Suggestions and one-click fill.
- Sensitive-field confirmation.
- Separate test-data generator with clear indication that values are fake.

## 7. Activity Insights
- Optional website/domain visit tracking.
- Optional page title/full URL.
- Visit count and active time: daily/weekly/monthly.
- Categories, focus goals, time warnings.
- Pause, clear, export, retention settings.
- Incognito excluded.
- Activity data is sensitive and tracking is OFF by default.

## 8. Tasks and Reminders
- Projects, tasks, subtasks, due dates, recurring reminders.
- Priority, notes, attachments, calendar.
- Browser notifications and reminder history.

## 9. Optional AI Assistant
- Ask My Documents, summarization, translation, grammar, code explanation, smart search.
- Prompt library.
- User-provided Gemini/OpenAI-compatible API key or optional local AI.
- Per-module opt-in permissions.
- Never send vault secrets to AI.
- Private document access requires explicit permission and confirmation.

## 10. Developer Toolbox
- JSON formatter/validator
- JWT decoder
- Base64 encode/decode
- URL encode/decode
- Regex tester
- UUID generator
- Timestamp converter
- Hash calculator
- Color tools
- SQL formatter
Prefer local processing.

## 11. Clipboard Manager
- Text/code/link/image history.
- Favorites, tags, search, expiry.
- Sensitive-content exclusion.
- User-initiated or explicitly permission-controlled capture.
- No covert continuous monitoring.

## 12. Sync and Backup
- Encrypted sync and local cache.
- Conflict resolution and versioning.
- Encrypted export/restore.
- Device synchronization.
- Optional Google Drive backup.

## Cross-cutting experience
- Universal Quick Search (suggested shortcut Ctrl+Shift+K).
- Universal Save via right-click for link/text/code/image/screenshot/task/reminder.
- Context-aware suggestions are opt-in.
- Workspace profiles: Work, Personal, Research, Development, Testing.

## Lightweight extension boundaries
The extension is a control center, not the entire platform:
- Popup quick actions.
- Background service worker.
- Content scripts only on demand.
- Context menu and keyboard shortcuts.
- Minimal local cache and API client.
- Heavy document editing, video editing, large AI workflows, and large databases belong in the web app or future desktop app.
