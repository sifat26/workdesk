export type CaptureTool = 'highlight' | 'arrow' | 'freehand' | 'redact' | 'text';

export interface CapturePoint {
  readonly x: number;
  readonly y: number;
}

export interface CaptureBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type CaptureAnnotation =
  | {
      readonly id: string;
      readonly tool: 'text';
      readonly kind: 'text';
      readonly point: CapturePoint;
      readonly text: string;
    }
  | { readonly id: string; readonly tool: 'highlight'; readonly bounds: CaptureBounds }
  | { readonly id: string; readonly tool: 'redact'; readonly bounds: CaptureBounds }
  | {
      readonly id: string;
      readonly tool: 'arrow';
      readonly from: CapturePoint;
      readonly to: CapturePoint;
    }
  | {
      readonly id: string;
      readonly tool: 'freehand';
      readonly points: readonly CapturePoint[];
    };

export interface PixelBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface ArrowHead {
  readonly left: CapturePoint;
  readonly right: CapturePoint;
}

function clampCoordinate(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), Math.max(0, Number.isFinite(max) ? max : 0));
}

export function clampPoint(point: CapturePoint, width: number, height: number): CapturePoint {
  return {
    x: clampCoordinate(point.x, width),
    y: clampCoordinate(point.y, height),
  };
}

export function createTextAnnotation(
  id: string,
  point: CapturePoint,
  text: string,
  width: number,
  height: number,
): Extract<CaptureAnnotation, { tool: 'text' }> | null {
  const label = text.trim().slice(0, 200);
  if (label.length === 0) return null;
  return { id, tool: 'text', kind: 'text', point: clampPoint(point, width, height), text: label };
}

export function recordingElapsedMs(
  accumulatedMs: number,
  startedAt: number | null,
  now: number,
): number {
  const accumulated = Number.isFinite(accumulatedMs) ? Math.max(0, accumulatedMs) : 0;
  return (
    accumulated +
    (startedAt !== null && Number.isFinite(startedAt) && Number.isFinite(now)
      ? Math.max(0, now - startedAt)
      : 0)
  );
}

export function clampBounds(bounds: CaptureBounds, width: number, height: number): CaptureBounds {
  const x = clampCoordinate(bounds.x, width);
  const y = clampCoordinate(bounds.y, height);
  const maxWidth = Math.max(0, width - x);
  const maxHeight = Math.max(0, height - y);
  return {
    x,
    y,
    width: clampCoordinate(bounds.width, maxWidth),
    height: clampCoordinate(bounds.height, maxHeight),
  };
}

export function normalizeRect(
  start: CapturePoint,
  end: CapturePoint,
  width: number,
  height: number,
): CaptureBounds {
  const first = clampPoint(start, width, height);
  const second = clampPoint(end, width, height);
  return {
    x: Math.min(first.x, second.x),
    y: Math.min(first.y, second.y),
    width: Math.abs(second.x - first.x),
    height: Math.abs(second.y - first.y),
  };
}

export function computeArrowHead(from: CapturePoint, to: CapturePoint, size = 12): ArrowHead {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0 || !Number.isFinite(length)) {
    return { left: to, right: to };
  }
  const headSize = Math.max(1, Number.isFinite(size) ? size : 12);
  const unitX = dx / length;
  const unitY = dy / length;
  const baseX = to.x - unitX * headSize;
  const baseY = to.y - unitY * headSize;
  const perpX = -unitY * headSize * 0.55;
  const perpY = unitX * headSize * 0.55;
  return {
    left: { x: baseX + perpX, y: baseY + perpY },
    right: { x: baseX - perpX, y: baseY - perpY },
  };
}

export function pixelateRegion(image: PixelBuffer, bounds: CaptureBounds, blockSize = 10): void {
  const width = Math.floor(image.width);
  const height = Math.floor(image.height);
  if (width <= 0 || height <= 0) return;
  const clamped = clampBounds(bounds, width, height);
  const regionX = Math.floor(clamped.x);
  const regionY = Math.floor(clamped.y);
  const regionWidth = Math.floor(clamped.width);
  const regionHeight = Math.floor(clamped.height);
  if (regionWidth <= 0 || regionHeight <= 0) return;
  const block = Math.max(1, Math.floor(Number.isFinite(blockSize) ? blockSize : 10));
  const data = image.data;

  for (let blockY = regionY; blockY < regionY + regionHeight; blockY += block) {
    for (let blockX = regionX; blockX < regionX + regionWidth; blockX += block) {
      const maxX = Math.min(regionX + regionWidth, blockX + block);
      const maxY = Math.min(regionY + regionHeight, blockY + block);
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;
      let count = 0;
      for (let y = blockY; y < maxY; y += 1) {
        for (let x = blockX; x < maxX; x += 1) {
          const index = (y * width + x) * 4;
          if (index + 3 >= data.length) continue;
          red += data[index] ?? 0;
          green += data[index + 1] ?? 0;
          blue += data[index + 2] ?? 0;
          alpha += data[index + 3] ?? 0;
          count += 1;
        }
      }
      if (count === 0) continue;
      const averageRed = Math.round(red / count);
      const averageGreen = Math.round(green / count);
      const averageBlue = Math.round(blue / count);
      const averageAlpha = Math.round(alpha / count);
      for (let y = blockY; y < maxY; y += 1) {
        for (let x = blockX; x < maxX; x += 1) {
          const index = (y * width + x) * 4;
          if (index + 3 >= data.length) continue;
          data[index] = averageRed;
          data[index + 1] = averageGreen;
          data[index + 2] = averageBlue;
          data[index + 3] = averageAlpha;
        }
      }
    }
  }
}

export function buildCaptureFilename(
  extension: 'png' | 'webm',
  date: Date = new Date(),
  prefix = 'workdesk-capture',
): string {
  const safePrefix =
    prefix
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, '-')
      .replace(/^-+|-+$/gu, '')
      .slice(0, 48) || 'workdesk-capture';
  const safeDate = Number.isNaN(date.getTime()) ? new Date(0) : date;
  const stamp = `${safeDate.toISOString().slice(0, 19).replace(/[-:]/gu, '').replace('T', '-')}Z`;
  const safeExtension = extension === 'webm' ? 'webm' : 'png';
  return `${safePrefix}-${stamp}.${safeExtension}`;
}
