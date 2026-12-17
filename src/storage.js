// Persistence abstraction with three tiers:
//   window.storage (artifact host) -> localStorage -> in-memory Map.
// All calls are wrapped so a missing backend never throws into app code.

const LS_PREFIX = 'resizable-grid:';

export function createStorage() {
  const memoryStore = new Map();
  let warnedAboutFallback = false;

  function warnFallbackOnce(mechanism) {
    if (warnedAboutFallback) return;
    warnedAboutFallback = true;
    console.warn(`window.storage is unavailable — falling back to ${mechanism} for persistence.`);
  }

  function isRealStorageAvailable() {
    return (
      typeof window.storage !== 'undefined' &&
      window.storage &&
      typeof window.storage.get === 'function' &&
      typeof window.storage.set === 'function'
    );
  }

  function isLocalStorageAvailable() {
    try {
      const testKey = LS_PREFIX + '__test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch (err) {
      return false;
    }
  }

  async function waitForStorage(timeoutMs = 1000, intervalMs = 50) {
    const start = Date.now();
    while (!isRealStorageAvailable() && Date.now() - start < timeoutMs) {
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
    return isRealStorageAvailable();
  }

  const storage = {
    isRealStorageAvailable,
    isLocalStorageAvailable,
    isPersistent: () => isRealStorageAvailable() || isLocalStorageAvailable(),
    waitForStorage,

    async get(key) {
      if (isRealStorageAvailable()) return window.storage.get(key, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        const value = window.localStorage.getItem(LS_PREFIX + key);
        if (value !== null) return { key, value, shared: false };
        throw new Error(`Key "${key}" not found (localStorage fallback)`);
      }
      warnFallbackOnce('in-memory storage (this session only)');
      if (memoryStore.has(key)) return { key, value: memoryStore.get(key), shared: false };
      throw new Error(`Key "${key}" not found (in-memory fallback storage)`);
    },

    async set(key, value) {
      if (isRealStorageAvailable()) return window.storage.set(key, value, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        window.localStorage.setItem(LS_PREFIX + key, value);
        return { key, value, shared: false };
      }
      warnFallbackOnce('in-memory storage (this session only)');
      memoryStore.set(key, value);
      return { key, value, shared: false };
    },

    async delete(key) {
      if (isRealStorageAvailable()) return window.storage.delete(key, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        const existed = window.localStorage.getItem(LS_PREFIX + key) !== null;
        window.localStorage.removeItem(LS_PREFIX + key);
        return { key, deleted: existed, shared: false };
      }
      warnFallbackOnce('in-memory storage (this session only)');
      const existed = memoryStore.delete(key);
      return { key, deleted: existed, shared: false };
    },

    async list(prefix) {
      if (isRealStorageAvailable()) return window.storage.list(prefix, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        const keys = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const fullKey = window.localStorage.key(i);
          if (fullKey && fullKey.startsWith(LS_PREFIX)) {
            const key = fullKey.slice(LS_PREFIX.length);
            if (!prefix || key.startsWith(prefix)) keys.push(key);
          }
        }
        return { keys, prefix, shared: false };
      }
      warnFallbackOnce('in-memory storage (this session only)');
      const keys = [...memoryStore.keys()].filter(k => !prefix || k.startsWith(prefix));
      return { keys, prefix, shared: false };
    }
  };

  return storage;
}

// JSON read/write with a single serialized write queue and retry/backoff.
export function createPersistence(storage) {
  async function readJSON(key, fallback) {
    try {
      const result = await storage.get(key);
      if (result && result.value) return JSON.parse(result.value);
    } catch (err) {
      // key doesn't exist yet, or a read error — use fallback
    }
    return fallback;
  }

  let writeQueue = Promise.resolve();

  function writeJSON(key, value) {
    // Serialize writes so multiple back-to-back saves never hit the backend concurrently.
    const task = writeQueue.then(() => writeJSONNow(key, value));
    writeQueue = task.catch(() => {}); // keep the queue alive after a failure
    return task;
  }

  async function writeJSONNow(key, value, attempt = 0) {
    try {
      await storage.set(key, JSON.stringify(value));
    } catch (err) {
      if (attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, 400 * Math.pow(2, attempt)));
        return writeJSONNow(key, value, attempt + 1);
      }
      console.error(`Failed to save "${key}" after retries:`, err);
    }
  }

  return { readJSON, writeJSON };
}
