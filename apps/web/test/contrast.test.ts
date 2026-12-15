import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const [red, green, blue] = channels;
  assert.ok(red !== undefined && green !== undefined && blue !== undefined);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test('authored text and focus palette meet minimum contrast ratios', async () => {
  const css = await readFile('src/app/globals.css', 'utf8');
  const tokens = new Map(
    [...css.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map((match) => {
      assert.ok(match[1] && match[2]);
      return [match[1], match[2]] as const;
    }),
  );
  const pairs = [
    ['foreground', 'background', 4.5],
    ['foreground', 'surface', 4.5],
    ['muted', 'background', 4.5],
    ['muted', 'surface', 4.5],
    ['muted', 'accent-soft', 4.5],
    ['surface', 'accent', 4.5],
    ['surface', 'accent-hover', 4.5],
    ['sidebar-text', 'sidebar', 4.5],
    ['sidebar-text', 'sidebar-active', 4.5],
    ['sidebar-muted', 'sidebar', 4.5],
    ['sidebar-muted', 'sidebar-active', 4.5],
    ['focus', 'background', 3],
    ['focus', 'surface', 3],
    ['focus', 'accent-soft', 3],
    ['focus-on-dark', 'sidebar', 3],
    ['focus-on-dark', 'sidebar-active', 3],
  ] as const;
  for (const [foreground, background, minimum] of pairs) {
    const front = tokens.get(foreground);
    const back = tokens.get(background);
    assert.ok(front && back, `Missing palette pair: ${foreground}/${background}`);
    const first = luminance(front);
    const second = luminance(back);
    const ratio = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    assert.ok(ratio >= minimum, `${foreground}/${background}: ${ratio.toFixed(2)} < ${minimum}`);
  }
});
