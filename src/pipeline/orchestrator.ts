import type { OcrEngine } from '../engines/ocr/types';
import { normalizeOcrToTranslationLang } from '../engines/translate/route';
import type { TranslationEngine } from '../engines/translate/types';
import type {
  CropRect,
  LangCode,
  OcrLangCode,
  PipelineErrorCode,
  PipelineProgressEvent,
  PipelineResult,
  PreprocessMode,
} from '../shared/types';
import { isCropTooSmall } from './preprocess';

export class PipelineError extends Error {
  readonly code: PipelineErrorCode;

  constructor(code: PipelineErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'PipelineError';
    this.code = code;
  }
}

export interface PipelineInput {
  imageDataUrl: string;
  rect?: CropRect;
  dpr: number;
  srcLang: OcrLangCode;
  dstLang: LangCode;
  preprocessMode: PreprocessMode;
}

export interface PipelineDeps {
  ocr: OcrEngine;
  translator: TranslationEngine;
  preprocess: (
    dataUrl: string,
    rect: CropRect | undefined,
    dpr: number,
    mode: PreprocessMode,
  ) => Promise<Blob>;
  onProgress?: (event: PipelineProgressEvent) => void;
  onModelCached?: (kind: 'ocr' | 'translation', id: string, label: string) => Promise<void>;
}

function isLikelyNetworkOrOfflineError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /fetch|network|offline|failed to load|enotfound|err_internet|load failed/i.test(msg);
}

export async function runTranslationPipeline(
  input: PipelineInput,
  deps: PipelineDeps,
): Promise<PipelineResult> {
  if (input.rect && isCropTooSmall(input.rect)) {
    return { ignored: true };
  }

  let currentStage: 'preprocessing' | 'ocr' | 'translating' = 'preprocessing';

  try {
    currentStage = 'preprocessing';
    deps.onProgress?.({ stage: 'preprocessing', progress: 0 });
    const preparedBlob = await deps.preprocess(
      input.imageDataUrl,
      input.rect,
      input.dpr || 1,
      input.preprocessMode,
    );

    currentStage = 'ocr';
    deps.onProgress?.({ stage: 'ocr', progress: 0 });
    await deps.ocr.init(input.srcLang, (progress, status) => {
      const stage =
        status && /download|loading language|initializing/i.test(status)
          ? 'downloading-model'
          : 'ocr';
      deps.onProgress?.({ stage, progress, message: status });
    });

    await deps.onModelCached?.('ocr', `ocr:${input.srcLang}`, `OCR (${input.srcLang})`);

    const ocrResult = await deps.ocr.recognize(preparedBlob);
    const originalText = ocrResult.text.trim();

    if (!originalText) {
      throw new PipelineError('NO_TEXT_FOUND', 'No text detected in selected area');
    }

    const srcTranslationLang = normalizeOcrToTranslationLang(input.srcLang);
    if (srcTranslationLang === input.dstLang) {
      deps.onProgress?.({ stage: 'done', progress: 1 });
      return {
        originalText,
        translatedText: originalText,
        srcLang: input.srcLang,
        dstLang: input.dstLang,
      };
    }

    currentStage = 'translating';
    deps.onProgress?.({ stage: 'translating', progress: 0 });
    await deps.translator.ensureModel(srcTranslationLang, input.dstLang, (progress, status) => {
      deps.onProgress?.({ stage: 'downloading-model', progress, message: status });
    });

    await deps.onModelCached?.(
      'translation',
      `tr:${srcTranslationLang}->${input.dstLang}`,
      `${srcTranslationLang} → ${input.dstLang}`,
    );

    const translatedText = await deps.translator.translate(
      originalText,
      srcTranslationLang,
      input.dstLang,
      (progress, status) => {
        deps.onProgress?.({ stage: 'translating', progress, message: status });
      },
    );

    deps.onProgress?.({ stage: 'done', progress: 1 });
    return {
      originalText,
      translatedText: translatedText.trim() || originalText,
      srcLang: input.srcLang,
      dstLang: input.dstLang,
    };
  } catch (err) {
    if (err instanceof PipelineError) {
      deps.onProgress?.({ stage: 'error', message: err.code });
      throw err;
    }

    const rawMessage = err instanceof Error ? err.message : String(err ?? '');
    const cleanMessage =
      rawMessage && rawMessage !== 'undefined' && rawMessage !== 'null'
        ? `[${currentStage}] ${rawMessage}`
        : `[${currentStage}] Unexpected error`;
    const code: PipelineErrorCode = isLikelyNetworkOrOfflineError(err)
      ? 'OFFLINE_MODEL_MISSING'
      : 'UNKNOWN';
    deps.onProgress?.({ stage: 'error', message: code });
    throw new PipelineError(code, cleanMessage);
  }
}
