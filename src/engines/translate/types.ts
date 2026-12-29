import type { LangCode } from '../../shared/types';
import type { ProgressCb } from '../ocr/types';

export interface TranslationEngine {
  ensureModel(src: LangCode, dst: LangCode, onProgress?: ProgressCb): Promise<void>;
  translate(text: string, src: LangCode, dst: LangCode, onProgress?: ProgressCb): Promise<string>;
  dispose(): Promise<void>;
}
