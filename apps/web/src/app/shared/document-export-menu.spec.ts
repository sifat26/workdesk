import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DocumentExportMenu } from './document-export-menu';

async function setup() {
  await TestBed.configureTestingModule({ imports: [DocumentExportMenu] }).compileComponents();
  const fixture = TestBed.createComponent(DocumentExportMenu);
  fixture.componentRef.setInput('markdown', '# Synthetic document');
  fixture.componentRef.setInput('title', 'Synthetic');
  fixture.detectChanges();
  const click = (label: string) => {
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    const button = buttons.find((element) => element.textContent?.trim() === label);
    if (!button) throw new Error(`Missing button: ${label}`);
    button.click();
  };
  return { fixture, click };
}

afterEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

describe('DocumentExportMenu', () => {
  it('offers four explicit formats and downloads safely fenced code Markdown', async () => {
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:menu-test');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    let filename = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      filename = this.download;
    });
    const { fixture, click } = await setup();
    fixture.componentRef.setInput('markdown', '# code\n```');
    fixture.componentRef.setInput('language', 'typescript');
    fixture.componentRef.setInput('filename', 'example.ts');
    fixture.detectChanges();
    click('Export');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role="menuitem"]')).toHaveLength(4);
    click('Download .md');
    fixture.detectChanges();
    expect(filename).toBe('example.md');
    expect(await (create.mock.calls[0]?.[0] as Blob).text()).toBe(
      '````typescript\n# code\n```\n````',
    );
    expect(fixture.nativeElement.textContent).toContain('Markdown download requested');
    fixture.destroy();
    expect(revoke).toHaveBeenCalledWith('blob:menu-test');
  });

  it('shows busy state and suppresses a late HTML download after destruction', async () => {
    const create = vi.spyOn(URL, 'createObjectURL');
    const { fixture, click } = await setup();
    click('Export');
    fixture.detectChanges();
    click('Download .html');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Exporting...');
    fixture.destroy();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(create).not.toHaveBeenCalled();
  });

  it('creates print isolation during the gesture and removes it on destruction', async () => {
    const { fixture, click } = await setup();
    click('Export');
    fixture.detectChanges();
    click('Export PDF');
    const frame = document.querySelector('iframe');
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute('sandbox')).not.toContain('allow-scripts');
    fixture.destroy();
    expect(document.querySelector('iframe')).toBeNull();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  });

  it('invalidates an in-flight export when a parent clears or replaces its document', async () => {
    const create = vi.spyOn(URL, 'createObjectURL');
    const { fixture, click } = await setup();
    click('Export');
    fixture.detectChanges();
    click('Download .html');
    fixture.componentRef.setInput('markdown', '');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(create).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).not.toContain('download requested');
    expect(fixture.nativeElement.textContent).not.toContain('Exporting...');
  });
});
