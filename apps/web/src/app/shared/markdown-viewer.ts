import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { renderMarkdownPreview, renderRichMarkdown } from '../core/markdown';
import { ThemeService } from '../core/theme.service';

@Component({
  selector: 'app-markdown-viewer',
  template: '<div [innerHTML]="html()"></div>',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block min-w-0' },
})
export class MarkdownViewer {
  readonly markdown = input.required<string>();
  private readonly sanitizer = inject(DomSanitizer);
  private readonly theme = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly html = signal<SafeHtml>('');
  private generation = 0;

  constructor() {
    effect(() => {
      const source = this.markdown();
      const theme = this.theme.theme();
      const generation = ++this.generation;
      this.html.set(this.sanitizer.bypassSecurityTrustHtml(renderMarkdownPreview(source)));
      void renderRichMarkdown(source, theme)
        .then((html) => {
          if (!this.destroyRef.destroyed && generation === this.generation)
            this.html.set(this.sanitizer.bypassSecurityTrustHtml(html));
        })
        .catch(() => undefined);
    });
    this.destroyRef.onDestroy(() => {
      this.generation += 1;
      this.html.set('');
    });
  }
}
