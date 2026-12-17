import { describe, expect, it } from 'vitest';
import {
  buildCaptureFilename,
  clampBounds,
  clampPoint,
  computeArrowHead,
  createTextAnnotation,
  normalizeRect,
  pixelateRegion,
  recordingElapsedMs,
  type PixelBuffer,
} from './capture-utils';

function createBuffer(width: number, height: number): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      data[index] = x * 10 + y;
      data[index + 1] = 200 - x * 5;
      data[index + 2] = y * 20;
      data[index + 3] = 255;
    }
  }
  return { width, height, data };
}

function pixelAt(buffer: PixelBuffer, x: number, y: number): number[] {
  const index = (y * buffer.width + x) * 4;
  return [
    buffer.data[index] ?? 0,
    buffer.data[index + 1] ?? 0,
    buffer.data[index + 2] ?? 0,
    buffer.data[index + 3] ?? 0,
  ];
}

describe('capture-utils', () => {
  it('creates clamped, serializable text annotations with both discriminators', () => {
    const annotation = createTextAnnotation('text-1', { x: 500, y: -10 }, '  <label>  ', 100, 80);
    expect(annotation).toEqual({
      id: 'text-1',
      tool: 'text',
      kind: 'text',
      point: { x: 100, y: 0 },
      text: '<label>',
    });
    expect(JSON.parse(JSON.stringify(annotation))).toEqual(annotation);
    expect(createTextAnnotation('blank', { x: 0, y: 0 }, ' \n\t ', 100, 80)).toBeNull();
    expect(
      createTextAnnotation('long', { x: Number.NaN, y: 99 }, 'x'.repeat(300), 20, 10),
    ).toMatchObject({ point: { x: 0, y: 10 }, text: 'x'.repeat(200) });
  });

  it('accumulates active recording time without counting pauses across repeated resumes', () => {
    const firstPause = recordingElapsedMs(0, 100, 1600);
    expect(firstPause).toBe(1500);
    expect(recordingElapsedMs(firstPause, null, 9000)).toBe(1500);
    const secondPause = recordingElapsedMs(firstPause, 9000, 9700);
    expect(secondPause).toBe(2200);
    expect(recordingElapsedMs(secondPause, 15000, 15800)).toBe(3000);
    expect(recordingElapsedMs(3000, null, 99999)).toBe(3000);
    expect(recordingElapsedMs(-1, 1000, 500)).toBe(0);
    expect(recordingElapsedMs(Number.NaN, Number.NaN, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('clamps points and rectangle bounds to the canvas dimensions', () => {
    expect(clampPoint({ x: -20, y: 150 }, 100, 80)).toEqual({ x: 0, y: 80 });
    expect(clampPoint({ x: Number.NaN, y: 25 }, 100, 80)).toEqual({ x: 0, y: 25 });
    expect(clampPoint({ x: 30, y: 40 }, 100, 80)).toEqual({ x: 30, y: 40 });

    expect(clampBounds({ x: -5, y: 70, width: 50, height: 50 }, 100, 80)).toEqual({
      x: 0,
      y: 70,
      width: 50,
      height: 10,
    });
    expect(clampBounds({ x: 90, y: 10, width: 50, height: 20 }, 100, 80)).toEqual({
      x: 90,
      y: 10,
      width: 10,
      height: 20,
    });
    expect(clampBounds({ x: 10, y: 10, width: -5, height: -2 }, 100, 80)).toEqual({
      x: 10,
      y: 10,
      width: 0,
      height: 0,
    });

    expect(normalizeRect({ x: 90, y: 90 }, { x: 10, y: 10 }, 100, 80)).toEqual({
      x: 10,
      y: 10,
      width: 80,
      height: 70,
    });
    expect(normalizeRect({ x: 30, y: 20 }, { x: 50, y: 60 }, 100, 80)).toEqual({
      x: 30,
      y: 20,
      width: 20,
      height: 40,
    });
  });

  it('computes symmetric arrow heads and handles zero-length arrows', () => {
    const head = computeArrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
    expect(head.left.x).toBeCloseTo(90);
    expect(head.left.y).toBeCloseTo(5.5);
    expect(head.right.x).toBeCloseTo(90);
    expect(head.right.y).toBeCloseTo(-5.5);

    const zero = computeArrowHead({ x: 5, y: 5 }, { x: 5, y: 5 }, 10);
    expect(zero.left).toEqual({ x: 5, y: 5 });
    expect(zero.right).toEqual({ x: 5, y: 5 });
  });

  it('pixelates a redacted region in-place and leaves pixels outside untouched', () => {
    const buffer = createBuffer(8, 8);
    const outsideBefore = pixelAt(buffer, 0, 0);
    const insideBefore = [
      pixelAt(buffer, 2, 2),
      pixelAt(buffer, 3, 2),
      pixelAt(buffer, 2, 3),
      pixelAt(buffer, 3, 3),
    ];
    const expectedAverage = [0, 1, 2, 3].map((channel) =>
      Math.round(
        insideBefore.reduce((sum, pixel) => sum + (pixel[channel] ?? 0), 0) / insideBefore.length,
      ),
    );

    pixelateRegion(buffer, { x: 2, y: 2, width: 4, height: 4 }, 2);

    for (const [x, y] of [
      [2, 2],
      [3, 2],
      [2, 3],
      [3, 3],
    ] as const) {
      expect(pixelAt(buffer, x, y)).toEqual(expectedAverage);
    }
    expect(pixelAt(buffer, 0, 0)).toEqual(outsideBefore);
    expect(pixelAt(buffer, 7, 7)).toEqual([70 + 7, 200 - 35, 140, 255]);
    // The first block of the redacted area is now uniform mosaic.
    expect(pixelAt(buffer, 4, 4)).toEqual(pixelAt(buffer, 5, 5));
  });

  it('clamps partially out-of-bounds redaction regions and handles tiny block sizes', () => {
    const buffer = createBuffer(6, 6);
    const before = pixelAt(buffer, 0, 5);
    pixelateRegion(buffer, { x: -4, y: 4, width: 4, height: 4 }, 4);

    expect(pixelAt(buffer, 0, 4)).toEqual(pixelAt(buffer, 0, 5));
    expect(pixelAt(buffer, 0, 5)).not.toEqual(before);

    const untouched = createBuffer(3, 3);
    const snapshot = Array.from(untouched.data);
    pixelateRegion(untouched, { x: 0, y: 0, width: 3, height: 3 }, 0);
    expect(Array.from(untouched.data)).toEqual(snapshot);
    expect(pixelAt(untouched, 1, 1)).toEqual(pixelAt(untouched, 1, 1));
  });

  it('builds safe capture filenames with deterministic timestamps and extensions', () => {
    const date = new Date('2026-12-17T15:30:45.000Z');
    expect(buildCaptureFilename('png', date)).toBe('workdesk-capture-20261217-153045Z.png');
    expect(buildCaptureFilename('webm', date)).toBe('workdesk-capture-20261217-153045Z.webm');
    expect(buildCaptureFilename('png', date, '  My Capture / ../evil?  ')).toBe(
      'my-capture-evil-20261217-153045Z.png',
    );
    expect(buildCaptureFilename('png', date, '***')).toBe('workdesk-capture-20261217-153045Z.png');
    const filename = buildCaptureFilename('png', new Date(Number.NaN), '../unsafe\\name');
    expect(filename).toBe('unsafe-name-19700101-000000Z.png');
    expect(filename).not.toContain('..');
    expect(filename).not.toContain('/');
    expect(filename).not.toContain('\\');
  });
});
