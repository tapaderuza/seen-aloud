import { loadVideo, seekTo } from '../media/video';

/**
 * Exact frames of a video. Decoding the file directly gives the frame of the
 * asked time; a <video> element can still be showing the previous one when the
 * browser says the seek ended, and a lecture would then lose a slide in silence.
 */
export interface FrameSource {
  duration: number;
  width: number;
  height: number;
  /** One canvas per time, in order. The canvas may be reused: copy it to keep it. */
  at(times: readonly number[], width: number): AsyncGenerator<HTMLCanvasElement, void, unknown>;
  close(): void;
}

export async function openFrames(file: Blob): Promise<FrameSource> {
  return (await decoded(file).catch(() => null)) ?? (await fromElement(file));
}

async function decoded(file: Blob): Promise<FrameSource | null> {
  if (typeof VideoDecoder === 'undefined') return null;
  const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import('mediabunny');
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) {
    input.dispose();
    return null;
  }
  const [width, height, duration, first] = [await track.getDisplayWidth(), await track.getDisplayHeight(), await input.computeDuration(), await track.getFirstTimestamp()];
  return {
    duration,
    width,
    height,
    async *at(times, w) {
      const h = Math.max(8, Math.round((w * height) / width));
      const sink = new CanvasSink(track, { width: w, height: h, fit: 'fill', poolSize: 1 });
      for await (const frame of sink.canvasesAtTimestamps(times.map((t) => Math.max(first, t)))) {
        if (!frame) throw new Error('A frame of the video could not be decoded.');
        yield frame.canvas as HTMLCanvasElement;
      }
    },
    close: () => input.dispose(),
  };
}

async function fromElement(file: Blob): Promise<FrameSource> {
  const url = URL.createObjectURL(file);
  const video = await loadVideo(url).catch((error: unknown) => {
    URL.revokeObjectURL(url);
    throw error;
  });
  return {
    duration: video.duration,
    width: video.videoWidth,
    height: video.videoHeight,
    async *at(times, w) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = Math.max(8, Math.round((w * video.videoHeight) / Math.max(1, video.videoWidth)));
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.imageSmoothingQuality = 'high';
      for (const t of times) {
        await presented(video, t);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        yield canvas;
      }
    },
    close: () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    },
  };
}

/** Waits until the frame of `time` is on the element, not only until the seek ended. */
async function presented(video: HTMLVideoElement, time: number): Promise<void> {
  if (!('requestVideoFrameCallback' in video) || document.visibilityState === 'hidden') return seekTo(video, time);
  let id = 0;
  const shown = new Promise<void>((resolve) => {
    id = video.requestVideoFrameCallback(() => resolve());
  });
  await seekTo(video, time);
  // Two identical frames in a row may present nothing, so this never waits long.
  await Promise.race([shown, new Promise((r) => setTimeout(r, 200))]);
  video.cancelVideoFrameCallback(id);
}
