import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { MarkdownViewer } from './markdown-viewer';

afterEach(() => {
  TestBed.resetTestingModule();
});

describe('MarkdownViewer', () => {
  it('shows sanitized Markdown immediately', () => {
    TestBed.configureTestingModule({ imports: [MarkdownViewer] });
    const fixture = TestBed.createComponent(MarkdownViewer);
    fixture.componentRef.setInput('markdown', '# Hello<script>evil()</script>');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('script')).toBeNull();
    fixture.destroy();
  });

  it('keeps content through updates and cleans up on destruction', async () => {
    TestBed.configureTestingModule({ imports: [MarkdownViewer] });
    const fixture = TestBed.createComponent(MarkdownViewer);
    fixture.componentRef.setInput('markdown', '# First');
    fixture.detectChanges();
    fixture.componentRef.setInput('markdown', '# Current');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Current');
    expect(() => fixture.destroy()).not.toThrow();
  });
});
