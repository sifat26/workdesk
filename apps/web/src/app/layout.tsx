import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '../components/app-shell.tsx';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Overview | WorkDesk', template: '%s | WorkDesk' },
  description: 'A read-only WorkDesk shell with synthetic PUBLIC examples. Nothing is saved.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
