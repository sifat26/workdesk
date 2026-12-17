import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideMoon,
  LucidePanelLeftClose,
  LucidePanelLeftOpen,
  LucideSearch,
  LucideShieldCheck,
  LucideSun,
} from '@lucide/angular';
import { CommandPalette } from './command-palette/command-palette';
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
    LucideMoon,
    LucidePanelLeftClose,
    LucidePanelLeftOpen,
    LucideSearch,
    LucideShieldCheck,
    LucideSun,
  ],
  templateUrl: './app.html',
  host: { '(document:keydown)': 'onGlobalKeydown($event)' },
})
export class App {
  protected readonly navItems = NAV_ITEMS;
  protected readonly themeService = inject(ThemeService);
  protected readonly sidebarCollapsed = signal(false);
  protected readonly paletteOpen = signal(false);
  protected readonly themeLabel = computed(() =>
    this.themeService.theme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );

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

  protected onGlobalKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.paletteOpen.update((open) => !open);
    }
  }
}
