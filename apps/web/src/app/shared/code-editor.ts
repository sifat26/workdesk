import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import { ThemeService } from '../core/theme.service';

const lightTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: 'var(--surface)',
      color: 'var(--foreground)',
      height: '100%',
      fontSize: '13px',
    },
    '.cm-content': { caretColor: 'var(--primary)', fontFamily: 'var(--font-mono)' },
    '.cm-gutters': {
      backgroundColor: 'var(--surface-muted)',
      color: 'var(--muted-foreground)',
      borderRight: '1px solid var(--border)',
    },
    '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--accent) 55%, transparent)' },
    '.cm-activeLineGutter': { backgroundColor: 'var(--accent)' },
    '&.cm-focused': { outline: '2px solid var(--ring)', outlineOffset: '-2px' },
  },
  { dark: false },
);

const darkTheme = EditorView.theme(
  {
    '&': { height: '100%', fontSize: '13px' },
  },
  { dark: true },
);

async function loadLanguageExtension(language: string, filename: string): Promise<Extension> {
  const extension = filename.toLowerCase().split('.').pop() ?? '';
  switch (language) {
    case 'markdown':
      return (await import('@codemirror/lang-markdown')).markdown();
    case 'html':
      return (await import('@codemirror/lang-html')).html();
    case 'css':
    case 'scss':
      return (await import('@codemirror/lang-css')).css();
    case 'javascript': {
      const { javascript } = await import('@codemirror/lang-javascript');
      return javascript({ jsx: extension === 'jsx', typescript: false });
    }
    case 'typescript': {
      const { javascript } = await import('@codemirror/lang-javascript');
      return javascript({ jsx: extension === 'tsx', typescript: true });
    }
    case 'json':
      return (await import('@codemirror/lang-json')).json();
    case 'yaml':
      return (await import('@codemirror/lang-yaml')).yaml();
    case 'sql':
      return (await import('@codemirror/lang-sql')).sql();
    case 'xml':
      return (await import('@codemirror/lang-xml')).xml();
    case 'python':
      return (await import('@codemirror/lang-python')).python();
    default:
      return [];
  }
}

@Component({
  selector: 'app-code-editor',
  host: { class: 'flex min-h-0 flex-1 flex-col' },
  template: `
    <div
      #host
      class="workdesk-code-editor h-full min-h-[320px] w-full overflow-hidden rounded-xl border border-border bg-surface"
      [attr.data-language]="language()"
    ></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeEditor {
  private readonly themeService = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private readonly languageCompartment = new Compartment();
  private readonly wrappingCompartment = new Compartment();
  private readonly readOnlyCompartment = new Compartment();
  private readonly themeCompartment = new Compartment();
  private view: EditorView | null = null;
  private destroyed = false;
  private languageRequest = 0;
  private ignoreScroll = false;

  readonly value = input('');
  readonly language = input('markdown');
  readonly filename = input('');
  readonly readOnly = input(false);
  readonly lineWrapping = input(true);

  readonly valueChange = output<string>();
  readonly cursorChange = output<{ line: number; column: number }>();
  readonly scrollRatioChange = output<number>();

  constructor() {
    effect(() => {
      const value = this.value();
      const view = this.view;
      if (view === null) return;
      const current = view.state.doc.toString();
      if (current === value) return;
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        selection: { anchor: Math.min(value.length, 0) },
      });
    });

    effect(() => {
      const language = this.language();
      const filename = this.filename();
      if (this.view === null) return;
      void this.applyLanguage(language, filename);
    });

    effect(() => {
      const dark = this.themeService.theme() === 'dark';
      this.view?.dispatch({
        effects: this.themeCompartment.reconfigure(dark ? [oneDark, darkTheme] : lightTheme),
      });
    });

    effect(() => {
      const readOnly = this.readOnly();
      this.view?.dispatch({
        effects: this.readOnlyCompartment.reconfigure(
          readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [],
        ),
      });
    });

    effect(() => {
      const wrapping = this.lineWrapping();
      this.view?.dispatch({
        effects: this.wrappingCompartment.reconfigure(wrapping ? EditorView.lineWrapping : []),
      });
    });

    afterNextRender(() => {
      if (this.destroyed) return;
      this.createEditor();
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.view?.destroy();
      this.view = null;
    });
  }

  insertAtCursor(text: string): void {
    const view = this.view;
    if (view === null || this.readOnly()) return;
    const selection = view.state.selection.main;
    view.dispatch({
      changes: { from: selection.from, to: selection.to, insert: text },
      selection: { anchor: selection.from + text.length },
    });
    view.focus();
  }

  jumpToLineColumn(line: number, column: number): void {
    const view = this.view;
    if (view === null) return;
    const targetLine = Math.max(1, Math.min(view.state.doc.lines, Math.floor(line)));
    const lineInfo = view.state.doc.line(targetLine);
    const targetColumn = Math.max(1, Math.min(lineInfo.length + 1, Math.floor(column)));
    const position = lineInfo.from + targetColumn - 1;
    view.dispatch({
      selection: { anchor: position },
      effects: EditorView.scrollIntoView(position, { y: 'center' }),
    });
    view.focus();
    this.emitCursor();
  }

  scrollToRatio(ratio: number): void {
    const view = this.view;
    if (view === null) return;
    const scroller = view.scrollDOM;
    const max = scroller.scrollHeight - scroller.clientHeight;
    if (max <= 0) return;
    this.ignoreScroll = true;
    scroller.scrollTop = Math.max(0, Math.min(1, ratio)) * max;
    queueMicrotask(() => {
      this.ignoreScroll = false;
    });
  }

  focus(): void {
    this.view?.focus();
  }

  getContent(): string {
    return this.view?.state.doc.toString() ?? this.value();
  }

  private createEditor(): void {
    const dark = this.themeService.theme() === 'dark';
    const view = new EditorView({
      state: EditorState.create({
        doc: this.value(),
        extensions: [
          basicSetup,
          this.languageCompartment.of([]),
          this.wrappingCompartment.of(this.lineWrapping() ? EditorView.lineWrapping : []),
          this.readOnlyCompartment.of(
            this.readOnly() ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [],
          ),
          this.themeCompartment.of(dark ? [oneDark, darkTheme] : lightTheme),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) this.valueChange.emit(update.state.doc.toString());
            if (update.docChanged || update.selectionSet) this.emitCursor();
          }),
        ],
      }),
      parent: this.host().nativeElement,
    });
    this.view = view;
    view.scrollDOM.addEventListener(
      'scroll',
      () => {
        if (this.ignoreScroll) return;
        const max = view.scrollDOM.scrollHeight - view.scrollDOM.clientHeight;
        this.scrollRatioChange.emit(max > 0 ? view.scrollDOM.scrollTop / max : 0);
      },
      { passive: true },
    );
    void this.applyLanguage(this.language(), this.filename());
    this.emitCursor();
  }

  private async applyLanguage(language: string, filename: string): Promise<void> {
    const request = ++this.languageRequest;
    const extension = await loadLanguageExtension(language, filename);
    if (this.destroyed || request !== this.languageRequest || this.view === null) return;
    this.view.dispatch({ effects: this.languageCompartment.reconfigure(extension) });
  }

  private emitCursor(): void {
    const view = this.view;
    if (view === null) return;
    const head = view.state.selection.main.head;
    const line = view.state.doc.lineAt(head);
    this.cursorChange.emit({ line: line.number, column: head - line.from + 1 });
  }
}
