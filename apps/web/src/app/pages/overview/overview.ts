import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowRight, LucideDatabase, LucideSparkles } from '@lucide/angular';
import { AuthService } from '../../core/auth.service';
import { NAV_ITEMS, type NavItem } from '../../core/navigation';
import { SyncEngineService } from '../../core/sync-engine.service';
import { VaultItemsService } from '../../core/vault-items.service';
import { VaultSessionService } from '../../core/vault-session.service';
import { AppNavIcon } from '../../shared/nav-icon';

@Component({
  selector: 'app-overview-page',
  imports: [RouterLink, AppNavIcon, LucideArrowRight, LucideDatabase, LucideSparkles],
  templateUrl: './overview.html',
})
export class OverviewPage {
  private readonly auth = inject(AuthService);
  private readonly vaultSession = inject(VaultSessionService);
  private readonly vaultItems = inject(VaultItemsService);
  private readonly syncEngine = inject(SyncEngineService);

  protected readonly modules: readonly NavItem[] = NAV_ITEMS.filter((item) => item.path !== '/');
  protected readonly authStatus = this.auth.status;
  protected readonly user = this.auth.user;
  protected readonly vaultUnlocked = this.vaultSession.unlocked;
  protected readonly hasUnlockedData = computed(
    () => this.auth.status() === 'authenticated' && this.vaultSession.unlocked(),
  );
  protected readonly loading = this.vaultItems.loading;

  protected readonly counts = computed(() => {
    const notes = this.vaultItems.notes().length;
    const links = this.vaultItems.links().length;
    const openTasks = this.vaultItems
      .tasks()
      .filter((task) => task.payload.status !== 'done').length;
    const pending = this.syncEngine.pendingCount();
    return { notes, links, openTasks, pending };
  });

  constructor() {
    void this.auth.initialize().then(() => {
      if (this.vaultItems.canRead()) void this.vaultItems.refresh();
    });
  }
}
