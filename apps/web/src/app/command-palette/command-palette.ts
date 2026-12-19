import { A11yModule } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideShieldCheck, LucideSparkles } from '@lucide/angular';
import type { IconTone, NavIconName } from '../core/navigation';
import { ThemeService } from '../core/theme.service';
import { ToastService } from '../core/toast.service';
import {
  UniversalSearchService,
  type UniversalSearchGroup,
  type UniversalSearchResult,
} from '../core/universal-search.service';
import { AppNavIcon } from '../shared/nav-icon';

type PaletteCategory =
  'all' | 'files' | 'vault' | 'autofill' | 'mail' | 'tasks' | 'links' | 'actions';

interface PaletteCategoryOption {
  readonly id: PaletteCategory;
  readonly label: string;
}

const PALETTE_CATEGORIES: readonly PaletteCategoryOption[] = [
  { id: 'all', label: 'All' },
  { id: 'files', label: 'Files' },
  { id: 'vault', label: 'Vault' },
  { id: 'autofill', label: 'Autofill' },
  { id: 'mail', label: 'Mail' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'links', label: 'Links' },
  { id: 'actions', label: 'Actions' },
];

const GROUP_LABELS: Record<UniversalSearchGroup, string> = {
  Pages: 'Modules',
  Notes: 'Notes',
  Links: 'Links',
  Tasks: 'Tasks',
  Vault: 'Vault',
  Autofill: 'Autofill',
};

const GROUP_ICONS: Record<UniversalSearchGroup, NavIconName> = {
  Pages: 'overview',
  Notes: 'knowledge',
  Links: 'links',
  Tasks: 'tasks',
  Vault: 'vault',
  Autofill: 'autofill',
};

const GROUP_TONES: Record<UniversalSearchGroup, IconTone> = {
  Pages: 'ico-brand',
  Notes: 'ico-violet',
  Links: 'ico-orange',
  Tasks: 'ico-amber',
  Vault: 'ico-teal',
  Autofill: 'ico-indigo',
};

interface PaletteItem {
  readonly key: string;
  readonly group: string;
  readonly title: string;
  readonly subtitle: string;
  readonly path: string | null;
  readonly icon: NavIconName;
  readonly iconClass: IconTone;
  readonly previewMeta: string;
  readonly previewBody: string;
  readonly run: () => void;
}

interface PaletteAction {
  readonly key: string;
  readonly title: string;
  readonly subtitle: string;
  readonly path: string | null;
  readonly icon: NavIconName;
  readonly iconClass: IconTone;
  readonly previewMeta: string;
  readonly previewBody: string;
  readonly run: () => void;
}

@Component({
  selector: 'app-command-palette',
  imports: [A11yModule, LucideShieldCheck, LucideSparkles, AppNavIcon],
  templateUrl: './command-palette.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onDocumentKeydown($event)' },
})
export class CommandPalette {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchService = inject(UniversalSearchService);
  private readonly themeService = inject(ThemeService);
  private readonly toasts = inject(ToastService);
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('paletteInput');

  protected readonly categories = PALETTE_CATEGORIES;
  readonly closed = output<undefined>();
  readonly query = signal('');
  readonly category = signal<PaletteCategory>('all');
  readonly selectedIndex = signal(0);

  private readonly actions: readonly PaletteAction[] = [
    {
      key: 'action:open-mail',
      title: 'Open Mail Studio',
      subtitle: 'Compose responsive HTML email',
      path: '/mail',
      icon: 'mail',
      iconClass: 'ico-rose',
      previewMeta: 'Module · /mail',
      previewBody: 'Open the spacious Mail Studio composer with sandboxed preview and drafts.',
      run: () => this.navigateTo('/mail'),
    },
    {
      key: 'action:new-file',
      title: 'New file in File Studio',
      subtitle: 'Create an encrypted file',
      path: '/studio',
      icon: 'studio',
      iconClass: 'ico-blue',
      previewMeta: 'Module · /studio',
      previewBody: 'Open File Studio to create, edit, preview and share encrypted files.',
      run: () => this.navigateTo('/studio'),
    },
    {
      key: 'action:open-toolbox',
      title: 'Open Dev Toolbox',
      subtitle: 'Offline JSON, Base64 and UUID utilities',
      path: '/toolbox',
      icon: 'toolbox',
      iconClass: 'ico-slate',
      previewMeta: 'Module · /toolbox',
      previewBody: 'Everything runs locally in your browser with no server calls.',
      run: () => this.navigateTo('/toolbox'),
    },
    {
      key: 'action:toggle-theme',
      title: 'Toggle light / dark theme',
      subtitle: 'Soft Charcoal Dark ↔ Warm Editorial Light',
      path: null,
      icon: 'settings',
      iconClass: 'ico-emerald',
      previewMeta: 'Action · Appearance',
      previewBody: 'Switch the workspace theme. The preference is saved on this device only.',
      run: () => {
        this.themeService.toggle();
        this.toasts.show(
          this.themeService.theme() === 'dark'
            ? 'Soft Charcoal Dark Mode'
            : 'Warm Editorial Paper Light',
          'Theme preference saved on this device.',
          'info',
        );
        this.closed.emit(undefined);
      },
    },
  ];

  private readonly contentResults = computed<readonly UniversalSearchResult[]>(() =>
    this.searchService.search(this.query()),
  );

  readonly items = computed<readonly PaletteItem[]>(() => {
    const category = this.category();
    const needle = this.query().trim().toLowerCase();
    if (category === 'actions') {
      return this.matchingActions(needle).map((action) => this.fromAction(action));
    }

    const filtered = this.contentResults().filter((result) => {
      switch (category) {
        case 'files':
          return result.group === 'Notes';
        case 'vault':
          return result.group === 'Vault';
        case 'autofill':
          return result.group === 'Autofill';
        case 'tasks':
          return result.group === 'Tasks';
        case 'links':
          return result.group === 'Links';
        case 'mail':
          return result.path === '/mail' || result.path.startsWith('/mail?');
        default:
          return true;
      }
    });
    const contentItems = filtered.map((result) => this.fromResult(result));
    if (category !== 'all') return contentItems;
    return [
      ...contentItems,
      ...this.matchingActions(needle).map((action) => this.fromAction(action)),
    ];
  });

  readonly groups = computed(() => {
    let offset = 0;
    return groupSearchResultsByLabel(this.items()).map((entry) => ({
      group: entry.group,
      items: entry.items.map((item) => ({ item, index: offset++ })),
    }));
  });

  readonly activeItem = computed<PaletteItem | null>(() => {
    const items = this.items();
    if (items.length === 0) return null;
    return items[Math.min(this.selectedIndex(), items.length - 1)] ?? null;
  });

  readonly activeOptionId = computed(() => {
    const items = this.items();
    if (items.length === 0) return null;
    const index = Math.min(this.selectedIndex(), items.length - 1);
    return `command-option-${index}`;
  });

  constructor() {
    void this.searchService.refresh();
    const onEscapeCapture = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.closed.emit(undefined);
    };
    document.addEventListener('keydown', onEscapeCapture, true);
    this.destroyRef.onDestroy(() => document.removeEventListener('keydown', onEscapeCapture, true));
    afterNextRender(() => {
      this.input()?.nativeElement.focus();
    });
  }

  onQueryInput(event: Event): void {
    const target = event.target;
    const value = target instanceof HTMLInputElement ? target.value : '';
    this.query.set(value);
    this.selectedIndex.set(0);
  }

  setCategory(category: PaletteCategory): void {
    this.category.set(category);
    this.selectedIndex.set(0);
  }

  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') return;
    const items = this.items();
    if (items.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.selectedIndex.update((index) => (index + 1) % items.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.selectedIndex.update((index) => (index - 1 + items.length) % items.length);
      return;
    }
    if (event.key === 'Enter') {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target !== this.input()?.nativeElement &&
        target.closest('button, a') !== null
      ) {
        return;
      }
      event.preventDefault();
      const index = Math.min(this.selectedIndex(), items.length - 1);
      const item = items[index];
      if (item !== undefined) item.run();
    }
  }

  private matchingActions(needle: string): readonly PaletteAction[] {
    return this.actions.filter(
      (action) =>
        needle.length === 0 || `${action.title} ${action.subtitle}`.toLowerCase().includes(needle),
    );
  }

  select(result: UniversalSearchResult): void {
    void this.router.navigateByUrl(result.path);
    this.closed.emit(undefined);
  }

  openActive(): void {
    const item = this.activeItem();
    if (item !== null) item.run();
  }

  private navigateTo(path: string): void {
    void this.router.navigateByUrl(path);
    this.closed.emit(undefined);
  }

  private fromResult(result: UniversalSearchResult): PaletteItem {
    const pathLabel = GROUP_LABELS[result.group];
    const isVault = result.group === 'Vault';
    const body = isVault
      ? `${result.subtitle}\n\nSecret values are masked and never indexed or displayed in search.`
      : result.subtitle;
    return {
      key: result.key,
      group: pathLabel,
      title: result.title,
      subtitle: result.subtitle,
      path: result.path,
      icon: result.icon ?? GROUP_ICONS[result.group],
      iconClass: GROUP_TONES[result.group],
      previewMeta: `${pathLabel} · ${result.path}`,
      previewBody: body,
      run: () => this.select(result),
    };
  }

  private fromAction(action: PaletteAction): PaletteItem {
    return {
      key: action.key,
      group: 'Actions',
      title: action.title,
      subtitle: action.subtitle,
      path: action.path,
      icon: action.icon,
      iconClass: action.iconClass,
      previewMeta: action.previewMeta,
      previewBody: action.previewBody,
      run: action.run,
    };
  }
}

function groupSearchResultsByLabel(
  items: readonly PaletteItem[],
): { group: string; items: readonly PaletteItem[] }[] {
  const groups: { group: string; items: PaletteItem[] }[] = [];
  for (const item of items) {
    const existing = groups.find((entry) => entry.group === item.group);
    if (existing !== undefined) existing.items.push(item);
    else groups.push({ group: item.group, items: [item] });
  }
  return groups;
}
