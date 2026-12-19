import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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
import type { IconTone, NavIconName } from '../core/navigation';

const ICON_TONES: Record<NavIconName, IconTone> = {
  overview: 'ico-brand',
  vault: 'ico-teal',
  autofill: 'ico-indigo',
  clipboard: 'ico-cyan',
  knowledge: 'ico-violet',
  studio: 'ico-blue',
  links: 'ico-orange',
  tasks: 'ico-amber',
  toolbox: 'ico-slate',
  capture: 'ico-pink',
  assistant: 'ico-violet',
  activity: 'ico-lime',
  mail: 'ico-rose',
  settings: 'ico-slate',
};

@Component({
  selector: 'app-nav-icon',
  host: { class: 'inline-flex shrink-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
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
    <span
      [class]="'app-ico ' + toneClass()"
      [class.app-ico-lg]="large()"
      aria-hidden="true"
      data-testid="nav-icon"
    >
      @switch (name()) {
        @case ('overview') {
          <svg lucideLayoutDashboard [size]="glyphSize()"></svg>
        }
        @case ('vault') {
          <svg lucideVault [size]="glyphSize()"></svg>
        }
        @case ('autofill') {
          <svg lucideUserCheck [size]="glyphSize()"></svg>
        }
        @case ('clipboard') {
          <svg lucideClipboard [size]="glyphSize()"></svg>
        }
        @case ('knowledge') {
          <svg lucideBookOpen [size]="glyphSize()"></svg>
        }
        @case ('studio') {
          <svg lucideFolderTree [size]="glyphSize()"></svg>
        }
        @case ('links') {
          <svg lucideLink [size]="glyphSize()"></svg>
        }
        @case ('tasks') {
          <svg lucideListTodo [size]="glyphSize()"></svg>
        }
        @case ('toolbox') {
          <svg lucideWrench [size]="glyphSize()"></svg>
        }
        @case ('capture') {
          <svg lucideCamera [size]="glyphSize()"></svg>
        }
        @case ('assistant') {
          <svg lucideBot [size]="glyphSize()"></svg>
        }
        @case ('mail') {
          <svg lucideMail [size]="glyphSize()"></svg>
        }
        @case ('settings') {
          <svg lucideSettings [size]="glyphSize()"></svg>
        }
        @case ('activity') {
          <svg lucideChartNoAxesColumn [size]="glyphSize()"></svg>
        }
        @default {
          <svg lucideLayoutGrid [size]="glyphSize()"></svg>
        }
      }
    </span>
  `,
})
export class AppNavIcon {
  readonly name = input.required<NavIconName>();
  readonly size = input(18);
  readonly color = input<IconTone | null>(null);

  protected readonly large = computed(() => this.size() >= 20);
  protected readonly glyphSize = computed(() => (this.size() >= 20 ? 17 : 14));
  protected readonly toneClass = computed(() => this.color() ?? ICON_TONES[this.name()]);
}
