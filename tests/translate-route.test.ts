import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIdleLifecycle } from '../src/engines/translate/idle-lifecycle';
import {
  formatOpusInput,
  getOpusModelId,
  normalizeOcrToTranslationLang,
  resolveTranslationRoute,
  toOpusCode,
} from '../src/engines/translate/route';

describe('normalizeOcrToTranslationLang', () => {
  it('maps jpn_vert to jpn', () => {
    expect(normalizeOcrToTranslationLang('jpn_vert')).toBe('jpn');
  });

  it('keeps standard language codes unchanged', () => {
    expect(normalizeOcrToTranslationLang('eng')).toBe('eng');
    expect(normalizeOcrToTranslationLang('por')).toBe('por');
    expect(normalizeOcrToTranslationLang('jpn')).toBe('jpn');
    expect(normalizeOcrToTranslationLang('kor')).toBe('kor');
    expect(normalizeOcrToTranslationLang('chi_sim')).toBe('chi_sim');
  });
});

describe('toOpusCode', () => {
  it('maps all supported LangCode values to Opus-MT ISO codes', () => {
    expect(toOpusCode('eng')).toBe('en');
    expect(toOpusCode('por')).toBe('pt');
    expect(toOpusCode('spa')).toBe('es');
    expect(toOpusCode('fra')).toBe('fr');
    expect(toOpusCode('deu')).toBe('de');
    expect(toOpusCode('ita')).toBe('it');
    expect(toOpusCode('jpn')).toBe('ja');
    expect(toOpusCode('kor')).toBe('ko');
    expect(toOpusCode('chi_sim')).toBe('zh');
  });
});

describe('resolveTranslationRoute', () => {
  it('returns an empty route when source and destination are identical', () => {
    expect(resolveTranslationRoute('por', 'por')).toEqual([]);
    expect(resolveTranslationRoute('eng', 'eng')).toEqual([]);
    expect(resolveTranslationRoute('jpn', 'jpn')).toEqual([]);
  });

  it('returns a single direct hop for supported direct pairs', () => {
    expect(resolveTranslationRoute('eng', 'por')).toEqual([{ src: 'en', dst: 'pt' }]);
    expect(resolveTranslationRoute('jpn', 'eng')).toEqual([{ src: 'ja', dst: 'en' }]);
    expect(resolveTranslationRoute('spa', 'fra')).toEqual([{ src: 'es', dst: 'fr' }]);
  });

  it('pivots through English for unsupported non-English pairs targeting por', () => {
    expect(resolveTranslationRoute('jpn', 'por')).toEqual([
      { src: 'ja', dst: 'en' },
      { src: 'en', dst: 'pt' },
    ]);
    expect(resolveTranslationRoute('kor', 'por')).toEqual([
      { src: 'ko', dst: 'en' },
      { src: 'en', dst: 'pt' },
    ]);
    expect(resolveTranslationRoute('chi_sim', 'por')).toEqual([
      { src: 'zh', dst: 'en' },
      { src: 'en', dst: 'pt' },
    ]);
  });

  it('handles jpn_vert by normalizing before routing', () => {
    const normalized = normalizeOcrToTranslationLang('jpn_vert');
    expect(resolveTranslationRoute(normalized, 'por')).toEqual([
      { src: 'ja', dst: 'en' },
      { src: 'en', dst: 'pt' },
    ]);
  });
});

describe('getOpusModelId', () => {
  it('formats Xenova/opus-mt model identifiers and ROMANCE overrides for Portuguese', () => {
    expect(getOpusModelId({ src: 'ja', dst: 'en' })).toBe('Xenova/opus-mt-ja-en');
    expect(getOpusModelId({ src: 'en', dst: 'pt' })).toBe('Xenova/opus-mt-en-ROMANCE');
    expect(getOpusModelId({ src: 'pt', dst: 'en' })).toBe('Xenova/opus-mt-ROMANCE-en');
  });

  it('prefixes target language token for en-pt ROMANCE model', () => {
    expect(formatOpusInput('Hello world', { src: 'en', dst: 'pt' })).toBe('>>pt<< Hello world');
    expect(formatOpusInput('Olá mundo', { src: 'pt', dst: 'en' })).toBe('Olá mundo');
    expect(formatOpusInput('Hello', { src: 'en', dst: 'es' })).toBe('Hello');
  });
});

describe('createIdleLifecycle', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('invokes onDispose after timeoutMs of inactivity', () => {
    vi.useFakeTimers();
    const onDispose = vi.fn();
    const idle = createIdleLifecycle(5_000, onDispose);

    idle.touch();
    vi.advanceTimersByTime(4_999);
    expect(onDispose).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onDispose).toHaveBeenCalledTimes(1);
  });

  it('resets the timer on subsequent touch() calls', () => {
    vi.useFakeTimers();
    const onDispose = vi.fn();
    const idle = createIdleLifecycle(5_000, onDispose);

    idle.touch();
    vi.advanceTimersByTime(3_000);
    idle.touch();
    vi.advanceTimersByTime(3_000);
    expect(onDispose).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2_000);
    expect(onDispose).toHaveBeenCalledTimes(1);
  });

  it('cancels the scheduled disposal on clear()', () => {
    vi.useFakeTimers();
    const onDispose = vi.fn();
    const idle = createIdleLifecycle(5_000, onDispose);

    idle.touch();
    vi.advanceTimersByTime(2_500);
    idle.clear();
    vi.advanceTimersByTime(10_000);
    expect(onDispose).not.toHaveBeenCalled();
  });

  it('flush() cancels the timer and immediately awaits onDispose', async () => {
    vi.useFakeTimers();
    const onDispose = vi.fn(async () => {});
    const idle = createIdleLifecycle(5_000, onDispose);

    idle.touch();
    await idle.flush();
    expect(onDispose).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10_000);
    expect(onDispose).toHaveBeenCalledTimes(1);
  });
});
