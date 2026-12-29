import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../src/shared/i18n';
import {
  clearCachedModels,
  listCachedModels,
  markModelCached,
  removeCachedModel,
} from '../src/storage/model-cache';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type StorageArea,
} from '../src/storage/settings';
import type { CachedModelRecord } from '../src/shared/types';

function createMemoryStore(initial: Record<string, unknown> = {}): StorageArea {
  const data: Record<string, unknown> = { ...initial };
  return {
    async get(keys) {
      if (keys == null) {
        return { ...data };
      }
      if (typeof keys === 'string') {
        return keys in data ? { [keys]: data[keys] } : {};
      }
      if (Array.isArray(keys)) {
        const result: Record<string, unknown> = {};
        for (const key of keys) {
          if (key in data) {
            result[key] = data[key];
          }
        }
        return result;
      }
      const result: Record<string, unknown> = {};
      for (const [key, fallback] of Object.entries(keys)) {
        result[key] = key in data ? data[key] : fallback;
      }
      return result;
    },
    async set(items) {
      Object.assign(data, items);
    },
  };
}

describe('i18n helper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns fallback or key when browser.i18n is unavailable', () => {
    vi.stubGlobal('browser', undefined);
    expect(t('popupTitle', undefined, 'SnapTranslate')).toBe('SnapTranslate');
    expect(t('missingKey')).toBe('missingKey');
  });

  it('delegates to browser.i18n.getMessage when available', () => {
    const getMessage = vi.fn().mockReturnValue('Traduzir área');
    vi.stubGlobal('browser', { i18n: { getMessage } });

    expect(t('cropButton', ['arg1'], 'Crop area')).toBe('Traduzir área');
    expect(getMessage).toHaveBeenCalledWith('cropButton', ['arg1']);
  });

  it('falls back when browser.i18n.getMessage returns an empty string', () => {
    const getMessage = vi.fn().mockReturnValue('');
    vi.stubGlobal('browser', { i18n: { getMessage } });

    expect(t('unknownKey', undefined, 'Fallback text')).toBe('Fallback text');
  });
});

describe('settings storage', () => {
  it('returns DEFAULT_SETTINGS when storage is empty', async () => {
    const store = createMemoryStore();
    const settings = await loadSettings(store);

    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(settings).toEqual({
      srcLang: 'eng',
      dstLang: 'por',
      theme: 'auto',
      preprocessMode: 'auto',
    });
  });

  it('merges partial patches without clobbering sibling keys', async () => {
    const store = createMemoryStore();
    await saveSettings({ srcLang: 'jpn', theme: 'dark' }, store);
    const updated = await saveSettings({ preprocessMode: 'high-contrast' }, store);

    expect(updated).toEqual({
      srcLang: 'jpn',
      dstLang: 'por',
      theme: 'dark',
      preprocessMode: 'high-contrast',
    });
    expect(await loadSettings(store)).toEqual(updated);
  });
});

describe('model cache storage', () => {
  const ocrRecord: CachedModelRecord = {
    id: 'ocr:eng',
    kind: 'ocr',
    label: 'English OCR',
    sizeBytes: 12_000_000,
    cachedAt: 1_700_000_000_000,
  };

  const transRecord: CachedModelRecord = {
    id: 'trans:en-pt',
    kind: 'translation',
    label: 'English → Portuguese',
    sizeBytes: 50_000_000,
    cachedAt: 1_700_000_001_000,
  };

  it('lists empty array when no models are cached', async () => {
    const store = createMemoryStore();
    expect(await listCachedModels(store)).toEqual([]);
  });

  it('adds, updates, removes, and clears cached model records', async () => {
    const store = createMemoryStore();

    await markModelCached(ocrRecord, store);
    await markModelCached(transRecord, store);
    expect(await listCachedModels(store)).toHaveLength(2);

    const updatedOcr: CachedModelRecord = { ...ocrRecord, cachedAt: 1_700_000_002_000 };
    await markModelCached(updatedOcr, store);
    const afterUpdate = await listCachedModels(store);
    expect(afterUpdate).toHaveLength(2);
    expect(afterUpdate.find((r) => r.id === ocrRecord.id)?.cachedAt).toBe(1_700_000_002_000);

    await removeCachedModel(ocrRecord.id, store);
    expect(await listCachedModels(store)).toEqual([transRecord]);

    await clearCachedModels(store);
    expect(await listCachedModels(store)).toEqual([]);
  });
});
