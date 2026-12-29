/**
 * Cliente de API para comunicação com o Redis via Vercel Functions.
 *
 * Em desenvolvimento (import.meta.env.DEV), usa IndexedDB para evitar
 * qualquer request para a Vercel/Redis (sem custos de deploy) e para
 * contornar o limite de 5-10 MB do localStorage.
 * Em produção usa as Vercel Functions normalmente.
 */

const IS_DEV = import.meta.env.DEV;
let kvNamespace: string | null = null;

export function setKvNamespace(namespace: string | null): void {
  kvNamespace = namespace;
}

function scopedKey(key: string, namespace: string | null): string {
  return namespace ? `${namespace}:${key}` : key;
}

function unscopedKey(key: string, namespace: string | null): string {
  const prefix = namespace ? `${namespace}:` : '';
  return prefix && key.startsWith(prefix) ? key.slice(prefix.length) : key;
}

// ─── Modo dev: IndexedDB ───────────────────────────────────────────────────
const IDB_NAME  = '__kvStore__';
const IDB_STORE = 'kv';

let _db: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(IDB_STORE); };
    req.onsuccess = () => { _db = req.result; resolve(req.result); };
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbKeys(pattern: string): Promise<string[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAllKeys();
    req.onsuccess = () => {
      const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
      resolve((req.result as string[]).filter(k => regex.test(k)));
    };
    req.onerror = () => reject(req.error);
  });
}

// ─── URL base (produção) ───────────────────────────────────────────────────
const getApiBaseUrl = (): string => {
  if (typeof window !== 'undefined') return window.location.origin;
  return '';
};

// ─── API pública ───────────────────────────────────────────────────────────

export async function kvGet<T = unknown>(key: string, options?: { throwOnError?: boolean }): Promise<T | null> {
  const storageKey = scopedKey(key, kvNamespace);
  if (IS_DEV) return idbGet<T>(storageKey);
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/kv/get?key=${encodeURIComponent(storageKey)}`);
    if (!response.ok) { throw new Error(`KV GET error: ${response.status}`); }
    const data = await response.json();
    return data.value as T | null;
  } catch (error) {
    console.error('KV GET error:', error);
    if (options?.throwOnError) throw error;
    return null;
  }
}

export async function kvSet(key: string, value: unknown): Promise<boolean> {
  const storageKey = scopedKey(key, kvNamespace);
  if (IS_DEV) { 
    console.log('[KV] Setting key in IndexedDB:', storageKey);
    try {
      await idbSet(storageKey, value);
      console.log('[KV] Successfully set key:', storageKey);
      return true;
    } catch (error) {
      console.error('[KV] Error setting key:', storageKey, error);
      throw error;
    }
  }
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/kv/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: storageKey, value }),
    });
    if (!response.ok) { console.error(`KV SET error: ${response.status}`); return false; }
    return true;
  } catch (error) { console.error('KV SET error:', error); return false; }
}

export async function kvDelete(key: string): Promise<boolean> {
  const storageKey = scopedKey(key, kvNamespace);
  if (IS_DEV) { await idbDelete(storageKey); return true; }
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/kv/delete?key=${encodeURIComponent(storageKey)}`, {
      method: 'DELETE',
    });
    if (!response.ok) { console.error(`KV DELETE error: ${response.status}`); return false; }
    return true;
  } catch (error) { console.error('KV DELETE error:', error); return false; }
}

export async function kvKeys(pattern: string = '*', options?: { throwOnError?: boolean }): Promise<string[]> {
  const namespace = kvNamespace;
  const storagePattern = namespace ? `${namespace}:${pattern}` : pattern;
  if (IS_DEV) return (await idbKeys(storagePattern)).map(key => unscopedKey(key, namespace));
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/kv/keys?pattern=${encodeURIComponent(storagePattern)}`);
    if (!response.ok) throw new Error(`KV KEYS error: ${response.status}`);
    const data = await response.json();
    return (data.keys || []).map((key: string) => unscopedKey(key, namespace));
  } catch (error) {
    console.error('KV KEYS error:', error);
    if (options?.throwOnError) throw error;
    return [];
  }
}

export async function kvCompareAndSet<T extends { version: string }>(
  key: string,
  value: T,
  expectedVersion: string | null,
): Promise<void> {
  const conflict = 'Este registro já foi salvo ou alterado em outra operação. Atualize as vendas antes de tentar novamente.';
  const storageKey = scopedKey(key, kvNamespace);
  if (IS_DEV) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(IDB_STORE, 'readwrite');
      const store = transaction.objectStore(IDB_STORE);
      const request = store.get(storageKey);
      let versionConflict = false;
      request.onsuccess = () => {
        const current = request.result;
        if (expectedVersion === null ? current !== undefined : current?.version !== expectedVersion) {
          versionConflict = true;
          transaction.abort();
          return;
        }
        store.put(value, storageKey);
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(new Error(versionConflict ? conflict : `Não foi possível salvar o registro: ${transaction.error?.message ?? 'transação interrompida'}`));
      transaction.onerror = () => reject(transaction.error);
    });
  }
  const response = await fetch(`${getApiBaseUrl()}/api/kv/set`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: storageKey, value, expectedVersion }),
  });
  if (response.status === 409) throw new Error(conflict);
  if (!response.ok) throw new Error(`Erro ao salvar o registro: ${response.status}`);
}

export async function kvBulkSet(items: Array<{ key: string; value: unknown }>): Promise<boolean> {
  const namespace = kvNamespace;
  const storageItems = items.map(({ key, value }) => ({ key: scopedKey(key, namespace), value }));
  if (IS_DEV) {
    await Promise.all(storageItems.map(({ key, value }) => idbSet(key, value)));
    return true;
  }
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/kv/bulk-set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: storageItems }),
    });
    if (!response.ok) { console.error(`KV BULK SET error: ${response.status}`); return false; }
    return true;
  } catch (error) { console.error('KV BULK SET error:', error); return false; }
}

export async function kvBulkGet<T = unknown>(keys: string[]): Promise<Record<string, T | null>> {
  const namespace = kvNamespace;
  const storageKeys = keys.map(key => scopedKey(key, namespace));
  if (IS_DEV) {
    const result: Record<string, T | null> = {};
    await Promise.all(keys.map(async (key, index) => { result[key] = await idbGet<T>(storageKeys[index]); }));
    return result;
  }
  try {
    if (keys.length === 0) return {};
    const response = await fetch(`${getApiBaseUrl()}/api/kv/bulk-get`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys: storageKeys }),
    });
    if (!response.ok) { console.error(`KV BULK GET error: ${response.status}`); return {}; }
    const data = await response.json();
    const result: Record<string, T | null> = {};
    keys.forEach((key, index) => { result[key] = data.data?.[storageKeys[index]] ?? null; });
    return result;
  } catch (error) { console.error('KV BULK GET error:', error); return {}; }
}

export async function kvClearPattern(pattern: string): Promise<boolean> {
  const namespace = kvNamespace;
  const storagePattern = namespace ? `${namespace}:${pattern}` : pattern;
  if (IS_DEV) {
    const keys = await idbKeys(storagePattern);
    await Promise.all(keys.map(k => idbDelete(k)));
    return true;
  }
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/kv/clear-pattern?pattern=${encodeURIComponent(storagePattern)}`, {
      method: 'DELETE',
    });
    if (!response.ok) { console.error(`KV CLEAR PATTERN error: ${response.status}`); return false; }
    return true;
  } catch (error) { console.error('KV CLEAR PATTERN error:', error); return false; }
}

export async function kvHasData(pattern: string = 'vw_*'): Promise<boolean> {
  const keys = await kvKeys(pattern);
  return keys.length > 0;
}
