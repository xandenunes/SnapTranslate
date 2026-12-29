import { describe, expect, it } from 'vitest';
import {
  MIN_CROP_SIZE,
  computeCropRect,
  estimateAverageLuminance,
  isCropTooSmall,
  preprocessImageData,
} from '../src/pipeline/preprocess';

function makeSolidRgba(r: number, g: number, b: number, count: number, a = 255): Uint8ClampedArray {
  const data = new Uint8ClampedArray(count * 4);
  for (let i = 0; i < count; i += 1) {
    const offset = i * 4;
    data[offset] = r;
    data[offset + 1] = g;
    data[offset + 2] = b;
    data[offset + 3] = a;
  }
  return data;
}

describe('isCropTooSmall', () => {
  it('exposes MIN_CROP_SIZE = 10', () => {
    expect(MIN_CROP_SIZE).toBe(10);
  });

  it('returns true for crops smaller than 10x10', () => {
    expect(isCropTooSmall({ x: 0, y: 0, width: 9, height: 20 })).toBe(true);
    expect(isCropTooSmall({ x: 0, y: 0, width: 20, height: 9 })).toBe(true);
    expect(isCropTooSmall({ x: 0, y: 0, width: 0, height: 0 })).toBe(true);
  });

  it('returns false for crops >= 10x10', () => {
    expect(isCropTooSmall({ x: 0, y: 0, width: 10, height: 10 })).toBe(false);
    expect(isCropTooSmall({ x: 10, y: 20, width: 120, height: 40 })).toBe(false);
  });
});

describe('computeCropRect', () => {
  it('scales coordinates by dpr', () => {
    expect(computeCropRect({ x: 10, y: 20, width: 100, height: 50 }, 2, 1000, 800)).toEqual({
      x: 20,
      y: 40,
      width: 200,
      height: 100,
    });
  });

  it('clamps coordinates that exceed image bounds or go negative', () => {
    expect(computeCropRect({ x: -10, y: -5, width: 100, height: 50 }, 2, 150, 80)).toEqual({
      x: 0,
      y: 0,
      width: 150,
      height: 80,
    });

    expect(computeCropRect({ x: 500, y: 500, width: 100, height: 100 }, 2, 400, 300)).toEqual({
      x: 400,
      y: 300,
      width: 0,
      height: 0,
    });
  });
});

describe('estimateAverageLuminance', () => {
  it('returns < 100 for dark pixels and > 200 for white pixels', () => {
    expect(estimateAverageLuminance(makeSolidRgba(20, 20, 20, 16))).toBeLessThan(100);
    expect(estimateAverageLuminance(makeSolidRgba(240, 240, 240, 16))).toBeGreaterThan(200);
  });

  it('returns 0 for empty arrays', () => {
    expect(estimateAverageLuminance(new Uint8ClampedArray(0))).toBe(0);
  });
});

describe('preprocessImageData', () => {
  it('inverts dark background with bright text in auto mode and stretches contrast', () => {
    // 3x3 image: 8 dark background pixels (20,20,20) and 1 bright text pixel (230,230,230)
    const data = makeSolidRgba(20, 20, 20, 9);
    data[4 * 4] = 230;
    data[4 * 4 + 1] = 230;
    data[4 * 4 + 2] = 230;

    const out = preprocessImageData(data, 3, 3, 'auto');
    // Background pixel should now be bright (255 after contrast stretch)
    expect(out[0]).toBe(255);
    expect(out[1]).toBe(255);
    expect(out[2]).toBe(255);
    expect(out[3]).toBe(255);
    // Text pixel should now be dark (0 after contrast stretch)
    expect(out[4 * 4]).toBe(0);
    expect(out[4 * 4 + 1]).toBe(0);
    expect(out[4 * 4 + 2]).toBe(0);
  });

  it('keeps light background with dark text non-inverted in auto mode', () => {
    // 3x3 image: 8 light background pixels (240) and 1 dark text pixel (30)
    const data = makeSolidRgba(240, 240, 240, 9);
    data[4 * 4] = 30;
    data[4 * 4 + 1] = 30;
    data[4 * 4 + 2] = 30;

    const out = preprocessImageData(data, 3, 3, 'auto');
    expect(out[0]).toBe(255);
    expect(out[4 * 4]).toBe(0);
  });

  it('always inverts in light-on-dark mode even when average luminance is high', () => {
    const data = makeSolidRgba(240, 240, 240, 4);
    data[0] = 40;
    data[1] = 40;
    data[2] = 40;

    const out = preprocessImageData(data, 2, 2, 'light-on-dark');
    // Previously dark pixel becomes bright, previously bright pixels become dark
    expect(out[0]).toBe(255);
    expect(out[4]).toBe(0);
  });

  it('outputs strictly binary pixels (0 or 255) in high-contrast mode', () => {
    const data = new Uint8ClampedArray([
      25, 25, 25, 255,
      80, 80, 80, 255,
      190, 190, 190, 255,
      245, 245, 245, 255,
    ]);

    const out = preprocessImageData(data, 2, 2, 'high-contrast');
    for (let i = 0; i < 4; i += 1) {
      const offset = i * 4;
      expect([0, 255]).toContain(out[offset]);
      expect(out[offset]).toBe(out[offset + 1]);
      expect(out[offset]).toBe(out[offset + 2]);
      expect(out[offset + 3]).toBe(255);
    }
  });
});
