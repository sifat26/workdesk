const FILENAME_REPLACEMENTS = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*']);

export function sanitizeFilename(title: string, fallback = 'note'): string {
  const cleaned = [...title.trim()]
    .map((character) =>
      FILENAME_REPLACEMENTS.has(character) || character.charCodeAt(0) < 32 ? '-' : character,
    )
    .join('')
    .replace(/\s+/gu, '-')
    .replace(/-+/gu, '-')
    .replace(/^[-.]+|[-.]+$/gu, '')
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
