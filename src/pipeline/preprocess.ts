import type { CropRect, PreprocessMode } from '../shared/types';

export const MIN_CROP_SIZE = 10;
const DARK_LUMINANCE_THRESHOLD = 110;
const UPSCALE_HEIGHT_THRESHOLD = 80;

export function isCropTooSmall(rect: CropRect): boolean {
  return rect.width < MIN_CROP_SIZE || rect.height < MIN_CROP_SIZE;
}

export function computeCropRect(
  rect: CropRect,
  dpr: number,
  imgWidth: number,
  imgHeight: number,
): CropRect {
  const safeDpr = dpr > 0 ? dpr : 1;
  const maxWidth = Math.max(0, Math.floor(imgWidth));
  const maxHeight = Math.max(0, Math.floor(imgHeight));

  const rawX = Math.floor(rect.x * safeDpr);
  const rawY = Math.floor(rect.y * safeDpr);
  const rawRight = Math.ceil((rect.x + rect.width) * safeDpr);
  const rawBottom = Math.ceil((rect.y + rect.height) * safeDpr);

  const x = Math.min(Math.max(0, rawX), maxWidth);
  const y = Math.min(Math.max(0, rawY), maxHeight);
  const right = Math.min(Math.max(x, rawRight), maxWidth);
  const bottom = Math.min(Math.max(y, rawBottom), maxHeight);

  return {
    x,
    y,
    width: right - x,
    height: bottom - y,
  };
}

export function estimateAverageLuminance(data: Uint8ClampedArray): number {
  const pixelCount = Math.floor(data.length / 4);
  if (pixelCount === 0) {
    return 0;
  }

  let sum = 0;
  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4;
    sum += 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
  }

  return sum / pixelCount;
}

function computeOtsuThreshold(gray: Uint8Array): number {
  const histogram = new Uint32Array(256);
  for (let i = 0; i < gray.length; i += 1) {
    histogram[gray[i]] += 1;
  }

  const total = gray.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i += 1) {
    sumAll += i * histogram[i];
  }

  let sumBackground = 0;
  let weightBackground = 0;
  let maxVariance = -1;
  let threshold = 127;

  for (let t = 0; t < 256; t += 1) {
    weightBackground += histogram[t];
    if (weightBackground === 0) {
      continue;
    }

    const weightForeground = total - weightBackground;
    if (weightForeground === 0) {
      break;
    }

    sumBackground += t * histogram[t];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sumAll - sumBackground) / weightForeground;
    const diff = meanBackground - meanForeground;
    const variance = weightBackground * weightForeground * diff * diff;

    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }

  return threshold;
}

export function preprocessImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: PreprocessMode,
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(data.length);
  const pixelCount = Math.min(Math.max(0, width * height), Math.floor(data.length / 4));
  if (pixelCount === 0) {
    return output;
  }

  const gray = new Uint8Array(pixelCount);
  let luminanceSum = 0;

  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4;
    const lum = Math.round(
      0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2],
    );
    const clamped = Math.min(255, Math.max(0, lum));
    gray[i] = clamped;
    luminanceSum += clamped;
  }

  const averageLuminance = luminanceSum / pixelCount;
  const shouldInvert =
    mode === 'light-on-dark' || averageLuminance < DARK_LUMINANCE_THRESHOLD;

  if (shouldInvert) {
    for (let i = 0; i < pixelCount; i += 1) {
      gray[i] = 255 - gray[i];
    }
  }

  if (mode === 'high-contrast') {
    const threshold = computeOtsuThreshold(gray);
    for (let i = 0; i < pixelCount; i += 1) {
      const value = gray[i] > threshold ? 255 : 0;
      const offset = i * 4;
      output[offset] = value;
      output[offset + 1] = value;
      output[offset + 2] = value;
      output[offset + 3] = data[offset + 3];
    }
    return output;
  }

  let min = 255;
  let max = 0;
  for (let i = 0; i < pixelCount; i += 1) {
    const v = gray[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }

  const range = max - min;
  for (let i = 0; i < pixelCount; i += 1) {
    const value = range > 0 ? Math.round(((gray[i] - min) * 255) / range) : gray[i];
    const offset = i * 4;
    output[offset] = value;
    output[offset + 1] = value;
    output[offset + 2] = value;
    output[offset + 3] = data[offset + 3];
  }

  return output;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode screenshot image'));
    img.src = dataUrl;
  });
}

export async function cropAndPreprocessDataUrl(
  dataUrl: string,
  rect: CropRect,
  dpr: number,
  mode: PreprocessMode,
): Promise<Blob> {
  const img = await loadImage(dataUrl);
  const crop = computeCropRect(rect, dpr, img.naturalWidth || img.width, img.naturalHeight || img.height);

  if (crop.width <= 0 || crop.height <= 0) {
    throw new Error('Computed crop rectangle is empty');
  }

  const scale = crop.height < UPSCALE_HEIGHT_THRESHOLD ? 2 : 1;
  const targetWidth = crop.width * scale;
  const targetHeight = crop.height * scale;

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    targetWidth,
    targetHeight,
  );

  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const processed = preprocessImageData(imageData.data, targetWidth, targetHeight, mode);
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(processed), targetWidth, targetHeight),
    0,
    0,
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode preprocessed image'));
      }
    }, 'image/png');
  });
}
