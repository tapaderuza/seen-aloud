import { mix, type Timeline } from './timeline';

export interface VideoExport {
  blob: Blob;
  extension: 'mp4' | 'webm';
}

/**
 * Writes a video with the descriptions mixed in, held pictures included, using
 * the browser's own encoders. Nothing is uploaded. Lectures need few frames:
 * 15 a second keeps the pointer readable and the export quick.
 */
export async function renderVideo(
  file: Blob,
  timeline: Timeline,
  voices: readonly Float32Array[],
  voiceRate: number,
  original: AudioBuffer | null,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<VideoExport> {
  const m = await import('mediabunny');
  const input = new m.Input({ formats: m.ALL_FORMATS, source: new m.BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) throw new Error('cannot-decode');
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const [w, h] = [await track.getDisplayWidth(), await track.getDisplayHeight()];
  const scale = Math.min(1, 1280 / w);
  const size = { width: even(w * scale), height: even(h * scale) };
  const fps = 15;

  // MP4 with AAC opens everywhere. Browsers that cannot encode AAC get WebM with Opus.
  const mp4 = (await m.canEncodeVideo('avc', size)) && (await m.canEncodeAudio('aac'));
  const video = mp4 ? 'avc' : await m.getFirstEncodableVideoCodec(['vp9', 'vp8'], size);
  const audio = mp4 ? 'aac' : 'opus';
  if (!video || !(await m.canEncodeAudio(audio))) throw new Error('cannot-encode');

  const output = new m.Output({ format: mp4 ? new m.Mp4OutputFormat({ fastStart: 'in-memory' }) : new m.WebMOutputFormat(), target: new m.BufferTarget() });
  const canvas = document.createElement('canvas');
  Object.assign(canvas, size);
  const ctx = canvas.getContext('2d')!;
  const pictures = new m.CanvasSource(canvas, { codec: video, bitrate: m.QUALITY_MEDIUM });
  const sound = new m.AudioBufferSource({ codec: audio, bitrate: m.QUALITY_MEDIUM });
  output.addVideoTrack(pictures, { frameRate: fps });
  output.addAudioTrack(sound);
  try {
    await output.start();
    const rate = 48000;
    const source = original ? await toRate(original, rate) : undefined;
    const channels = mix(timeline, voices, voiceRate, rate, source);
    const buffer = new AudioBuffer({ length: Math.max(1, channels[0].length), numberOfChannels: channels.length, sampleRate: rate });
    channels.forEach((c, i) => buffer.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    await sound.add(buffer);
    sound.close();

    const first = await track.getFirstTimestamp();
    const total = Math.max(1, Math.floor(timeline.duration * fps));
    const sourceTimes = Array.from({ length: total }, (_, i) => Math.max(first, sourceTime(timeline, i / fps)));
    const sink = new m.CanvasSink(track, { ...size, fit: 'fill', poolSize: 1 });
    let i = 0;
    for await (const frame of sink.canvasesAtTimestamps(sourceTimes)) {
      signal?.throwIfAborted();
      if (frame) ctx.drawImage(frame.canvas, 0, 0);
      await pictures.add(i / fps, 1 / fps);
      if (++i % 15 === 0) onProgress(i / total);
    }
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  } finally {
    input.dispose();
  }
  const type = mp4 ? 'video/mp4' : 'video/webm';
  return { blob: new Blob([output.target.buffer!], { type }), extension: mp4 ? 'mp4' : 'webm' };
}

/** Which moment of the source shows at a moment of the finished video. */
export function sourceTime(timeline: Timeline, t: number): number {
  const s = [...timeline.segments].reverse().find((x) => x.at <= t + 1e-6) ?? timeline.segments[0];
  return s.type === 'hold' ? s.time : Math.min(s.to, s.from + t - s.at);
}

async function toRate(buffer: AudioBuffer, rate: number): Promise<Float32Array[]> {
  const channels = Math.min(2, buffer.numberOfChannels);
  const offline = new OfflineAudioContext(channels, Math.max(1, Math.ceil(buffer.duration * rate)), rate);
  const node = offline.createBufferSource();
  node.buffer = buffer;
  node.connect(offline.destination);
  node.start();
  const done = await offline.startRendering();
  return Array.from({ length: channels }, (_, c) => done.getChannelData(c));
}

/** The original sound, or null when the video has none the browser can read. */
export async function soundOf(file: Blob): Promise<AudioBuffer | null> {
  try {
    return await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(await file.arrayBuffer());
  } catch {
    return null;
  }
}
