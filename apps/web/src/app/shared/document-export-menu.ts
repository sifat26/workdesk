import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  createDocxExport,
  createHtmlExport,
  createPrintSession,
  downloadExport,
  exportFilename,
  exportMarkdown,
  type ExportDocument,
  type PrintSession,
} from '../core/document-export';

type ExportFormat = 'md' | 'html' | 'docx' | 'pdf';

@Component({
  selector: 'app-document-export',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative inline-block text-left">
      <button
        type="button"
        class="rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
        [disabled]="busy()"
        [attr.aria-expanded]="open()"
        aria-haspopup="menu"
        (click)="open.set(!open())"
        data-testid="export-toggle"
      >
        {{ busy() ? 'Exporting...' : 'Export' }}
      </button>
      @if (open()) {
        <div
          role="menu"
          aria-label="Export document"
          class="absolute right-0 z-30 mt-2 grid min-w-44 gap-1 rounded-xl border border-border bg-surface p-2 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            class="rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-primary"
            (click)="exportAs('md')"
          >
            Download .md
          </button>
          <button
            type="button"
            role="menuitem"
            class="rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-primary"
            (click)="exportAs('html')"
          >
            Download .html
          </button>
          <button
            type="button"
            role="menuitem"
            class="rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-primary"
            (click)="exportAs('docx')"
          >
            Export .docx
          </button>
          <button
            type="button"
            role="menuitem"
            class="rounded-lg px-3 py-2 text-left text-sm text-foreground hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-primary"
            (click)="exportAs('pdf')"
          >
            Export PDF
          </button>
        </div>
      }
      @if (notice()) {
        <p
          role="status"
          class="mt-2 max-w-sm text-xs text-muted-foreground"
          data-testid="export-notice"
        >
          {{ notice() }}
        </p>
      }
    </div>
  `,
  host: { '(keydown.escape)': 'open.set(false)', '(focusout)': 'closeOnBlur($event)' },
})
export class DocumentExportMenu {
  readonly markdown = input.required<string>();
  readonly title = input('');
  readonly filename = input('');
  readonly language = input('');

  private readonly destroyRef = inject(DestroyRef);
  private generation = 0;
  private documentSnapshot = '';
  private controller: AbortController | undefined;
  private printSession: PrintSession | undefined;
  private readonly downloads = new Set<() => void>();
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal('');

  constructor() {
    effect(() => {
      // Invalidate exports when the active document changes or a parent clears it on lock.
      const snapshot = JSON.stringify([
        this.markdown(),
        this.title(),
        this.filename(),
        this.language(),
      ]);
      if (snapshot === this.documentSnapshot) return;
      this.documentSnapshot = snapshot;
      this.clear();
    });
    this.destroyRef.onDestroy(() => {
      this.clear();
    });
  }

  protected closeOnBlur(event: FocusEvent): void {
    if (
      !(event.currentTarget instanceof HTMLElement) ||
      !event.currentTarget.contains(event.relatedTarget as Node | null)
    )
      this.open.set(false);
  }

  protected async exportAs(format: ExportFormat): Promise<void> {
    if (this.busy() || this.destroyRef.destroyed) return;
    this.clear();
    const generation = this.generation;
    const controller = new AbortController();
    this.controller = controller;
    const snapshot: ExportDocument = {
      markdown: this.markdown(),
      title: this.title(),
      filename: this.filename(),
      language: this.language(),
    };
    const current = () =>
      !this.destroyRef.destroyed &&
      generation === this.generation &&
      !controller.signal.aborted &&
      snapshot.markdown === this.markdown() &&
      snapshot.title === this.title() &&
      snapshot.filename === this.filename() &&
      snapshot.language === this.language();
    this.open.set(false);
    this.busy.set(true);
    let printer: PrintSession | undefined;
    try {
      // Keep synchronous creation inside this user gesture, before rich rendering.
      printer = format === 'pdf' ? createPrintSession() : undefined;
      this.printSession = printer;
      if (format === 'pdf' || format === 'html') {
        const html = await createHtmlExport(snapshot);
        if (!current()) return;
        if (printer) {
          await printer.print(html, controller.signal);
          if (current())
            this.notice.set('Print dialog opened. Choose Save as PDF to save this document.');
        } else {
          this.downloads.add(
            downloadExport(
              new Blob([html], { type: 'text/html;charset=utf-8' }),
              exportFilename(snapshot, 'html'),
            ),
          );
          this.notice.set(
            'HTML download requested. The file contains a plaintext copy of this document.',
          );
        }
      } else if (format === 'docx') {
        const result = await createDocxExport(snapshot, controller.signal);
        if (!current()) return;
        this.downloads.add(downloadExport(result.blob, exportFilename(snapshot, 'docx')));
        this.notice.set(['Word download requested.', ...result.notices].join(' '));
      } else {
        this.downloads.add(
          downloadExport(
            new Blob([exportMarkdown(snapshot)], { type: 'text/markdown;charset=utf-8' }),
            exportFilename(snapshot, 'md'),
          ),
        );
        this.notice.set(
          'Markdown download requested. The file contains a plaintext copy of this document.',
        );
      }
    } catch {
      printer?.dispose();
      if (current())
        this.notice.set(
          'This export could not be prepared. Please try again, or download Markdown.',
        );
    } finally {
      if (current()) this.busy.set(false);
    }
  }

  private clear(): void {
    this.generation += 1;
    this.controller?.abort();
    this.controller = undefined;
    this.printSession?.dispose();
    this.printSession = undefined;
    for (const dispose of this.downloads) dispose();
    this.downloads.clear();
    this.busy.set(false);
    this.notice.set('');
    this.open.set(false);
  }
}
