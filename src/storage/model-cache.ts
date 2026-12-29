import type { CachedModelRecord } from '../shared/types';
import type { StorageArea } from './settings';

const MODEL_CACHE_KEY = 'st_cached_models';

function resolveStore(store?: StorageArea): StorageArea | undefined {
  if (store) {
    return store;
  }
  return (globalThis as { browser?: { storage?: { local?: StorageArea } } }).browser?.storage
    ?.local;
}

export async function listCachedModels(store?: StorageArea): Promise<CachedModelRecord[]> {
  const target = resolveStore(store);
  if (!target) {
    return [];
  }

  const raw = await target.get(MODEL_CACHE_KEY);
  const stored = raw?.[MODEL_CACHE_KEY];
  if (!Array.isArray(stored)) {
    return [];
  }

  return stored.map((item) => ({ ...(item as CachedModelRecord) }));
}

export async function markModelCached(
  record: CachedModelRecord,
  store?: StorageArea,
): Promise<void> {
  const target = resolveStore(store);
  if (!target) {
    return;
  }

  const current = await listCachedModels(target);
  const filtered = current.filter((item) => item.id !== record.id);
  filtered.push({ ...record });
  await target.set({ [MODEL_CACHE_KEY]: filtered });
}

export async function removeCachedModel(id: string, store?: StorageArea): Promise<void> {
  const target = resolveStore(store);
  if (!target) {
    return;
  }

  const current = await listCachedModels(target);
  const next = current.filter((item) => item.id !== id);
  await target.set({ [MODEL_CACHE_KEY]: next });
}

export async function clearCachedModels(store?: StorageArea): Promise<void> {
  const target = resolveStore(store);
  if (!target) {
    return;
  }

  await target.set({ [MODEL_CACHE_KEY]: [] });
}
