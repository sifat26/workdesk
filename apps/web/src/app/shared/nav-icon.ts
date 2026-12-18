import { Component, input } from '@angular/core';
import {
  LucideChartNoAxesColumn,
  LucideBookOpen,
  LucideBot,
  LucideCamera,
  LucideClipboard,
  LucideFolderTree,
  LucideLayoutDashboard,
  LucideLayoutGrid,
  LucideLink,
  LucideListTodo,
  LucideMail,
  LucideSettings,
  LucideUserCheck,
  LucideVault,
  LucideWrench,
} from '@lucide/angular';
import type { NavIconName } from '../core/navigation';

@Component({
  selector: 'app-nav-icon',
  host: { class: 'inline-flex shrink-0' },
  imports: [
    LucideChartNoAxesColumn,
    LucideBookOpen,
    LucideBot,
    LucideCamera,
    LucideClipboard,
    LucideFolderTree,
    LucideLayoutDashboard,
    LucideLayoutGrid,
    LucideLink,
    LucideListTodo,
    LucideMail,
    LucideSettings,
    LucideUserCheck,
    LucideVault,
    LucideWrench,
  ],
  template: `
    @switch (name()) {
      @case ('overview') {
        <svg lucideLayoutDashboard [size]="size()"></svg>
      }
      @case ('vault') {
        <svg lucideVault [size]="size()"></svg>
      }
      @case ('autofill') {
        <svg lucideUserCheck [size]="size()"></svg>
      }
      @case ('clipboard') {
        <svg lucideClipboard [size]="size()"></svg>
      }
      @case ('knowledge') {
        <svg lucideBookOpen [size]="size()"></svg>
      }
      @case ('studio') {
        <svg lucideFolderTree [size]="size()"></svg>
      }
      @case ('links') {
        <svg lucideLink [size]="size()"></svg>
      }
      @case ('tasks') {
        <svg lucideListTodo [size]="size()"></svg>
      }
      @case ('toolbox') {
        <svg lucideWrench [size]="size()"></svg>
      }
      @case ('capture') {
        <svg lucideCamera [size]="size()"></svg>
      }
      @case ('assistant') {
        <svg lucideBot [size]="size()"></svg>
      }
      @case ('mail') {
        <svg lucideMail [size]="size()"></svg>
      }
      @case ('settings') {
        <svg lucideSettings [size]="size()"></svg>
      }
      @case ('activity') {
        <svg lucideChartNoAxesColumn [size]="size()"></svg>
      }
      @default {
        <svg lucideLayoutGrid [size]="size()"></svg>
      }
    }
  `,
})
export class AppNavIcon {
  readonly name = input.required<NavIconName>();
  readonly size = input(18);
}
