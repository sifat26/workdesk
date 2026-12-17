import { describe, expect, it, vi } from 'vitest';
import {
  acquireRecordingStream,
  composeRecordingStream,
  type RecordingCaptureDependencies,
} from './capture-audio';

function fakeTrack(kind: 'audio' | 'video'): MediaStreamTrack {
  return { kind, readyState: 'live', stop: vi.fn() } as unknown as MediaStreamTrack;
}

function fakeStream(tracks: MediaStreamTrack[]): MediaStream {
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((track) => track.kind === 'audio'),
    getVideoTracks: () => tracks.filter((track) => track.kind === 'video'),
  } as unknown as MediaStream;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => {
    throw new Error('Uninitialized deferred.');
  };
  const promise = new Promise<T>((fulfill) => {
    resolve = fulfill;
  });
  return { promise, resolve };
}

function fixture() {
  const video = fakeTrack('video');
  const system = fakeTrack('audio');
  const mic = fakeTrack('audio');
  const mixed = fakeTrack('audio');
  const display = fakeStream([video, system]);
  const microphone = fakeStream([mic]);
  const destination = { stream: fakeStream([mixed]) };
  const sources: { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  const context = {
    state: 'suspended',
    createMediaStreamDestination: vi.fn(() => destination),
    createMediaStreamSource: vi.fn((stream: MediaStream) => {
      const source = { stream, connect: vi.fn(), disconnect: vi.fn() };
      sources.push(source);
      return source;
    }),
    resume: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  };
  const dependencies: RecordingCaptureDependencies = {
    createStream: vi.fn(fakeStream),
    createAudioContext: vi.fn(() => context as unknown as AudioContext),
    getDisplayMedia: vi.fn(async () => display),
    getUserMedia: vi.fn(async () => microphone),
  };
  return {
    video,
    system,
    mic,
    mixed,
    display,
    microphone,
    destination,
    sources,
    context,
    dependencies,
  };
}

describe('capture audio composition', () => {
  it('mixes system and microphone through sources into one destination and cleans up once', async () => {
    const f = fixture();
    const composed = await composeRecordingStream(
      f.display,
      f.microphone,
      undefined,
      f.dependencies,
    );
    expect(composed.stream.getTracks()).toEqual([f.video, f.mixed]);
    expect(
      f.context.createMediaStreamSource.mock.calls.map(([stream]) => stream.getTracks()),
    ).toEqual([[f.system], [f.mic]]);
    for (const source of f.sources) expect(source.connect).toHaveBeenCalledWith(f.destination);
    expect(f.context.resume).toHaveBeenCalledOnce();
    composed.cleanup();
    composed.cleanup();
    for (const track of [f.video, f.system, f.mic, f.mixed])
      expect(track.stop).toHaveBeenCalledOnce();
    for (const source of f.sources) expect(source.disconnect).toHaveBeenCalledOnce();
    expect(f.context.close).toHaveBeenCalledOnce();
  });

  it.each(['system', 'mic', 'neither'] as const)(
    'uses %s audio directly without an AudioContext',
    async (mode) => {
      const f = fixture();
      const display = fakeStream([f.video, ...(mode === 'system' ? [f.system] : [])]);
      const microphone = mode === 'mic' ? f.microphone : null;
      const composed = await composeRecordingStream(display, microphone, undefined, f.dependencies);
      const audio = mode === 'system' ? [f.system] : mode === 'mic' ? [f.mic] : [];
      expect(composed.stream.getTracks()).toEqual([f.video, ...audio]);
      expect(f.dependencies.createAudioContext).not.toHaveBeenCalled();
      composed.cleanup();
      for (const track of [f.video, ...audio]) expect(track.stop).toHaveBeenCalledOnce();
    },
  );

  it('cleans all input and destination tracks and closes context on a mixing failure', async () => {
    const f = fixture();
    f.context.resume.mockRejectedValueOnce(new Error('Resume failed.'));
    await expect(
      composeRecordingStream(f.display, f.microphone, undefined, f.dependencies),
    ).rejects.toThrow('Resume failed.');
    for (const track of [f.video, f.system, f.mic, f.mixed])
      expect(track.stop).toHaveBeenCalledOnce();
    expect(f.context.close).toHaveBeenCalledOnce();
    for (const source of f.sources) expect(source.disconnect).toHaveBeenCalledOnce();
  });

  it('cleans inputs if AudioContext creation fails', async () => {
    const f = fixture();
    vi.mocked(f.dependencies.createAudioContext).mockImplementationOnce(() => {
      throw new Error('Unavailable.');
    });
    await expect(
      composeRecordingStream(f.display, f.microphone, undefined, f.dependencies),
    ).rejects.toThrow('Unavailable.');
    for (const track of [f.video, f.system, f.mic]) expect(track.stop).toHaveBeenCalledOnce();
  });

  it('cleans resources immediately on destroy while AudioContext resume is pending', async () => {
    const f = fixture();
    const resume = deferred<undefined>();
    f.context.resume.mockReturnValueOnce(resume.promise);
    const abort = new AbortController();
    const pending = composeRecordingStream(f.display, f.microphone, abort.signal, f.dependencies);
    abort.abort();
    for (const track of [f.video, f.system, f.mic, f.mixed])
      expect(track.stop).toHaveBeenCalledOnce();
    expect(f.context.close).toHaveBeenCalledOnce();
    resume.resolve(undefined);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('cleans a completed composition on a later abort', async () => {
    const f = fixture();
    const abort = new AbortController();
    const composed = await composeRecordingStream(
      f.display,
      f.microphone,
      abort.signal,
      f.dependencies,
    );
    abort.abort();
    composed.cleanup();
    for (const track of [f.video, f.system, f.mic, f.mixed])
      expect(track.stop).toHaveBeenCalledOnce();
    expect(f.context.close).toHaveBeenCalledOnce();
  });

  it('cleans all inputs and mixed output when output stream creation fails', async () => {
    const f = fixture();
    vi.mocked(f.dependencies.createStream).mockImplementation((tracks) => {
      if (tracks.includes(f.video)) throw new Error('Output failed.');
      return fakeStream(tracks);
    });
    await expect(
      composeRecordingStream(f.display, f.microphone, undefined, f.dependencies),
    ).rejects.toThrow('Output failed.');
    for (const track of [f.video, f.system, f.mic, f.mixed])
      expect(track.stop).toHaveBeenCalledOnce();
    expect(f.context.close).toHaveBeenCalledOnce();
  });
});

describe('capture audio acquisition', () => {
  it('requests display video/system audio and processed microphone independently', async () => {
    const f = fixture();
    const result = await acquireRecordingStream(
      { includeSystemAudio: true, includeMicAudio: true },
      new AbortController().signal,
      f.dependencies,
    );
    expect(f.dependencies.getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: true });
    expect(f.dependencies.getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: false,
    });
    expect(result.notices).toEqual([]);
    result.cleanup();
  });

  it('continues display recording with notices when system audio is missing and microphone is denied', async () => {
    const f = fixture();
    vi.mocked(f.dependencies.getDisplayMedia).mockResolvedValue(fakeStream([f.video]));
    vi.mocked(f.dependencies.getUserMedia).mockRejectedValue(
      new DOMException('Denied', 'NotAllowedError'),
    );
    const result = await acquireRecordingStream(
      { includeSystemAudio: true, includeMicAudio: true },
      new AbortController().signal,
      f.dependencies,
    );
    expect(result.stream.getTracks()).toEqual([f.video]);
    expect(result.notices.join(' ')).toContain('System audio');
    expect(result.notices.join(' ')).toContain('Microphone access');
    expect(f.video.stop).not.toHaveBeenCalled();
    result.cleanup();
    expect(f.video.stop).toHaveBeenCalledOnce();
  });

  it('does not request microphone when disabled', async () => {
    const f = fixture();
    const result = await acquireRecordingStream(
      { includeSystemAudio: false, includeMicAudio: false },
      new AbortController().signal,
      f.dependencies,
    );
    expect(f.dependencies.getDisplayMedia).toHaveBeenCalledWith({ video: true, audio: false });
    expect(f.dependencies.getUserMedia).not.toHaveBeenCalled();
    result.cleanup();
  });

  it('does not request microphone if display acquisition fails', async () => {
    const f = fixture();
    vi.mocked(f.dependencies.getDisplayMedia).mockRejectedValue(new Error('Display denied.'));
    await expect(
      acquireRecordingStream(
        { includeSystemAudio: true, includeMicAudio: true },
        new AbortController().signal,
        f.dependencies,
      ),
    ).rejects.toThrow('Display denied.');
    expect(f.dependencies.getUserMedia).not.toHaveBeenCalled();
  });

  it('stops a display stream that arrives after destruction, without requesting microphone', async () => {
    const f = fixture();
    const display = deferred<MediaStream>();
    vi.mocked(f.dependencies.getDisplayMedia).mockReturnValueOnce(display.promise);
    const abort = new AbortController();
    const pending = acquireRecordingStream(
      { includeSystemAudio: true, includeMicAudio: true },
      abort.signal,
      f.dependencies,
    );
    abort.abort();
    display.resolve(f.display);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    for (const track of [f.video, f.system]) expect(track.stop).toHaveBeenCalledOnce();
    expect(f.dependencies.getUserMedia).not.toHaveBeenCalled();
  });

  it('stops display immediately on destroy and releases microphone arriving later', async () => {
    const f = fixture();
    const microphone = deferred<MediaStream>();
    vi.mocked(f.dependencies.getUserMedia).mockReturnValueOnce(microphone.promise);
    const abort = new AbortController();
    const pending = acquireRecordingStream(
      { includeSystemAudio: true, includeMicAudio: true },
      abort.signal,
      f.dependencies,
    );
    await Promise.resolve();
    expect(f.dependencies.getUserMedia).toHaveBeenCalledOnce();
    abort.abort();
    expect(f.video.stop).toHaveBeenCalled();
    expect(f.system.stop).toHaveBeenCalled();
    microphone.resolve(f.microphone);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(f.system.stop).toHaveBeenCalledOnce();
    expect(f.mic.stop).toHaveBeenCalledOnce();
    expect(f.dependencies.createAudioContext).not.toHaveBeenCalled();
  });

  it('rejects an already aborted acquisition without prompting', async () => {
    const f = fixture();
    const abort = new AbortController();
    abort.abort();
    await expect(
      acquireRecordingStream(
        { includeSystemAudio: true, includeMicAudio: true },
        abort.signal,
        f.dependencies,
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(f.dependencies.getDisplayMedia).not.toHaveBeenCalled();
  });
});
