import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideLogOut,
  LucideMoon,
  LucidePanelLeftClose,
  LucidePanelLeftOpen,
  LucideSearch,
  LucideShieldCheck,
  LucideSun,
  LucideUser,
} from '@lucide/angular';
import { CommandPalette } from './command-palette/command-palette';
import { AuthService } from './core/auth.service';
import { NAV_ITEMS } from './core/navigation';
import { ThemeService } from './core/theme.service';
import { AppNavIcon } from './shared/nav-icon';

@Component({
  selector: 'app-root',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    CommandPalette,
    AppNavIcon,
    LucideLogOut,
    LucideMoon,
    LucidePanelLeftClose,
    LucidePanelLeftOpen,
    LucideSearch,
    LucideShieldCheck,
    LucideSun,
    LucideUser,
  ],
  templateUrl: './app.html',
  host: { '(document:keydown)': 'onGlobalKeydown($event)' },
})
export class App {
  protected readonly navItems = NAV_ITEMS;
  protected readonly themeService = inject(ThemeService);
  protected readonly auth = inject(AuthService);
  protected readonly sidebarCollapsed = signal(false);
  protected readonly paletteOpen = signal(false);
  protected readonly themeLabel = computed(() =>
    this.themeService.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );

  constructor() {
    void this.auth.initialize();
  }

  protected toggleSidebar(): void {
    this.sidebarCollapsed.update((collapsed) => !collapsed);
  }

  protected toggleTheme(): void {
    this.themeService.toggle();
  }

  protected openPalette(): void {
    this.paletteOpen.set(true);
  }

  protected closePalette(): void {
    this.paletteOpen.set(false);
  }

  protected async signOut(): Promise<void> {
    await this.auth.logout();
  }

  protected onGlobalKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.paletteOpen.update((open) => !open);
    }
  }
}
