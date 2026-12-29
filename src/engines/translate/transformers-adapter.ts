import { env, pipeline, type ProgressInfo } from '@huggingface/transformers';
import type { LangCode } from '../../shared/types';
import type { ProgressCb } from '../ocr/types';
import { createIdleLifecycle } from './idle-lifecycle';
import { formatOpusInput, getOpusModelId, resolveTranslationRoute } from './route';
import type { TranslationEngine } from './types';

const IDLE_TIMEOUT_MS = 5 * 60_000;

interface TranslationOutputItem {
  translation_text?: string;
}

interface DisposableTranslationPipeline {
  (text: string): Promise<TranslationOutputItem | TranslationOutputItem[]>;
  dispose?: () => Promise<void> | void;
}

function normalizeProgress(info: ProgressInfo): { progress: number; status?: string } | null {
  if (typeof info !== 'object' || info === null) {
    return null;
  }
  const status = 'status' in info && typeof info.status === 'string' ? info.status : undefined;
  if ('progress' in info && typeof info.progress === 'number') {
    const raw = info.progress;
    const normalized = raw > 1 ? raw / 100 : raw;
    return { progress: Math.max(0, Math.min(1, normalized)), status };
  }
  return status ? { progress: 0, status } : null;
}

export class TransformersTranslationEngine implements TranslationEngine {
  private readonly pipelines = new Map<string, DisposableTranslationPipeline>();
  private readonly idle = createIdleLifecycle(IDLE_TIMEOUT_MS, () => this.dispose());

  private async getPipeline(
    modelId: string,
    onProgress?: ProgressCb,
  ): Promise<DisposableTranslationPipeline> {
    const cached = this.pipelines.get(modelId);
    if (cached) {
      this.idle.touch();
      return cached;
    }

    env.allowLocalModels = false;
    const runtime = (globalThis as { browser?: { runtime?: { getURL?: (p: string) => string } } })
      .browser?.runtime;
    if (runtime?.getURL && env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.wasmPaths = runtime.getURL('vendor/ort/');
      env.backends.onnx.wasm.numThreads = 1;
    }

    const loaded = (await pipeline('translation', modelId, {
      dtype: 'q8',
      progress_callback: onProgress
        ? (info: ProgressInfo) => {
            const parsed = normalizeProgress(info);
            if (parsed) {
              onProgress(parsed.progress, parsed.status);
            }
          }
        : undefined,
    })) as unknown as DisposableTranslationPipeline;

    this.pipelines.set(modelId, loaded);
    this.idle.touch();
    return loaded;
  }

  async ensureModel(src: LangCode, dst: LangCode, onProgress?: ProgressCb): Promise<void> {
    const route = resolveTranslationRoute(src, dst);
    if (route.length === 0) {
      return;
    }

    for (let i = 0; i < route.length; i++) {
      const modelId = getOpusModelId(route[i]);
      await this.getPipeline(
        modelId,
        onProgress
          ? (p, status) => {
              const overall = (i + p) / route.length;
              onProgress(overall, status);
            }
          : undefined,
      );
    }
  }

  async translate(
    text: string,
    src: LangCode,
    dst: LangCode,
    onProgress?: ProgressCb,
  ): Promise<string> {
    const route = resolveTranslationRoute(src, dst);
    if (route.length === 0 || text.trim().length === 0) {
      return text;
    }

    let current = text;
    for (let i = 0; i < route.length; i++) {
      const modelId = getOpusModelId(route[i]);
      const translator = await this.getPipeline(
        modelId,
        onProgress
          ? (p, status) => {
              const overall = (i + p) / route.length;
              onProgress(overall, status);
            }
          : undefined,
      );

      this.idle.touch();
      const input = formatOpusInput(current, route[i]);
      const output = await translator(input);
      const first = Array.isArray(output) ? output[0] : output;
      current = first?.translation_text ?? '';
    }

    this.idle.touch();
    return current;
  }

  async dispose(): Promise<void> {
    this.idle.clear();
    const entries = Array.from(this.pipelines.values());
    this.pipelines.clear();
    for (const pipe of entries) {
      if (typeof pipe.dispose === 'function') {
        await pipe.dispose();
      }
    }
  }
}
