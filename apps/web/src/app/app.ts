import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideLayers,
  LucideLogOut,
  LucideMenu,
  LucideMoon,
  LucidePanelLeftClose,
  LucidePanelLeftOpen,
  LucideSearch,
  LucideShieldCheck,
  LucideSun,
  LucideUser,
  LucideX,
} from '@lucide/angular';
import { CommandPalette } from './command-palette/command-palette';
import { AuthService } from './core/auth.service';
import { NAV_GROUP_ORDER, NAV_ITEMS } from './core/navigation';
import { ACCENT_PRESETS, ThemeService, type AccentName } from './core/theme.service';
import { ToastService } from './core/toast.service';
import { VaultSessionService } from './core/vault-session.service';
import { AppNavIcon } from './shared/nav-icon';
import { ToastStack } from './shared/toast-stack';

const VIEW_BADGES: Readonly<Record<string, string>> = {
  '/': 'E2EE Synced',
  '/studio': 'Encrypted Files',
  '/knowledge': 'Markdown + Images + PDF',
  '/mail': 'Focus Mode',
  '/vault': 'Zero-Knowledge',
  '/autofill': 'Extension Ready',
  '/clipboard': 'Explicit Capture',
  '/tasks': 'Plan & Track',
  '/links': 'Read Later',
  '/toolbox': '100% Local',
  '/capture': 'Local Capture',
  '/assistant': 'Memory-Only Key',
  '/activity': 'Opt-In · Hostname Only',
  '/settings': 'Workspace Settings',
};

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    CommandPalette,
    AppNavIcon,
    ToastStack,
    LucideLayers,
    LucideLogOut,
    LucideMenu,
    LucideMoon,
    LucidePanelLeftClose,
    LucidePanelLeftOpen,
    LucideSearch,
    LucideShieldCheck,
    LucideSun,
    LucideUser,
    LucideX,
  ],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onGlobalKeydown($event)' },
})
export class App {
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly mobileMediaQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)')
      : null;

  protected readonly accentPresets = ACCENT_PRESETS;
  protected readonly themeService = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  protected readonly vaultSession = inject(VaultSessionService);
  protected readonly toasts = inject(ToastService);

  protected readonly navGroups = NAV_GROUP_ORDER.map((group) => ({
    group,
    items: NAV_ITEMS.filter((item) => item.group === group),
  }));
  protected readonly sidebarCollapsed = signal(false);
  protected readonly mobileNavOpen = signal(false);
  protected readonly isMobile = signal(this.mobileMediaQuery?.matches ?? false);
  protected readonly sidebarCollapsedView = computed(() =>
    this.isMobile() ? false : this.sidebarCollapsed(),
  );
  protected readonly sidebarExpanded = computed(() =>
    this.isMobile() ? this.mobileNavOpen() : !this.sidebarCollapsed(),
  );
  protected readonly sidebarToggleLabel = computed(() => {
    if (this.isMobile()) return this.mobileNavOpen() ? 'Close navigation' : 'Open navigation';
    return this.sidebarCollapsed() ? 'Expand sidebar' : 'Collapse sidebar';
  });
  protected readonly paletteOpen = signal(false);
  protected readonly themeLabel = computed(() =>
    this.themeService.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );
  private readonly currentPath = signal(this.normalizePath(this.router.url));
  private readonly currentRoute = computed(() => {
    const path = this.currentPath();
    if (path === '/share') return { label: 'Shared Snapshot', badge: 'Encrypted Snapshot' };
    if (path.startsWith('/s/')) {
      return { label: 'Shared Link', badge: 'Encrypted Managed Share' };
    }
    const item = NAV_ITEMS.find((entry) => entry.path === path);
    if (item !== undefined) {
      return { label: item.label, badge: VIEW_BADGES[path] ?? 'Zero-Knowledge Suite' };
    }
    if (path === '/auth') return { label: 'Sign in', badge: 'Account' };
    return { label: 'WorkDesk', badge: 'Zero-Knowledge Suite' };
  });
  protected readonly currentTitle = computed(() => this.currentRoute().label);
  protected readonly currentBadge = computed(() => this.currentRoute().badge);
  protected readonly vaultUnlocked = this.vaultSession.unlocked;

  constructor() {
    void this.auth.initialize();
    const mediaQuery = this.mobileMediaQuery;
    if (mediaQuery !== null) {
      const handleChange = (event: MediaQueryListEvent) => {
        this.isMobile.set(event.matches);
        this.mobileNavOpen.set(false);
      };
      mediaQuery.addEventListener?.('change', handleChange);
      this.destroyRef.onDestroy(() => mediaQuery.removeEventListener?.('change', handleChange));
    }
    const navigationSubscription = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.currentPath.set(this.normalizePath(event.urlAfterRedirects));
        this.mobileNavOpen.set(false);
      }
    });
    this.destroyRef.onDestroy(() => navigationSubscription.unsubscribe());
  }

  protected toggleSidebar(): void {
    if (this.isMobile()) {
      this.mobileNavOpen.update((open) => !open);
      return;
    }
    this.sidebarCollapsed.update((collapsed) => !collapsed);
  }

  protected closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }

  protected toggleTheme(): void {
    this.themeService.toggle();
  }

  protected setAccent(accent: AccentName): void {
    this.themeService.setAccent(accent);
    const preset = ACCENT_PRESETS.find((entry) => entry.id === accent);
    if (preset !== undefined) {
      this.toasts.show(`${preset.label} accent`, 'Applied across every WorkDesk module.', 'info');
    }
  }

  protected toggleVaultFromShell(): void {
    if (this.vaultSession.unlocked()) {
      this.vaultSession.lock();
      this.toasts.show('Vault locked', 'Vault keys cleared from memory.', 'warning');
      return;
    }
    void this.router.navigateByUrl('/vault');
    this.toasts.show('Vault is locked', 'Unlock it securely from Secure Vault.', 'info');
  }

  protected openPalette(): void {
    this.paletteOpen.set(true);
  }

  protected closePalette(): void {
    this.paletteOpen.set(false);
  }

  protected async signOut(): Promise<void> {
    await this.auth.logout();
    this.closeMobileNav();
  }

  protected onGlobalKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.mobileNavOpen()) {
      this.mobileNavOpen.set(false);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.paletteOpen.update((open) => !open);
    }
  }

  private normalizePath(url: string): string {
    const path = url.split(/[?#]/u)[0] ?? '/';
    return path.length === 0 ? '/' : path;
  }
}
