import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  LucideArrowUpRight,
  LucideBrush,
  LucideCamera,
  LucideClipboardCopy,
  LucideDownload,
  LucideEraser,
  LucideInfo,
  LucideLoaderCircle,
  LucideMonitorUp,
  LucidePause,
  LucidePlay,
  LucideRectangleHorizontal,
  LucideRotateCcw,
  LucideShieldCheck,
  LucideSquare,
  LucideType,
  LucideUndo2,
  LucideVideo,
} from '@lucide/angular';
import {
  buildCaptureFilename,
  clampBounds,
  clampPoint,
  computeArrowHead,
  createTextAnnotation,
  normalizeRect,
  pixelateRegion,
  recordingElapsedMs,
  type CaptureAnnotation,
  type CapturePoint,
  type CaptureTool,
} from '../../core/capture-utils';
import { acquireRecordingStream, type RecordingSources } from '../../core/capture-audio';

const MAX_RECORDING_MIME_CANDIDATES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
] as const;

@Component({
  selector: 'app-capture-page',
  imports: [
    LucideArrowUpRight,
    LucideBrush,
    LucideCamera,
    LucideClipboardCopy,
    LucideDownload,
    LucideEraser,
    LucideInfo,
    LucideLoaderCircle,
    LucideMonitorUp,
    LucidePause,
    LucidePlay,
    LucideRectangleHorizontal,
    LucideRotateCcw,
    LucideShieldCheck,
    LucideSquare,
    LucideType,
    LucideUndo2,
    LucideVideo,
  ],
  templateUrl: './capture.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:paste)': 'onDocumentPaste($event)' },
})
export class CapturePage {
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('captureCanvas');
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('imageFileInput');

  private baseSource: CanvasImageSource | null = null;
  private annotations: CaptureAnnotation[] = [];
  private draftAnnotation: CaptureAnnotation | null = null;
  private dragStart: CapturePoint | null = null;
  private drawingPointerId: number | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private recordingSources: RecordingSources | null = null;
  private recordingAbort: AbortController | null = null;
  private destroyed = false;
  private screenshotStream: MediaStream | null = null;
  private recordedChunks: Blob[] = [];
  private recordingTimer: ReturnType<typeof setInterval> | null = null;
  private recordingStartedAt: number | null = null;
  private recordingAccumulatedMs = 0;

  protected readonly tools: readonly { readonly id: CaptureTool; readonly label: string }[] = [
    { id: 'highlight', label: 'Rect highlight' },
    { id: 'arrow', label: 'Arrow' },
    { id: 'freehand', label: 'Freehand' },
    { id: 'redact', label: 'Blur / Redact' },
    { id: 'text', label: 'Text' },
  ];

  protected readonly tool = signal<CaptureTool>('highlight');
  protected readonly annotationText = signal('');
  protected readonly hasImage = signal(false);
  protected readonly annotationCount = signal(0);
  protected readonly imageInfo = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly recording = signal(false);
  protected readonly recordingElapsed = signal(0);
  protected readonly recordingPaused = signal(false);
  protected readonly includeSystemAudio = signal(false);
  protected readonly includeMicAudio = signal(false);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.cleanupRecorder();
      for (const track of this.screenshotStream?.getTracks() ?? []) track.stop();
      this.screenshotStream = null;
      this.releaseBaseSource();
    });
  }

  protected setTool(tool: CaptureTool): void {
    this.tool.set(tool);
  }

  protected openFilePicker(): void {
    if (this.busy()) return;
    this.fileInput()?.nativeElement.click();
  }

  protected onFileSelected(event: Event): void {
    const target = event.target;
    const file = target instanceof HTMLInputElement ? target.files?.[0] : undefined;
    if (file !== undefined) void this.loadImageFile(file);
    if (target instanceof HTMLInputElement) target.value = '';
  }

  protected onDocumentPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (items === undefined || items === null) return;
    for (const item of Array.from(items)) {
      if (item.kind !== 'file' || !item.type.startsWith('image/')) continue;
      const file = item.getAsFile();
      if (file !== null) {
        event.preventDefault();
        void this.loadImageFile(file);
      }
      return;
    }
  }

  protected async captureScreen(): Promise<void> {
    if (this.destroyed || this.busy() || this.recording()) return;
    this.error.set(null);
    this.notice.set(null);
    if (typeof navigator === 'undefined' || navigator.mediaDevices?.getDisplayMedia === undefined) {
      this.error.set('Screen capture is not available in this browser context.');
      return;
    }
    this.busy.set(true);
    let stream: MediaStream | null = null;
    let video: HTMLVideoElement | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (this.destroyed) return;
      this.screenshotStream = stream;
      video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await waitForVideoMetadata(video);
      await video.play();
      if (this.destroyed) return;
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (width <= 0 || height <= 0) throw new Error('Empty video frame.');
      const frame = document.createElement('canvas');
      frame.width = width;
      frame.height = height;
      const context = frame.getContext('2d');
      if (context === null) throw new Error('Canvas context unavailable.');
      context.drawImage(video, 0, 0, width, height);
      video.pause();
      video.srcObject = null;
      this.setBaseSource(frame, width, height);
      this.notice.set('Screen captured locally. All capture tracks were stopped immediately.');
    } catch {
      this.error.set('Screen capture was cancelled or is unavailable.');
    } finally {
      if (video !== null) {
        video.pause();
        video.srcObject = null;
      }
      if (stream !== null) {
        for (const track of stream.getTracks()) track.stop();
      }
      this.screenshotStream = null;
      this.busy.set(false);
    }
  }

  protected async loadImageFile(file: File): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const source = await fileToCanvasSource(file);
      const dimensions = sourceDimensions(source);
      if (dimensions.width <= 0 || dimensions.height <= 0) {
        throw new Error('Image has no dimensions.');
      }
      this.setBaseSource(source, dimensions.width, dimensions.height);
      this.notice.set('Image loaded locally. Nothing was uploaded.');
    } catch {
      this.error.set('Unable to load that image. Use a supported image/* file.');
    } finally {
      this.busy.set(false);
    }
  }

  protected onPointerDown(event: PointerEvent): void {
    if (!this.hasImage() || this.busy() || event.button !== 0) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas === undefined) return;
    const point = this.canvasPoint(event);
    if (point === null) return;
    event.preventDefault();
    const tool = this.tool();
    if (tool === 'text') {
      const annotation = createTextAnnotation(
        globalThis.crypto.randomUUID(),
        point,
        this.annotationText(),
        canvas.width,
        canvas.height,
      );
      if (annotation !== null) {
        this.annotations = [...this.annotations, annotation];
        this.annotationCount.set(this.annotations.length);
        this.draw();
      }
      return;
    }
    this.dragStart = point;
    this.drawingPointerId = event.pointerId;
    const id = globalThis.crypto.randomUUID();
    if (tool === 'freehand') {
      this.draftAnnotation = { id, tool: 'freehand', points: [point] };
    } else if (tool === 'arrow') {
      this.draftAnnotation = { id, tool: 'arrow', from: point, to: point };
    } else {
      this.draftAnnotation = {
        id,
        tool,
        bounds: normalizeRect(point, point, canvas.width, canvas.height),
      };
    }
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort.
    }
    this.draw();
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.draftAnnotation === null || this.dragStart === null) return;
    if (this.drawingPointerId !== null && event.pointerId !== this.drawingPointerId) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas === undefined) return;
    const point = this.canvasPoint(event);
    if (point === null) return;
    const draft = this.draftAnnotation;
    if (draft.tool === 'freehand') {
      const last = draft.points[draft.points.length - 1];
      if (last !== undefined && Math.hypot(point.x - last.x, point.y - last.y) < 1) return;
      this.draftAnnotation = { ...draft, points: [...draft.points, point] };
    } else if (draft.tool === 'arrow') {
      this.draftAnnotation = { ...draft, to: point };
    } else if (draft.tool === 'highlight' || draft.tool === 'redact') {
      this.draftAnnotation = {
        ...draft,
        bounds: normalizeRect(this.dragStart, point, canvas.width, canvas.height),
      };
    }
    this.draw();
  }

  protected onPointerUp(event: PointerEvent): void {
    if (this.draftAnnotation === null) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas !== undefined) {
      try {
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Pointer release is best-effort.
      }
    }
    const draft = this.draftAnnotation;
    this.draftAnnotation = null;
    this.dragStart = null;
    this.drawingPointerId = null;
    if (isMeaningfulAnnotation(draft)) {
      this.annotations = [...this.annotations, draft];
      this.annotationCount.set(this.annotations.length);
    }
    this.draw();
  }

  protected onPointerCancel(): void {
    if (this.draftAnnotation === null) return;
    this.draftAnnotation = null;
    this.dragStart = null;
    this.drawingPointerId = null;
    this.draw();
  }

  protected undo(): void {
    if (this.annotations.length === 0) return;
    this.annotations = this.annotations.slice(0, -1);
    this.annotationCount.set(this.annotations.length);
    this.draftAnnotation = null;
    this.draw();
    this.notice.set('Last annotation undone.');
  }

  protected clearAnnotations(): void {
    if (this.annotations.length === 0) return;
    this.annotations = [];
    this.annotationCount.set(0);
    this.draftAnnotation = null;
    this.draw();
    this.notice.set('Annotations cleared.');
  }

  protected resetImage(): void {
    this.releaseBaseSource();
    this.annotations = [];
    this.draftAnnotation = null;
    this.dragStart = null;
    this.annotationCount.set(0);
    this.hasImage.set(false);
    this.imageInfo.set('');
    this.error.set(null);
    this.notice.set('Image reset.');
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas !== undefined) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  protected downloadPng(): void {
    if (!this.hasImage() || this.busy()) return;
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas === undefined) return;
    this.draftAnnotation = null;
    this.draw();
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    canvas.toBlob((blob) => {
      if (blob === null) {
        this.error.set('Unable to export PNG from this canvas.');
      } else {
        this.downloadBlob(blob, buildCaptureFilename('png'));
        this.notice.set('PNG downloaded locally.');
      }
      this.busy.set(false);
    }, 'image/png');
  }

  protected async copyImage(): Promise<void> {
    if (!this.hasImage() || this.busy()) return;
    this.error.set(null);
    this.notice.set(null);
    if (
      typeof navigator === 'undefined' ||
      navigator.clipboard?.write === undefined ||
      !isClipboardItemAvailable()
    ) {
      this.error.set(
        'Image clipboard copy is not available in this browser. Use Download PNG instead.',
      );
      return;
    }
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas === undefined) return;
    this.busy.set(true);
    try {
      this.draftAnnotation = null;
      this.draw();
      const blob = await canvasToPngBlob(canvas);
      if (blob === null) throw new Error('No PNG blob.');
      const item = createClipboardItem(blob);
      await navigator.clipboard.write([item]);
      this.notice.set('Redacted image copied to clipboard.');
    } catch {
      this.error.set('Copy image failed or was blocked. Use Download PNG instead.');
    } finally {
      this.busy.set(false);
    }
  }

  protected onAudioChange(event: Event, source: 'system' | 'mic'): void {
    const target = event.target;
    const checked = target instanceof HTMLInputElement ? target.checked : false;
    (source === 'system' ? this.includeSystemAudio : this.includeMicAudio).set(checked);
  }

  protected onAnnotationTextChange(event: Event): void {
    const target = event.target;
    this.annotationText.set(target instanceof HTMLInputElement ? target.value : '');
  }

  protected async startRecording(): Promise<void> {
    if (this.destroyed || this.recording() || this.busy() || this.mediaRecorder !== null) return;
    this.error.set(null);
    this.notice.set(null);
    if (
      typeof navigator === 'undefined' ||
      navigator.mediaDevices?.getDisplayMedia === undefined ||
      typeof MediaRecorder === 'undefined'
    ) {
      this.error.set('Screen recording is not available in this browser context.');
      return;
    }
    this.busy.set(true);
    const abort = new AbortController();
    this.recordingAbort = abort;
    try {
      const sources = await acquireRecordingStream(
        {
          includeSystemAudio: this.includeSystemAudio(),
          includeMicAudio: this.includeMicAudio(),
        },
        abort.signal,
      );
      if (this.destroyed || abort.signal.aborted) {
        sources.cleanup();
        return;
      }
      this.recordingSources = sources;
      const mimeType = pickRecordingMimeType();
      const recorder =
        mimeType !== null
          ? new MediaRecorder(sources.stream, { mimeType })
          : new MediaRecorder(sources.stream);
      this.mediaRecorder = recorder;
      this.recordedChunks = [];
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) this.recordedChunks.push(event.data);
      };
      recorder.onstop = () => {
        this.finalizeRecording();
      };
      recorder.onerror = () => {
        this.cleanupRecorder();
        this.error.set('Screen recording failed. All capture tracks were stopped.');
      };
      for (const track of sources.stream.getVideoTracks()) {
        track.onended = () => {
          if (this.recording()) this.stopRecording();
        };
      }
      recorder.start();
      this.recordingAccumulatedMs = 0;
      this.recordingStartedAt = performance.now();
      this.recordingElapsed.set(0);
      this.recordingPaused.set(false);
      this.recording.set(true);
      this.recordingTimer = globalThis.setInterval(() => {
        this.updateRecordingElapsed();
      }, 250);
      this.notice.set(['Screen recording started locally.', ...sources.notices].join(' '));
    } catch {
      this.cleanupRecorder();
      if (!this.destroyed) this.error.set('Screen recording was cancelled or is unavailable.');
    } finally {
      this.busy.set(false);
    }
  }

  protected pauseRecording(): void {
    const recorder = this.mediaRecorder;
    if (!this.recording() || recorder?.state !== 'recording') return;
    try {
      recorder.pause();
      this.recordingAccumulatedMs = this.updateRecordingElapsed();
      this.recordingStartedAt = null;
      this.recordingPaused.set(true);
    } catch {
      this.error.set('Unable to pause the recording.');
    }
  }

  protected resumeRecording(): void {
    const recorder = this.mediaRecorder;
    if (!this.recording() || recorder?.state !== 'paused') return;
    try {
      recorder.resume();
      this.recordingStartedAt = performance.now();
      this.recordingPaused.set(false);
    } catch {
      this.error.set('Unable to resume the recording.');
    }
  }

  private updateRecordingElapsed(): number {
    const elapsed = recordingElapsedMs(
      this.recordingAccumulatedMs,
      this.recordingStartedAt,
      performance.now(),
    );
    this.recordingElapsed.set(Math.floor(elapsed / 1000));
    return elapsed;
  }

  protected stopRecording(): void {
    if (!this.recording()) return;
    this.recordingAccumulatedMs = this.updateRecordingElapsed();
    this.recordingStartedAt = null;
    this.recording.set(false);
    this.recordingPaused.set(false);
    this.busy.set(true);
    this.clearRecordingTimer();
    const recorder = this.mediaRecorder;
    if (recorder !== null && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        this.finalizeRecording();
      }
    } else {
      this.finalizeRecording();
    }
    this.recordingAbort?.abort();
    this.recordingSources?.cleanup();
  }

  private finalizeRecording(): void {
    this.recordingAccumulatedMs = this.updateRecordingElapsed();
    this.recordingStartedAt = null;
    this.clearRecordingTimer();
    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;
    if (recorder !== null) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
    }
    this.recordingAbort?.abort();
    this.recordingAbort = null;
    this.recordingSources?.cleanup();
    this.recordingSources = null;
    this.recording.set(false);
    this.recordingPaused.set(false);
    this.busy.set(false);
    const chunks = this.recordedChunks;
    this.recordedChunks = [];
    const elapsed = this.recordingElapsed();
    this.recordingElapsed.set(0);
    this.recordingAccumulatedMs = 0;
    if (this.destroyed) return;
    if (chunks.length === 0) {
      this.error.set('Recording stopped before any video data was captured.');
      return;
    }
    const mimeType =
      recorder !== null && recorder.mimeType.length > 0 ? recorder.mimeType : 'video/webm';
    this.downloadBlob(new Blob(chunks, { type: mimeType }), buildCaptureFilename('webm'));
    this.notice.set(`Recording downloaded locally (${elapsed}s WebM).`);
  }

  private cleanupRecorder(): void {
    this.clearRecordingTimer();
    if (this.mediaRecorder !== null) {
      const recorder = this.mediaRecorder;
      this.mediaRecorder = null;
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // Recorder cleanup is best-effort.
      }
    }
    this.recordingAbort?.abort();
    this.recordingAbort = null;
    this.recordingSources?.cleanup();
    this.recordingSources = null;
    this.recordedChunks = [];
    this.recordingStartedAt = null;
    this.recordingAccumulatedMs = 0;
    this.recordingElapsed.set(0);
    this.recording.set(false);
    this.recordingPaused.set(false);
    this.busy.set(false);
  }

  private clearRecordingTimer(): void {
    if (this.recordingTimer !== null) {
      globalThis.clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }
  }

  private releaseBaseSource(): void {
    if (
      this.baseSource !== null &&
      typeof ImageBitmap !== 'undefined' &&
      this.baseSource instanceof ImageBitmap
    ) {
      this.baseSource.close();
    }
    this.baseSource = null;
    this.draftAnnotation = null;
    this.dragStart = null;
  }

  private setBaseSource(source: CanvasImageSource, width: number, height: number): void {
    this.releaseBaseSource();
    this.baseSource = source;
    this.annotations = [];
    this.annotationCount.set(0);
    this.draftAnnotation = null;
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas !== undefined) {
      canvas.width = Math.max(1, Math.floor(width));
      canvas.height = Math.max(1, Math.floor(height));
    }
    this.hasImage.set(true);
    this.imageInfo.set(`${Math.floor(width)} × ${Math.floor(height)} px`);
    this.draw();
  }

  private canvasPoint(event: PointerEvent): CapturePoint | null {
    const canvas = this.canvasRef()?.nativeElement;
    if (canvas === undefined || canvas.width === 0 || canvas.height === 0) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    return clampPoint({ x, y }, canvas.width, canvas.height);
  }

  private draw(): void {
    const canvas = this.canvasRef()?.nativeElement;
    const source = this.baseSource;
    if (canvas === undefined || source === null || canvas.width === 0 || canvas.height === 0) {
      return;
    }
    const context = canvas.getContext('2d');
    if (context === null) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const annotations =
      this.draftAnnotation === null
        ? this.annotations
        : [...this.annotations, this.draftAnnotation];
    for (const annotation of annotations) {
      this.drawAnnotation(context, annotation, canvas.width, canvas.height);
    }
  }

  private drawAnnotation(
    context: CanvasRenderingContext2D,
    annotation: CaptureAnnotation,
    width: number,
    height: number,
  ): void {
    if (annotation.tool === 'text') {
      const point = clampPoint(annotation.point, width, height);
      context.save();
      const fontSize = Math.min(20, height / 2);
      const padding = Math.min(8, width / 4, height / 4);
      context.font = `600 ${fontSize}px sans-serif`;
      context.textBaseline = 'middle';
      const labelWidth = Math.min(width, context.measureText(annotation.text).width + padding * 2);
      const labelHeight = Math.min(height, fontSize + padding * 2);
      const x = Math.min(point.x, width - labelWidth);
      const y = Math.min(point.y, height - labelHeight);
      context.fillStyle = '#111827';
      context.beginPath();
      context.roundRect(
        x,
        y,
        labelWidth,
        labelHeight,
        Math.min(8, labelHeight / 2, labelWidth / 2),
      );
      context.fill();
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1;
      context.stroke();
      context.fillStyle = '#ffffff';
      context.fillText(
        annotation.text,
        x + padding,
        y + labelHeight / 2,
        Math.max(1, labelWidth - padding * 2),
      );
      context.restore();
      return;
    }
    if (annotation.tool === 'highlight') {
      const bounds = clampBounds(annotation.bounds, width, height);
      context.save();
      context.fillStyle = 'rgba(250, 204, 21, 0.42)';
      context.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);
      context.strokeStyle = 'rgba(202, 138, 4, 0.95)';
      context.lineWidth = 2;
      context.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
      context.restore();
      return;
    }
    if (annotation.tool === 'redact') {
      const bounds = clampBounds(annotation.bounds, width, height);
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const imageData = context.getImageData(0, 0, width, height);
      pixelateRegion(imageData, bounds, 12);
      context.putImageData(imageData, 0, 0);
      return;
    }
    if (annotation.tool === 'arrow') {
      const from = clampPoint(annotation.from, width, height);
      const to = clampPoint(annotation.to, width, height);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length < 1) return;
      const head = computeArrowHead(from, to, Math.min(24, Math.max(10, length * 0.22)));
      context.save();
      context.strokeStyle = '#dc2626';
      context.fillStyle = '#dc2626';
      context.lineWidth = 3;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
      context.beginPath();
      context.moveTo(to.x, to.y);
      context.lineTo(head.left.x, head.left.y);
      context.lineTo(head.right.x, head.right.y);
      context.closePath();
      context.fill();
      context.restore();
      return;
    }
    const first = annotation.points[0];
    if (first === undefined || annotation.points.length < 2) return;
    context.save();
    context.strokeStyle = '#2563eb';
    context.lineWidth = 3;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(first.x, first.y);
    for (let index = 1; index < annotation.points.length; index += 1) {
      const point = annotation.points[index];
      if (point !== undefined) context.lineTo(point.x, point.y);
    }
    context.stroke();
    context.restore();
  }

  private downloadBlob(blob: Blob, filename: string): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    globalThis.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

function isMeaningfulAnnotation(annotation: CaptureAnnotation): boolean {
  if (annotation.tool === 'text') return annotation.text.trim().length > 0;
  if (annotation.tool === 'highlight' || annotation.tool === 'redact') {
    return annotation.bounds.width >= 2 && annotation.bounds.height >= 2;
  }
  if (annotation.tool === 'arrow') {
    return (
      Math.hypot(annotation.to.x - annotation.from.x, annotation.to.y - annotation.from.y) >= 2
    );
  }
  return annotation.points.length >= 2;
}

function sourceDimensions(source: CanvasImageSource): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) {
    return { width: source.width, height: source.height };
  }
  if (source instanceof HTMLCanvasElement) {
    return { width: source.width, height: source.height };
  }
  return { width: 0, height: 0 };
}

async function fileToCanvasSource(file: File): Promise<CanvasImageSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // Fall through to HTMLImageElement loading.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Image load failed.'));
      image.src = url;
    });
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function waitForVideoMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 1 && video.videoWidth > 0) return;
  await new Promise<void>((resolve, reject) => {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const cleanup = (): void => {
      if (timeout !== null) globalThis.clearTimeout(timeout);
      timeout = null;
      video.onloadedmetadata = null;
      video.onerror = null;
    };
    timeout = globalThis.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for video metadata.'));
    }, 5000);
    video.onloadedmetadata = () => {
      cleanup();
      resolve();
    };
    video.onerror = () => {
      cleanup();
      reject(new Error('Video error.'));
    };
  });
}

function pickRecordingMimeType(): string | null {
  if (typeof MediaRecorder.isTypeSupported !== 'function') return null;
  for (const candidate of MAX_RECORDING_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return null;
}

function isClipboardItemAvailable(): boolean {
  return typeof ClipboardItem !== 'undefined';
}

function createClipboardItem(blob: Blob): ClipboardItem {
  return new ClipboardItem({ 'image/png': blob });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}
