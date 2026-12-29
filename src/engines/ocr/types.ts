import type { OcrLangCode } from '../../shared/types';

export type ProgressCb = (progress: number, status?: string) => void;

export interface OcrResult {
  text: string;
  confidence?: number;
}

export interface OcrEngine {
  init(lang: OcrLangCode, onProgress?: ProgressCb): Promise<void>;
  recognize(image: Blob | HTMLCanvasElement): Promise<OcrResult>;
  dispose(): Promise<void>;
}
