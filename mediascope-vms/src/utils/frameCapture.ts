export interface CapturedImage {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  data: string; // raw base64 (no data: prefix)
  dataUrl: string;
}

const MAX_DIM = 960;

/** Captures a full or cropped snapshot from a rendered camera tile by camera ID */
export function captureCameraTileFrame(
  cameraId: number,
  cropPct?: { xPct: number; yPct: number; wPct: number; hPct: number }
): CapturedImage | null {
  const tile = document.querySelector<HTMLElement>(`[data-cam-tile-id="${cameraId}"]`);
  if (!tile) return null;

  const video = tile.querySelector<HTMLVideoElement>('video');
  const img = tile.querySelector<HTMLImageElement>('img');
  const source: HTMLVideoElement | HTMLImageElement | null =
    video && video.videoWidth > 0 ? video : img && img.complete && img.naturalWidth > 0 ? img : null;

  if (!source) return null;

  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!srcW || !srcH) return null;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (cropPct && cropPct.wPct > 2 && cropPct.hPct > 2) {
    sx = Math.max(0, ((cropPct.xPct - cropPct.wPct / 2) / 100) * srcW);
    sy = Math.max(0, ((cropPct.yPct - cropPct.hPct / 2) / 100) * srcH);
    sw = Math.max(16, Math.min(srcW - sx, (cropPct.wPct / 100) * srcW));
    sh = Math.max(16, Math.min(srcH - sy, (cropPct.hPct / 100) * srcH));
  }

  const scale = Math.min(1, MAX_DIM / Math.max(sw, sh));
  const outW = Math.max(16, Math.round(sw * scale));
  const outH = Math.max(16, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  try {
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outW, outH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const comma = dataUrl.indexOf(',');
    if (comma === -1) return null;
    return {
      mimeType: 'image/jpeg',
      data: dataUrl.slice(comma + 1),
      dataUrl,
    };
  } catch {
    return null;
  }
}

/** Loads an image URL safely into a base64 JPEG (works for same-origin and CORS-enabled assets) */
export async function imageUrlToCaptured(url: string): Promise<CapturedImage | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await blobToResizedJpeg(blob);
  } catch {
    return null;
  }
}

/** Converts an uploaded File / Blob into a resized base64 JPEG */
export function blobToResizedJpeg(blob: Blob): Promise<CapturedImage | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        const scale = Math.min(1, MAX_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(16, Math.round((img.naturalWidth || 640) * scale));
        const h = Math.max(16, Math.round((img.naturalHeight || 360) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        const comma = dataUrl.indexOf(',');
        resolve(
          comma === -1
            ? null
            : { mimeType: 'image/jpeg', data: dataUrl.slice(comma + 1), dataUrl }
        );
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(blob);
  });
}

/** Crops an existing CapturedImage dataUrl by normalized center box percentages */
export function cropDataUrl(
  dataUrl: string,
  cropPct: { xPct: number; yPct: number; wPct: number; hPct: number }
): Promise<CapturedImage | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(null);
    img.onload = () => {
      const sw = img.naturalWidth;
      const sh = img.naturalHeight;
      const sx = Math.max(0, ((cropPct.xPct - cropPct.wPct / 2) / 100) * sw);
      const sy = Math.max(0, ((cropPct.yPct - cropPct.hPct / 2) / 100) * sh);
      const cw = Math.max(16, Math.min(sw - sx, (cropPct.wPct / 100) * sw));
      const ch = Math.max(16, Math.min(sh - sy, (cropPct.hPct / 100) * sh));
      const scale = Math.min(1, 720 / Math.max(cw, ch));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(16, Math.round(cw * scale));
      canvas.height = Math.max(16, Math.round(ch * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
      const outUrl = canvas.toDataURL('image/jpeg', 0.88);
      const comma = outUrl.indexOf(',');
      resolve(
        comma === -1
          ? null
          : { mimeType: 'image/jpeg', data: outUrl.slice(comma + 1), dataUrl: outUrl }
      );
    };
    img.src = dataUrl;
  });
}
