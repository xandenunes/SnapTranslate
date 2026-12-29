import type { LangCode, OcrLangCode, TranslationHop } from '../../shared/types';

const OPUS_CODE_MAP: Record<LangCode, string> = {
  eng: 'en',
  por: 'pt',
  spa: 'es',
  fra: 'fr',
  deu: 'de',
  ita: 'it',
  jpn: 'ja',
  kor: 'ko',
  chi_sim: 'zh',
};

const DIRECT_OPUS_PAIRS: ReadonlySet<string> = new Set([
  // To English
  'pt-en',
  'es-en',
  'fr-en',
  'de-en',
  'it-en',
  'ja-en',
  'ko-en',
  'zh-en',
  // From English
  'en-pt',
  'en-es',
  'en-fr',
  'en-de',
  'en-it',
  'en-ja',
  'en-ko',
  'en-zh',
  // Supported direct European pairs
  'es-fr',
  'fr-es',
  'es-de',
  'de-es',
  'es-it',
  'it-es',
  'fr-de',
  'de-fr',
  'fr-it',
  'it-fr',
  'de-it',
  'it-de',
]);

export function normalizeOcrToTranslationLang(lang: OcrLangCode): LangCode {
  if (lang === 'jpn_vert') {
    return 'jpn';
  }
  return lang;
}

export function toOpusCode(lang: LangCode): string {
  return OPUS_CODE_MAP[lang];
}

export function resolveTranslationRoute(src: LangCode, dst: LangCode): TranslationHop[] {
  if (src === dst) {
    return [];
  }

  const s = toOpusCode(src);
  const d = toOpusCode(dst);

  if (DIRECT_OPUS_PAIRS.has(`${s}-${d}`) || s === 'en' || d === 'en') {
    return [{ src: s, dst: d }];
  }

  return [
    { src: s, dst: 'en' },
    { src: 'en', dst: d },
  ];
}

const OPUS_MODEL_OVERRIDES: Record<string, { modelId: string; prefix?: string }> = {
  'en-pt': { modelId: 'Xenova/opus-mt-en-ROMANCE', prefix: '>>pt<< ' },
  'pt-en': { modelId: 'Xenova/opus-mt-ROMANCE-en' },
};

export function getOpusModelId(hop: TranslationHop): string {
  const key = `${hop.src}-${hop.dst}`;
  const override = OPUS_MODEL_OVERRIDES[key];
  if (override) {
    return override.modelId;
  }
  return `Xenova/opus-mt-${hop.src}-${hop.dst}`;
}

export function formatOpusInput(text: string, hop: TranslationHop): string {
  const key = `${hop.src}-${hop.dst}`;
  const prefix = OPUS_MODEL_OVERRIDES[key]?.prefix;
  return prefix ? `${prefix}${text}` : text;
}
