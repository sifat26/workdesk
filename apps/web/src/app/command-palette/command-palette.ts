import { A11yModule } from '@angular/cdk/a11y';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  LucideCommand,
  LucideFileText,
  LucideKeyRound,
  LucideLink,
  LucideListTodo,
  LucideSearch,
  LucideUserCheck,
} from '@lucide/angular';
import {
  groupSearchResults,
  UniversalSearchService,
  type UniversalSearchResult,
} from '../core/universal-search.service';
import { AppNavIcon } from '../shared/nav-icon';

@Component({
  selector: 'app-command-palette',
  imports: [
    A11yModule,
    LucideCommand,
    LucideFileText,
    LucideKeyRound,
    LucideLink,
    LucideListTodo,
    LucideSearch,
    LucideUserCheck,
    AppNavIcon,
  ],
  templateUrl: './command-palette.html',
  host: { '(document:keydown)': 'onDocumentKeydown($event)' },
})
export class CommandPalette {
  private readonly router = inject(Router);
  private readonly searchService = inject(UniversalSearchService);
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('paletteInput');

  readonly closed = output<undefined>();
  readonly query = signal('');
  readonly selectedIndex = signal(0);

  readonly results = computed<readonly UniversalSearchResult[]>(() =>
    this.searchService.search(this.query()),
  );

  readonly groups = computed(() => {
    let offset = 0;
    return groupSearchResults(this.results()).map((entry) => ({
      group: entry.group,
      items: entry.items.map((result) => ({ result, index: offset++ })),
    }));
  });

  readonly activeOptionId = computed(() => {
    const results = this.results();
    if (results.length === 0) return null;
    const index = Math.min(this.selectedIndex(), results.length - 1);
    return `command-option-${index}`;
  });

  constructor() {
    void this.searchService.refresh();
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

  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit(undefined);
      return;
    }
    const results = this.results();
    if (results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.selectedIndex.update((index) => (index + 1) % results.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.selectedIndex.update((index) => (index - 1 + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const index = Math.min(this.selectedIndex(), results.length - 1);
      const result = results[index];
      if (result !== undefined) this.select(result);
    }
  }

  select(result: UniversalSearchResult): void {
    void this.router.navigateByUrl(result.path);
    this.closed.emit(undefined);
  }
}
