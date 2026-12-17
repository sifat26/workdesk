import { Component, signal } from '@angular/core';
import {
  LucideBinary,
  LucideBraces,
  LucideCheck,
  LucideCopy,
  LucideHash,
  LucideInfo,
  LucideKeyRound,
  LucideWrench,
} from '@lucide/angular';
import {
  decodeBase64Utf8,
  decodeBase64UrlUtf8,
  decodeJwt,
  encodeBase64UrlUtf8,
  encodeBase64Utf8,
  formatJson,
  generateUuidV4,
  sha256Hex,
  type JsonFormatResult,
  type JwtDecoded,
} from '../../core/toolbox-utils';

type ToolTab = 'json' | 'base64' | 'jwt' | 'uuid' | 'hash';

function fieldValue(event: Event): string {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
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
    LucideCopy,
    LucideHash,
    LucideInfo,
    LucideKeyRound,
    LucideWrench,
  ],
  templateUrl: './toolbox.html',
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

  protected readonly tabs: readonly { readonly id: ToolTab; readonly label: string }[] = [
    { id: 'json', label: 'JSON' },
    { id: 'base64', label: 'Base64' },
    { id: 'jwt', label: 'JWT Decoder' },
    { id: 'uuid', label: 'UUID v4' },
    { id: 'hash', label: 'SHA-256' },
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
