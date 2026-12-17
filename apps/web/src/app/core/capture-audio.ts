export interface RecordingSources {
  readonly stream: MediaStream;
  readonly notices: readonly string[];
  readonly cleanup: () => void;
}

export interface RecordingAudioDependencies {
  readonly createStream: (tracks: MediaStreamTrack[]) => MediaStream;
  readonly createAudioContext: () => AudioContext;
}

export interface RecordingCaptureDependencies extends RecordingAudioDependencies {
  readonly getDisplayMedia: (options: DisplayMediaStreamOptions) => Promise<MediaStream>;
  readonly getUserMedia: (options: MediaStreamConstraints) => Promise<MediaStream>;
}

const browserAudio: RecordingAudioDependencies = {
  createStream: (tracks) => new MediaStream(tracks),
  createAudioContext: () => new AudioContext(),
};

function assertActive(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Recording cancelled.', 'AbortError');
}

/** Owns every input/output track, including tracks omitted from the recording. */
export async function composeRecordingStream(
  display: MediaStream,
  microphone: MediaStream | null,
  signal?: AbortSignal,
  dependencies: RecordingAudioDependencies = browserAudio,
): Promise<RecordingSources> {
  const tracks = new Set([...display.getTracks(), ...(microphone?.getTracks() ?? [])]);
  const sources: MediaStreamAudioSourceNode[] = [];
  let context: AudioContext | null = null;
  let cleaned = false;
  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    signal?.removeEventListener('abort', cleanup);
    for (const track of tracks) track.stop();
    for (const source of sources) source.disconnect();
    if (context !== null && context.state !== 'closed') void context.close().catch(() => undefined);
  };
  signal?.addEventListener('abort', cleanup, { once: true });
  try {
    assertActive(signal);
    const displayAudio = display.getAudioTracks();
    const micAudio = microphone?.getAudioTracks() ?? [];
    let audio = displayAudio.length > 0 ? displayAudio : micAudio;
    if (displayAudio.length > 0 && micAudio.length > 0) {
      context = dependencies.createAudioContext();
      const destination = context.createMediaStreamDestination();
      for (const track of destination.stream.getTracks()) tracks.add(track);
      for (const input of [displayAudio, micAudio]) {
        const source = context.createMediaStreamSource(dependencies.createStream(input));
        sources.push(source);
        source.connect(destination);
      }
      if (context.state === 'suspended') await context.resume();
      assertActive(signal);
      audio = destination.stream.getAudioTracks();
    }
    const stream = dependencies.createStream([...display.getVideoTracks(), ...audio]);
    for (const track of stream.getTracks()) tracks.add(track);
    return { stream, notices: [], cleanup };
  } catch (error) {
    cleanup();
    throw error;
  }
}

export async function acquireRecordingStream(
  options: { readonly includeSystemAudio: boolean; readonly includeMicAudio: boolean },
  signal: AbortSignal,
  dependencies: RecordingCaptureDependencies = {
    ...browserAudio,
    getDisplayMedia: (constraints) => navigator.mediaDevices.getDisplayMedia(constraints),
    getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
  },
): Promise<RecordingSources> {
  let display: MediaStream | null = null;
  let microphone: MediaStream | null = null;
  const notices: string[] = [];
  const stoppedTracks = new Set<MediaStreamTrack>();
  const cleanupPending = (): void => {
    for (const stream of [display, microphone]) {
      for (const track of stream?.getTracks() ?? []) {
        if (stoppedTracks.has(track)) continue;
        stoppedTracks.add(track);
        track.stop();
      }
    }
  };
  signal.addEventListener('abort', cleanupPending, { once: true });
  try {
    assertActive(signal);
    display = await dependencies.getDisplayMedia({
      video: true,
      audio: options.includeSystemAudio,
    });
    assertActive(signal);
    if (options.includeSystemAudio && display.getAudioTracks().length === 0) {
      notices.push('System audio was not shared or is unavailable for this source.');
    }
    if (options.includeMicAudio) {
      try {
        microphone = await dependencies.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: false,
        });
        assertActive(signal);
        if (microphone.getAudioTracks().length === 0)
          notices.push('Microphone audio is unavailable.');
      } catch {
        assertActive(signal);
        // Microphone permission is optional: retain successful display capture.
        notices.push('Microphone access was denied or is unavailable. Recording continues.');
      }
    }
    assertActive(signal);
    if (display.getVideoTracks().every((track) => track.readyState === 'ended')) {
      throw new Error('Display capture ended before recording started.');
    }
    signal.removeEventListener('abort', cleanupPending);
    // Composition takes ownership synchronously, before its first await.
    const composing = composeRecordingStream(display, microphone, signal, dependencies);
    display = null;
    microphone = null;
    const composed = await composing;
    return { ...composed, notices };
  } catch (error) {
    cleanupPending();
    throw error;
  } finally {
    signal.removeEventListener('abort', cleanupPending);
  }
}
