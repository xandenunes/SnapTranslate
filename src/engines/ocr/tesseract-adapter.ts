import { createWorker, type Worker } from 'tesseract.js';
import type { OcrLangCode } from '../../shared/types';
import { createIdleLifecycle } from '../translate/idle-lifecycle';
import type { OcrEngine, OcrResult, ProgressCb } from './types';

const IDLE_TIMEOUT_MS = 5 * 60_000;

export class TesseractOcrEngine implements OcrEngine {
  private worker: Worker | null = null;
  private currentLang: OcrLangCode | null = null;
  private activeProgressCb: ProgressCb | undefined;
  private readonly idle = createIdleLifecycle(IDLE_TIMEOUT_MS, () => this.dispose());

  async init(lang: OcrLangCode, onProgress?: ProgressCb): Promise<void> {
    this.activeProgressCb = onProgress;

    if (this.worker && this.currentLang === lang) {
      this.idle.touch();
      return;
    }

    if (this.worker) {
      await this.worker.terminate();
      this.worker = null;
      this.currentLang = null;
    }

    const logger = (message: { progress?: number; status?: string }) => {
      if (this.activeProgressCb && typeof message.progress === 'number') {
        this.activeProgressCb(message.progress, message.status);
      }
    };
    const runtime = (globalThis as { browser?: { runtime?: { getURL?: (p: string) => string } } })
      .browser?.runtime;
    const workerOptions = runtime?.getURL
      ? {
          workerBlobURL: false,
          workerPath: runtime.getURL('vendor/tesseract/worker.min.js'),
          corePath: runtime.getURL('vendor/tesseract/'),
          logger,
        }
      : { logger };

    this.worker = await createWorker(lang, 1, workerOptions);
    this.currentLang = lang;
    this.idle.touch();
  }

  async recognize(image: Blob | HTMLCanvasElement): Promise<OcrResult> {
    if (!this.worker) {
      throw new Error('TesseractOcrEngine is not initialized. Call init() before recognize().');
    }

    this.idle.touch();
    const { data } = await this.worker.recognize(image);
    this.idle.touch();

    return {
      text: data.text.trim(),
      confidence: data.confidence,
    };
  }

  async dispose(): Promise<void> {
    this.idle.clear();
    this.activeProgressCb = undefined;
    if (this.worker) {
      const worker = this.worker;
      this.worker = null;
      this.currentLang = null;
      await worker.terminate();
    }
  }
}
