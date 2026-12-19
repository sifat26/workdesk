import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import {
  LucideBinary,
  LucideBraces,
  LucideCheck,
  LucideClock,
  LucideCopy,
  LucideDatabase,
  LucideHash,
  LucideInfo,
  LucideKeyRound,
  LucideLink,
  LucidePalette,
  LucideRegex,
  LucideWrench,
} from '@lucide/angular';
import {
  buildRegexSegments,
  convertTimestamp,
  decodeBase64UrlUtf8,
  decodeBase64Utf8,
  decodeJwt,
  decodeUrlComponent,
  encodeBase64UrlUtf8,
  encodeBase64Utf8,
  encodeUrlComponent,
  evaluateContrast,
  formatJson,
  formatSql,
  generateUuidV4,
  parseColor,
  parseQueryParams,
  sha256Hex,
  testRegex,
  type JsonFormatResult,
  type JwtDecoded,
  type TimestampUnit,
} from '../../core/toolbox-utils';

type ToolTab =
  'json' | 'base64' | 'jwt' | 'uuid' | 'hash' | 'url' | 'regex' | 'timestamp' | 'color' | 'sql';

type RegexFlag = 'g' | 'i' | 'm' | 's';

function fieldValue(event: Event): string {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return target.value;
  }
  return '';
}

@Component({
  selector: 'app-toolbox-page',
  imports: [
    LucideBinary,
    LucideBraces,
    LucideCheck,
    LucideClock,
    LucideCopy,
    LucideDatabase,
    LucideHash,
    LucideInfo,
    LucideKeyRound,
    LucideLink,
    LucidePalette,
    LucideRegex,
    LucideWrench,
  ],
  templateUrl: './toolbox.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolboxPage {
  protected readonly tab = signal<ToolTab>('json');
  protected readonly copiedKey = signal<string | null>(null);

  protected readonly jsonInput = signal('{"hello":"world","items":[1,2,3]}');
  protected readonly jsonResult = signal<JsonFormatResult>(
    formatJson('{"hello":"world","items":[1,2,3]}'),
  );

  protected readonly base64Input = signal('WorkDesk — UTF-8 safe encoding ✓');
  protected readonly base64Output = signal('');

  protected readonly jwtInput = signal('');
  protected readonly jwtResult = signal<JwtDecoded>(decodeJwt(''));

  protected readonly uuidCount = signal(4);
  protected readonly uuids = signal<string[]>([]);

  protected readonly hashInput = signal('');
  protected readonly hashOutput = signal('');
  protected readonly hashError = signal<string | null>(null);

  protected readonly urlInput = signal('name=WorkDesk&tag=a%20b&tag=local');
  protected readonly urlOutput = signal('');
  protected readonly urlError = signal<string | null>(null);
  protected readonly queryParams = computed(() => parseQueryParams(this.urlInput()));

  protected readonly regexPattern = signal('(\\w+)-(\\d+)');
  protected readonly regexFlags = signal('g');
  protected readonly regexInput = signal('a-1 b-22');
  protected readonly regexResult = computed(() =>
    testRegex(this.regexPattern(), this.regexFlags(), this.regexInput()),
  );
  protected readonly regexSegments = computed(() =>
    buildRegexSegments(this.regexInput(), this.regexResult().matches),
  );

  protected readonly timestampInput = signal(String(Math.floor(Date.now() / 1000)));
  protected readonly timestampUnit = signal<TimestampUnit>('auto');
  protected readonly timestampResult = computed(() =>
    convertTimestamp(this.timestampInput(), this.timestampUnit()),
  );

  protected readonly colorInput = signal('#4f46e5');
  protected readonly colorResult = computed(() => parseColor(this.colorInput()));
  protected readonly contrastForeground = signal('#ffffff');
  protected readonly contrastBackground = signal('#4f46e5');
  protected readonly contrastResult = computed(() =>
    evaluateContrast(this.contrastForeground(), this.contrastBackground()),
  );

  protected readonly sqlInput = signal(
    'select id, name from users where active = true order by name desc limit 10',
  );
  protected readonly sqlOutput = computed(() => formatSql(this.sqlInput()));

  protected readonly tabs: readonly { readonly id: ToolTab; readonly label: string }[] = [
    { id: 'json', label: 'JSON' },
    { id: 'base64', label: 'Base64' },
    { id: 'jwt', label: 'JWT Decoder' },
    { id: 'uuid', label: 'UUID v4' },
    { id: 'hash', label: 'SHA-256' },
    { id: 'url', label: 'URL' },
    { id: 'regex', label: 'Regex' },
    { id: 'timestamp', label: 'Timestamp' },
    { id: 'color', label: 'Color' },
    { id: 'sql', label: 'SQL' },
  ];

  protected setTab(tab: ToolTab): void {
    this.tab.set(tab);
  }

  protected onJsonInput(event: Event): void {
    const value = fieldValue(event);
    this.jsonInput.set(value);
    this.jsonResult.set(formatJson(value));
  }

  protected formatJsonInput(minify: boolean): void {
    this.jsonResult.set(formatJson(this.jsonInput(), minify));
  }

  protected onBase64Input(event: Event): void {
    this.base64Input.set(fieldValue(event));
  }

  protected encodeBase64(): void {
    this.base64Output.set(encodeBase64Utf8(this.base64Input()));
  }

  protected encodeBase64Url(): void {
    this.base64Output.set(encodeBase64UrlUtf8(this.base64Input()));
  }

  protected decodeBase64(): void {
    const result = decodeBase64Utf8(this.base64Input());
    this.base64Output.set(result.ok ? result.output : `Error: ${result.error ?? 'Invalid input'}`);
  }

  protected decodeBase64Url(): void {
    const result = decodeBase64UrlUtf8(this.base64Input());
    this.base64Output.set(result.ok ? result.output : `Error: ${result.error ?? 'Invalid input'}`);
  }

  protected onJwtInput(event: Event): void {
    const value = fieldValue(event);
    this.jwtInput.set(value);
    this.jwtResult.set(decodeJwt(value));
  }

  protected onUuidCountInput(event: Event): void {
    const raw = Number.parseInt(fieldValue(event), 10);
    this.uuidCount.set(Number.isFinite(raw) ? Math.min(20, Math.max(1, raw)) : 1);
  }

  protected generateUuids(): void {
    const count = this.uuidCount();
    this.uuids.set(Array.from({ length: count }, () => generateUuidV4()));
  }

  protected onHashInput(event: Event): void {
    this.hashInput.set(fieldValue(event));
  }

  protected async computeHash(): Promise<void> {
    this.hashError.set(null);
    try {
      this.hashOutput.set(await sha256Hex(this.hashInput()));
    } catch {
      this.hashOutput.set('');
      this.hashError.set('Unable to compute SHA-256 in this browser context.');
    }
  }

  protected onUrlInput(event: Event): void {
    this.urlInput.set(fieldValue(event));
    this.urlError.set(null);
  }

  protected runUrlEncode(): void {
    this.urlError.set(null);
    try {
      this.urlOutput.set(encodeUrlComponent(this.urlInput()));
    } catch {
      this.urlOutput.set('');
      this.urlError.set('Unable to URL-encode this input.');
    }
  }

  protected runUrlDecode(): void {
    const result = decodeUrlComponent(this.urlInput());
    this.urlOutput.set(result.ok ? result.output : '');
    this.urlError.set(result.error);
  }

  protected onRegexPatternInput(event: Event): void {
    this.regexPattern.set(fieldValue(event));
  }

  protected onRegexInput(event: Event): void {
    this.regexInput.set(fieldValue(event));
  }

  protected toggleRegexFlag(flag: RegexFlag): void {
    const current = new Set(this.regexFlags().split(''));
    if (current.has(flag)) current.delete(flag);
    else current.add(flag);
    this.regexFlags.set(
      ['g', 'i', 'm', 's'].filter((candidate) => current.has(candidate)).join(''),
    );
  }

  protected regexMatchesText(): string {
    return this.regexResult()
      .matches.map((match) =>
        match.groups.length > 0
          ? `${match.value} (${match.groups.map((group) => group ?? '').join(', ')})`
          : match.value,
      )
      .join('\n');
  }

  protected hasRegexFlag(flag: RegexFlag): boolean {
    return this.regexFlags().includes(flag);
  }

  protected onTimestampInput(event: Event): void {
    this.timestampInput.set(fieldValue(event));
  }

  protected onTimestampUnitChange(event: Event): void {
    const value = fieldValue(event);
    this.timestampUnit.set(value === 'seconds' || value === 'milliseconds' ? value : 'auto');
  }

  protected setTimestampNow(): void {
    this.timestampInput.set(String(Math.floor(Date.now() / 1000)));
    this.timestampUnit.set('seconds');
  }

  protected onColorInput(event: Event): void {
    this.colorInput.set(fieldValue(event));
  }

  protected onContrastForegroundInput(event: Event): void {
    this.contrastForeground.set(fieldValue(event));
  }

  protected onContrastBackgroundInput(event: Event): void {
    this.contrastBackground.set(fieldValue(event));
  }

  protected onSqlInput(event: Event): void {
    this.sqlInput.set(fieldValue(event));
  }

  protected async copy(text: string, key: string): Promise<void> {
    if (
      text.length === 0 ||
      typeof navigator === 'undefined' ||
      navigator.clipboard === undefined
    ) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      this.copiedKey.set(key);
      globalThis.setTimeout(() => {
        if (this.copiedKey() === key) this.copiedKey.set(null);
      }, 1500);
    } catch {
      // Clipboard may be unavailable without permission.
    }
  }
}
