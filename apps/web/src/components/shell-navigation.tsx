'use client';

import Link from 'next/link.js';
import { usePathname } from 'next/navigation.js';
import { navigation } from '../lib/navigation.ts';

export function NavigationLinks({ pathname }: { readonly pathname: string | null }) {
  return (
    <nav aria-label="Main navigation">
      <ul className="navigation-list">
        {navigation.map((item) => (
          <li key={item.href}>
            <Link href={item.href} aria-current={pathname === item.href ? 'page' : undefined}>
              <span className="navigation-number" aria-hidden="true">
                {item.number}
              </span>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ShellNavigation() {
  return <NavigationLinks pathname={usePathname()} />;
}
