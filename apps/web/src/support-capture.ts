export type SupportScreenshot = { name: string; dataUrl: string };

const maxScreenshotBytes = 750_000;
export const screenshotFileTypes = "image/png,image/jpeg,image/webp,image/gif";

type CaptureDevices = MediaDevices & {
  setCaptureHandleConfig?: (config: { handle?: string; permittedOrigins: string[] }) => void;
};
type CapturedTrack = MediaStreamTrack & {
  getCaptureHandle?: () => { handle: string } | null;
};

export function canCaptureCurrentTab() {
  const devices = navigator.mediaDevices as CaptureDevices | undefined;
  return Boolean(devices?.getDisplayMedia && devices.setCaptureHandleConfig);
}

export async function prepareSupportScreenshot(file: File): Promise<SupportScreenshot> {
  if (!screenshotFileTypes.split(",").includes(file.type)) throw new Error("Elige una imagen PNG, JPEG, WebP o GIF.");
  if (file.size > maxScreenshotBytes) throw new Error("La captura supera el límite de 750 KB.");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No se pudo leer la captura."));
    reader.readAsDataURL(file);
  });
  return { name: file.name, dataUrl };
}

function waitForVideoFrame(video: HTMLVideoElement, stream: MediaStream) {
  return new Promise<void>((resolve, reject) => {
    const listeners = new AbortController();
    function finish(error?: Error) {
      clearTimeout(timeout);
      listeners.abort();
      if (error) reject(error);
      else resolve();
    }
    const fail = () => finish(new Error("No se pudo leer un fotograma de la pestaña."));
    const timeout = window.setTimeout(fail, 5000);
    video.addEventListener("loadeddata", () => finish(), { once: true, signal: listeners.signal });
    video.addEventListener("error", fail, { once: true, signal: listeners.signal });
    video.srcObject = stream;
    void video.play().catch(fail);
  });
}

async function takeScreenshot(video: HTMLVideoElement) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1600 / video.videoWidth, 1000 / video.videoHeight);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const context = canvas.getContext("2d");
  if (!context || !canvas.width || !canvas.height) throw new Error("No se pudo preparar la imagen de la pestaña.");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.9, 0.75, 0.55]) {
    const image = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (image && image.size <= maxScreenshotBytes) {
      return prepareSupportScreenshot(new File([image], "captura-rumbo6.jpg", { type: image.type }));
    }
  }
  throw new Error("La captura supera el límite de 750 KB.");
}

export async function captureCurrentTab(): Promise<SupportScreenshot> {
  const devices = navigator.mediaDevices as CaptureDevices | undefined;
  if (!devices?.getDisplayMedia || !devices.setCaptureHandleConfig) {
    throw new Error("Este navegador no admite la captura de la pestaña. Puedes adjuntar una imagen.");
  }
  const handle = crypto.randomUUID();
  devices.setCaptureHandleConfig({ handle, permittedOrigins: [window.location.origin] });
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  let stream: MediaStream | undefined;

  try {
    const options = {
      audio: false,
      video: { displaySurface: "browser" },
      preferCurrentTab: true,
      selfBrowserSurface: "include",
      monitorTypeSurfaces: "exclude",
      surfaceSwitching: "exclude",
    } as const;
    stream = await devices.getDisplayMedia(options);
    const [track] = stream.getVideoTracks() as CapturedTrack[];
    if (track?.getCaptureHandle?.()?.handle !== handle) {
      throw new Error("Selecciona la pestaña actual de Rumbo6 en el selector del navegador.");
    }
    await waitForVideoFrame(video, stream);
    return await takeScreenshot(video);
  } finally {
    stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    devices.setCaptureHandleConfig({ permittedOrigins: [] });
  }
}
