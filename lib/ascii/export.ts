import { Composer, FPS } from "./composer";
import type { Settings } from "./settings";
import type { Source } from "./source";

export type Made = { blob: Blob; name: string; codec: string; note?: string };

/** Renders frame by frame, not in real time, so nothing is ever dropped. */
export async function makeVideo(
  source: Source, settings: Settings, seconds: number,
  progress: (k: number) => void, signal: AbortSignal,
): Promise<Made> {
  const mb = await import("mediabunny");
  const canvas = document.createElement("canvas");
  const composer = new Composer(canvas, source);
  const { width, height } = composer.shape(settings);
  canvas.width = width;
  canvas.height = height;
  let output: InstanceType<typeof mb.Output> | null = null;
  let input: InstanceType<typeof mb.Input> | null = null;
  try {
    const codec = await mb.getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width, height });
    if (!codec) throw new Error("This browser can't make videos. Use a recent Chrome, Edge or Safari.");

    const target = new mb.BufferTarget();
    output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target });
    const track = new mb.CanvasSource(canvas, { codec, bitrate: 14_000_000, keyFrameInterval: 2 });
    output.addVideoTrack(track, { frameRate: FPS });

    const count = Math.round(seconds * FPS);
    const times = Array.from({ length: count }, (_, i) => i / FPS);
    let note: string | undefined;
    let frames: AsyncGenerator<{ canvas: HTMLCanvasElement | OffscreenCanvas } | null, void, unknown> | null = null;
    let copySound: (() => Promise<void>) | null = null;

    if (source.kind === "video") {
      input = new mb.Input({ source: new mb.BlobSource(source.blob), formats: mb.ALL_FORMATS });
      const video = await input.getPrimaryVideoTrack();
      if (video && (await video.canDecode())) {
        const start = await video.getFirstTimestamp();
        frames = new mb.CanvasSink(video, { poolSize: 2 }).canvasesAtTimestamps(times.map((t) => t + start));
      }
      const sound = await input.getPrimaryAudioTrack();
      if (sound) {
        const kind = sound.codec;
        if (kind && output.format.getSupportedAudioCodecs().includes(kind)) {
          // copied as it is, never re-encoded
          const lane = new mb.EncodedAudioPacketSource(kind);
          output.addAudioTrack(lane);
          const track = sound;
          if (kind !== "aac") note = `The sound is ${kind.toUpperCase()}, copied from your file. Instagram prefers AAC, so add a track there if it stays silent.`;
          copySound = async () => {
            const config = (await track.getDecoderConfig()) ?? undefined;
            const from = await track.getFirstTimestamp();
            for await (const packet of new mb.EncodedPacketSink(track).packets()) {
              if (signal.aborted) break;
              const at = Math.max(0, packet.timestamp - Math.min(from, 0));
              if (at >= seconds) break;
              await lane.add(packet.clone({ timestamp: at }), { decoderConfig: config });
            }
            lane.close();
          };
        } else note = "The sound couldn't be carried over from this file.";
      }
    } else {
      composer.setPicture(source.image, source.w, source.h);
    }

    await output.start();
    const sound = copySound?.();
    sound?.catch(() => {});

    for (let i = 0; i < count; i++) {
      if (signal.aborted) throw new DOMException("Stopped", "AbortError");
      if (frames) {
        const next = await frames.next();
        if (next.value) composer.setPicture(next.value.canvas, source.w, source.h);
      } else if (source.kind === "video") {
        await seek(source.video, times[i]);
        composer.setPicture(source.video, source.w, source.h);
      }
      composer.draw(settings, times[i], seconds);
      await track.add(times[i], 1 / FPS);
      progress((i + 1) / count);
      if (i % 4 === 0) await new Promise((r) => setTimeout(r));
    }
    await frames?.return();
    track.close();
    await sound;
    await output.finalize();
    if (codec !== "avc") {
      note = `This browser made a ${codec.toUpperCase()} video, which Instagram may refuse. Chrome, Edge or Safari on a Mac or PC makes H.264.`;
    }
    return { blob: new Blob([target.buffer!], { type: "video/mp4" }), name: fileName(source, "mp4"), codec, note };
  } catch (e) {
    if (output && output.state !== "finalized") await output.cancel().catch(() => {});
    throw e;
  } finally {
    input?.dispose();
    composer.engine.dispose();
  }
}

export function fileName(source: Source, ext: string) {
  const base = source.name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-").slice(0, 40) || "picture";
  return `${base}-ascii.${ext}`;
}

export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

function seek(v: HTMLVideoElement, t: number) {
  return new Promise<void>((done) => {
    const timer = setTimeout(done, 1500);
    v.addEventListener("seeked", () => { clearTimeout(timer); done(); }, { once: true });
    v.currentTime = t;
  });
}
