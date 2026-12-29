import { describe, expect, it, vi } from 'vitest';
import type { OcrEngine } from '../src/engines/ocr/types';
import type { TranslationEngine } from '../src/engines/translate/types';
import { PipelineError, runTranslationPipeline } from '../src/pipeline/orchestrator';
import type { PipelineProgressEvent } from '../src/shared/types';

function makeMocks(overrides?: {
  ocrText?: string;
  translated?: string;
  ensureModelImpl?: () => Promise<void>;
}) {
  const ocr: OcrEngine = {
    init: vi.fn().mockResolvedValue(undefined),
    recognize: vi.fn().mockResolvedValue({ text: overrides?.ocrText ?? 'Hello world' }),
    dispose: vi.fn().mockResolvedValue(undefined),
  };
  const translator: TranslationEngine = {
    ensureModel: overrides?.ensureModelImpl
      ? vi.fn().mockImplementation(overrides.ensureModelImpl)
      : vi.fn().mockResolvedValue(undefined),
    translate: vi.fn().mockResolvedValue(overrides?.translated ?? 'Olá mundo'),
    dispose: vi.fn().mockResolvedValue(undefined),
  };
  const preprocess = vi.fn().mockResolvedValue(new Blob(['img'], { type: 'image/png' }));
  return { ocr, translator, preprocess };
}

describe('runTranslationPipeline', () => {
  it('runs happy path and emits ordered progress stages', async () => {
    const deps = makeMocks();
    const events: PipelineProgressEvent[] = [];

    const result = await runTranslationPipeline(
      {
        imageDataUrl: 'data:image/png;base64,AAA',
        rect: { x: 10, y: 10, width: 120, height: 60 },
        dpr: 2,
        srcLang: 'eng',
        dstLang: 'por',
        preprocessMode: 'auto',
      },
      { ...deps, onProgress: (e) => events.push(e) },
    );

    expect(result).toEqual({
      originalText: 'Hello world',
      translatedText: 'Olá mundo',
      srcLang: 'eng',
      dstLang: 'por',
    });
    expect(events.map((e) => e.stage)).toEqual(['preprocessing', 'ocr', 'translating', 'done']);
  });

  it('ignores tiny accidental crops without calling OCR or translator', async () => {
    const deps = makeMocks();

    const result = await runTranslationPipeline(
      {
        imageDataUrl: 'data:image/png;base64,AAA',
        rect: { x: 0, y: 0, width: 5, height: 5 },
        dpr: 1,
        srcLang: 'eng',
        dstLang: 'por',
        preprocessMode: 'auto',
      },
      deps,
    );

    expect(result).toEqual({ ignored: true });
    expect(deps.preprocess).not.toHaveBeenCalled();
    expect(deps.ocr.recognize).not.toHaveBeenCalled();
    expect(deps.translator.translate).not.toHaveBeenCalled();
  });

  it('throws NO_TEXT_FOUND when OCR returns whitespace only', async () => {
    const deps = makeMocks({ ocrText: '   \n  ' });

    await expect(
      runTranslationPipeline(
        {
          imageDataUrl: 'data:image/png;base64,AAA',
          rect: { x: 0, y: 0, width: 100, height: 50 },
          dpr: 1,
          srcLang: 'eng',
          dstLang: 'por',
          preprocessMode: 'auto',
        },
        deps,
      ),
    ).rejects.toMatchObject({ name: 'PipelineError', code: 'NO_TEXT_FOUND' });
  });

  it('maps network failure during model download to OFFLINE_MODEL_MISSING', async () => {
    const deps = makeMocks({
      ensureModelImpl: () => Promise.reject(new Error('NetworkError: fetch failed')),
    });

    await expect(
      runTranslationPipeline(
        {
          imageDataUrl: 'data:image/png;base64,AAA',
          rect: { x: 0, y: 0, width: 100, height: 50 },
          dpr: 1,
          srcLang: 'jpn_vert',
          dstLang: 'por',
          preprocessMode: 'auto',
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(PipelineError);

    try {
      await runTranslationPipeline(
        {
          imageDataUrl: 'data:image/png;base64,AAA',
          rect: { x: 0, y: 0, width: 100, height: 50 },
          dpr: 1,
          srcLang: 'jpn_vert',
          dstLang: 'por',
          preprocessMode: 'auto',
        },
        deps,
      );
    } catch (err) {
      expect((err as PipelineError).code).toBe('OFFLINE_MODEL_MISSING');
    }
  });
});
