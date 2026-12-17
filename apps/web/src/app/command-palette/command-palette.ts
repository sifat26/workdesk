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
import { LucideCommand, LucideSearch } from '@lucide/angular';
import { NAV_ITEMS, type NavItem } from '../core/navigation';
import { AppNavIcon } from '../shared/nav-icon';

@Component({
  selector: 'app-command-palette',
  imports: [A11yModule, LucideCommand, LucideSearch, AppNavIcon],
  templateUrl: './command-palette.html',
  host: { '(document:keydown)': 'onDocumentKeydown($event)' },
})
export class CommandPalette {
  private readonly router = inject(Router);
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('paletteInput');

  readonly closed = output<undefined>();
  readonly query = signal('');
  readonly selectedIndex = signal(0);

  readonly filteredItems = computed<readonly NavItem[]>(() => {
    const query = this.query().trim().toLowerCase();
    if (query === '') return NAV_ITEMS;
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.path.toLowerCase().includes(query),
    );
  });

  readonly activeOptionId = computed(() => {
    const items = this.filteredItems();
    if (items.length === 0) return null;
    const index = Math.min(this.selectedIndex(), items.length - 1);
    return `command-option-${index}`;
  });

  constructor() {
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
    const items = this.filteredItems();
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
      event.preventDefault();
      const index = Math.min(this.selectedIndex(), items.length - 1);
      const item = items[index];
      if (item !== undefined) this.select(item);
    }
  }

  select(item: NavItem): void {
    void this.router.navigateByUrl(item.path);
    this.closed.emit(undefined);
  }
}
