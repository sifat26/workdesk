import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowRight, LucideDatabase, LucideSparkles } from '@lucide/angular';
import { AppNavIcon } from '../../shared/nav-icon';
import { NAV_ITEMS, type NavItem } from '../../core/navigation';

@Component({
  selector: 'app-overview-page',
  imports: [RouterLink, AppNavIcon, LucideArrowRight, LucideDatabase, LucideSparkles],
  templateUrl: './overview.html',
})
export class OverviewPage {
  protected readonly modules: readonly NavItem[] = NAV_ITEMS.filter((item) => item.path !== '/');
}
