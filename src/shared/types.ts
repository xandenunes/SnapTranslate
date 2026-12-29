export type LangCode = 'eng' | 'por' | 'spa' | 'fra' | 'deu' | 'ita' | 'jpn' | 'kor' | 'chi_sim';

export type OcrLangCode = LangCode | 'jpn_vert';

export type ThemeMode = 'auto' | 'light' | 'dark';

export type PreprocessMode = 'auto' | 'high-contrast' | 'light-on-dark';

export type CaptureMode = 'crop' | 'full';

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TranslationHop {
  src: string;
  dst: string;
}

export type PipelineStage =
  | 'capturing'
  | 'preprocessing'
  | 'downloading-model'
  | 'ocr'
  | 'translating'
  | 'done'
  | 'error';

export type PipelineErrorCode =
  | 'NO_TEXT_FOUND'
  | 'OFFLINE_MODEL_MISSING'
  | 'RESTRICTED_PAGE'
  | 'UNKNOWN';

export interface Settings {
  srcLang: OcrLangCode;
  dstLang: LangCode;
  theme: ThemeMode;
  preprocessMode: PreprocessMode;
}

export interface CachedModelRecord {
  id: string;
  kind: 'ocr' | 'translation';
  label: string;
  sizeBytes?: number;
  cachedAt: number;
}

export interface PipelineProgressEvent {
  stage: PipelineStage;
  progress?: number;
  message?: string;
}

export interface PipelineSuccessResult {
  ignored?: false;
  originalText: string;
  translatedText: string;
  srcLang: OcrLangCode;
  dstLang: LangCode;
}

export interface PipelineIgnoredResult {
  ignored: true;
}

export type PipelineResult = PipelineSuccessResult | PipelineIgnoredResult;

export interface PipelineMessage {
  type:
    | 'ST_START_CROP'
    | 'ST_CAPTURE_FULL'
    | 'ST_RUN_PIPELINE'
    | 'ST_GET_LAST_CAPTURE'
    | 'ST_PROGRESS';
  rect?: CropRect;
  dpr?: number;
  dataUrl?: string;
  mode?: CaptureMode;
  stage?: PipelineStage;
  progress?: number;
  message?: string;
}
