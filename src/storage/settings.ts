import type { Settings } from '../shared/types';

export interface StorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

const SETTINGS_KEY = 'st_settings';

export const DEFAULT_SETTINGS: Settings = {
  srcLang: 'eng',
  dstLang: 'por',
  theme: 'auto',
  preprocessMode: 'auto',
};

function resolveStore(store?: StorageArea): StorageArea | undefined {
  if (store) {
    return store;
  }
  return (globalThis as { browser?: { storage?: { local?: StorageArea } } }).browser?.storage
    ?.local;
}

export async function loadSettings(store?: StorageArea): Promise<Settings> {
  const target = resolveStore(store);
  if (!target) {
    return { ...DEFAULT_SETTINGS };
  }

  const raw = await target.get(SETTINGS_KEY);
  const stored = raw?.[SETTINGS_KEY];
  if (!stored || typeof stored !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  return {
    ...DEFAULT_SETTINGS,
    ...(stored as Partial<Settings>),
  };
}

export async function saveSettings(
  patch: Partial<Settings>,
  store?: StorageArea,
): Promise<Settings> {
  const target = resolveStore(store);
  const current = await loadSettings(target);
  const next: Settings = {
    ...current,
    ...patch,
  };

  if (target) {
    await target.set({ [SETTINGS_KEY]: next });
  }

  return next;
}
