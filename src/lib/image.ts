export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ACCEPT_ATTR = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
const MAX_EDGE = 2048; // keeps GPU memory sane on iPhones

export class UploadError extends Error {}

export interface LoadedImage {
  blob: Blob; // processed (downscaled) image used by the app
  url: string;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  name: string;
  originalSize: number;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function validateImageFile(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const typeOk = ACCEPTED_TYPES.includes(file.type) || ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
  if (!typeOk) {
    if (/heic|heif/i.test(file.type) || /heic|heif/.test(ext))
      throw new UploadError('HEIC photos aren’t supported yet. On iPhone, pick the photo from the library picker (it converts to JPG automatically) or export it as JPG.');
    throw new UploadError('Unsupported file. Please upload a JPG, PNG or WEBP image.');
  }
  if (file.size > MAX_UPLOAD_BYTES)
    throw new UploadError(`That image is ${formatBytes(file.size)}. The maximum is ${formatBytes(MAX_UPLOAD_BYTES)}.`);
}

function decode(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new UploadError('This image could not be read. The file may be damaged.'));
    };
    img.src = url;
  });
}

/** Decode (EXIF orientation is applied by the browser), downscale, and re-encode locally. */
export async function loadImage(blob: Blob, name: string): Promise<LoadedImage> {
  const img = await decode(blob);
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  if (!w0 || !h0) throw new UploadError('This image has no pixels.');
  if (w0 < 64 || h0 < 64) throw new UploadError('This image is too small. Use at least 64 × 64 pixels.');
  const k = Math.min(1, MAX_EDGE / Math.max(w0, h0));
  const width = Math.round(w0 * k), height = Math.round(h0 * k);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height); // flatten transparency
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  let out: Blob = blob;
  if (k < 1 || blob.type === 'image/png') {
    out = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? blob), 'image/jpeg', 0.92));
  }
  return { blob: out, url: URL.createObjectURL(out), canvas, width, height, name, originalSize: blob.size };
}

export function canvasToDataUrl(src: HTMLCanvasElement, maxW = 360, quality = 0.8) {
  const k = Math.min(1, maxW / src.width);
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * k);
  c.height = Math.round(src.height * k);
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality);
}
