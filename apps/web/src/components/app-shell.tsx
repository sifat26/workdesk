import Link from 'next/link.js';
import type { ReactNode } from 'react';
import { ShellNavigation } from './shell-navigation.tsx';

export function AppShell({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="app-shell">
        <aside className="sidebar" aria-label="WorkDesk">
          <Link className="brand" href="/" aria-label="WorkDesk overview">
            <svg viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">
              <rect
                x="2"
                y="2"
                width="28"
                height="28"
                rx="7"
                stroke="currentColor"
                strokeWidth="1.7"
              />
              <path d="M9 10v12h14M16 10v12M9 16h14" stroke="currentColor" strokeWidth="1.7" />
            </svg>
            <span>WorkDesk</span>
          </Link>
          <p className="sidebar-caption">Your working space</p>
          <ShellNavigation />
          <div className="sidebar-note">
            <span className="sidebar-note-title">A look inside</span>
            <p>
              Explore a read-only example of a workspace. Personal features are not available yet.
            </p>
          </div>
        </aside>
        <div className="workspace">
          <header className="workspace-header">
            <span>Personal digital workspace</span>
            <span className="preview-label">Shell preview</span>
          </header>
          <div className="public-notice" role="note" aria-label="Preview content notice">
            <strong>Synthetic PUBLIC examples</strong>
            <span>Read-only. Nothing you do here is saved.</span>
          </div>
          <main id="main-content" tabIndex={-1}>
            {children}
          </main>
          <footer className="workspace-footer">
            <span>WorkDesk / Public preview</span>
            <span>Example content, no personal data.</span>
          </footer>
        </div>
      </div>
    </>
  );
}
