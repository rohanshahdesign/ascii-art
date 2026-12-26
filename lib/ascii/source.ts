export type Source =
  | { kind: "image"; name: string; blob: Blob; w: number; h: number; image: ImageBitmap }
  | { kind: "video"; name: string; blob: Blob; w: number; h: number; seconds: number; video: HTMLVideoElement };

const BIGGEST = 2048;

export async function openFile(blob: Blob, name: string): Promise<Source> {
  if (blob.type.startsWith("video/") || /\.(mp4|mov|webm|m4v|mkv)$/i.test(name)) return openVideo(blob, name);
  if (blob.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif|heic)$/i.test(name)) return openImage(blob, name);
  throw new Error("That isn't an image or a video. Try a JPG, PNG, WebP, MP4, MOV or WebM.");
}

async function openImage(blob: Blob, name: string): Promise<Source> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(blob);
  } catch {
    throw new Error("This browser can't open that image. Save it as a JPG or PNG and try again.");
  }
  const k = BIGGEST / Math.max(image.width, image.height);
  if (k < 1) {
    const small = await createImageBitmap(image, {
      resizeWidth: Math.round(image.width * k),
      resizeHeight: Math.round(image.height * k),
      resizeQuality: "high",
    });
    image.close();
    image = small;
  }
  return { kind: "image", name, blob, w: image.width, h: image.height, image };
}

function openVideo(blob: Blob, name: string): Promise<Source> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = URL.createObjectURL(blob);
    video.onloadeddata = () => {
      if (!video.videoWidth) return fail();
      resolve({
        kind: "video", name, blob, video,
        w: video.videoWidth,
        h: video.videoHeight,
        seconds: Number.isFinite(video.duration) ? video.duration : 10,
      });
    };
    const fail = () => {
      URL.revokeObjectURL(video.src);
      reject(new Error("This browser can't play that video. An MP4 (H.264) works everywhere."));
    };
    video.onerror = fail;
  });
}

export function closeSource(s: Source) {
  if (s.kind === "image") s.image.close();
  else {
    const url = s.video.src;
    s.video.onerror = null;
    s.video.pause();
    s.video.removeAttribute("src");
    s.video.load();
    URL.revokeObjectURL(url);
  }
}
